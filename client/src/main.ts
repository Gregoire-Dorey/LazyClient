import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';
import { LauncherService } from './launcher';
import { ApiClient } from './api';
import { AuthService } from './auth';
import { loadLauncherConfig } from './config';
import { SettingsStore } from './settings';
import { pingMinecraftServer } from './serverPing';
import type { InstanceLocalSettings, LauncherPublicConfig, LauncherUpdateInfo } from '@lazycity/shared';

const APP_ROOT = path.join(__dirname, '..');
const USER_CONFIG_PATH = path.join(app.getPath('userData'), 'user.config.json');
const PLAYER_TOKEN_PATH = () => path.join(app.getPath('userData'), 'player-token.json');

let mainWindow: BrowserWindow | null = null;
let launcherConfig: LauncherPublicConfig;
let launcher: LauncherService;
let auth: AuthService;
let apiClient: ApiClient;
let settings: SettingsStore;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let gameRunning = false;

function loadUserOverrides(): Partial<LauncherPublicConfig> {
  try {
    return JSON.parse(fs.readFileSync(USER_CONFIG_PATH, 'utf-8'));
  } catch {
    return {};
  }
}

function getConfig(): LauncherPublicConfig {
  return { ...launcherConfig, ...loadUserOverrides() };
}

function loadPlayerToken(): string | null {
  try {
    const data = JSON.parse(fs.readFileSync(PLAYER_TOKEN_PATH(), 'utf-8')) as {
      token?: string;
      expiresAt?: string;
    };
    if (!data.token) return null;
    if (data.expiresAt && Date.now() > new Date(data.expiresAt).getTime() - 60_000) {
      return null;
    }
    return data.token;
  } catch {
    return null;
  }
}

function savePlayerToken(token: string, expiresAt: string): void {
  fs.writeFileSync(PLAYER_TOKEN_PATH(), JSON.stringify({ token, expiresAt }, null, 2));
}

function clearPlayerToken(): void {
  apiClient.setPlayerToken(null);
  try {
    if (fs.existsSync(PLAYER_TOKEN_PATH())) fs.unlinkSync(PLAYER_TOKEN_PATH());
  } catch {
    /* ignore */
  }
}

let playerSessionPromise: Promise<void> | null = null;

async function ensurePlayerSession(): Promise<void> {
  if (playerSessionPromise) return playerSessionPromise;
  playerSessionPromise = ensurePlayerSessionInner().finally(() => {
    playerSessionPromise = null;
  });
  return playerSessionPromise;
}

async function ensurePlayerSessionInner(): Promise<void> {
  const existing = loadPlayerToken();
  if (existing) {
    apiClient.setPlayerToken(existing);
    startHeartbeat();
    return;
  }

  const session = await auth.ensureValidSession();
  const playerAuth = await apiClient.createPlayerSession(session.accessToken);
  savePlayerToken(playerAuth.token, playerAuth.expiresAt);
  apiClient.setPlayerToken(playerAuth.token);
  startHeartbeat();
}

function startHeartbeat(): void {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(async () => {
    if (!apiClient || !auth.getSession()) return;
    try {
      await apiClient.heartbeat(gameRunning ? 'in_game' : 'launcher');
    } catch (err) {
      const message = (err as Error).message || '';
      if (/token joueur/i.test(message)) clearPlayerToken();
    }
  }, 25_000);
}

function stopHeartbeat(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

function reportLaunchProgress(step: string, label: string, percent: number): void {
  mainWindow?.webContents.send('launch-progress', { step, label, percent });
}

function onLaunchProgress(info: { step: string; label: string; percent: number }): void {
  reportLaunchProgress(info.step, info.label, info.percent);
}

async function launchInstance(
  instanceId: string,
  serverOverride?: { host: string; port: number }
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!auth.getSession()) {
      return { success: false, error: 'Connectez-vous avec un compte Microsoft premium.' };
    }

    reportLaunchProgress('session', 'Vérification du compte', 8);
    mainWindow?.webContents.send('launch-log', 'Vérification de la session Microsoft...\n');
    const session = await auth.ensureValidSession();
    try {
      await ensurePlayerSession();
    } catch {
      /* amis optionnels pour le launch */
    }
    mainWindow?.webContents.send('launch-log', `Session OK (${session.username})\n`);

    const instance = await apiClient.getInstance(instanceId);
    await launcher.syncInstance(instance, apiClient, onLaunchProgress);

    const host = (serverOverride?.host || instance.serverHost || '').trim();
    if (host) {
      const port = serverOverride?.port || instance.serverPort || 25565;
      mainWindow?.webContents.send(
        'launch-log',
        `Connexion automatique au serveur configuré (port ${port})...\n`
      );
    }

    const proc = await launcher.launch(
      instance,
      session,
      settings.get(instanceId),
      serverOverride,
      onLaunchProgress
    );
    reportLaunchProgress('done', 'Minecraft lancé', 100);

    gameRunning = true;
    try {
      await apiClient.heartbeat('in_game');
    } catch {
      /* ignore */
    }

    proc.stdout?.on('data', (data: Buffer) => {
      mainWindow?.webContents.send('launch-log', data.toString());
    });
    proc.stderr?.on('data', (data: Buffer) => {
      mainWindow?.webContents.send('launch-log', data.toString());
    });
    proc.on('close', (code: number) => {
      gameRunning = false;
      apiClient.heartbeat('launcher').catch(() => undefined);
      mainWindow?.webContents.send('launch-exit', code);
    });

    return { success: true };
  } catch (err) {
    gameRunning = false;
    const message = errorMessage(err);
    reportLaunchProgress('error', message, 100);
    return { success: false, error: message };
  }
}

function createWindow() {
  const cfg = getConfig();

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 980,
    minHeight: 640,
    title: cfg.name,
    icon: path.join(APP_ROOT, 'build', 'logo.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    autoHideMenuBar: true,
    backgroundColor: '#09090b',
    frame: true,
  });

  mainWindow.loadFile(path.join(APP_ROOT, 'ui/index.html'));
}

app.whenReady().then(() => {
  launcherConfig = loadLauncherConfig(APP_ROOT);
  const cfg = getConfig();
  const dataDir = app.getPath('userData');
  apiClient = new ApiClient(cfg.apiUrl);
  settings = new SettingsStore(dataDir);
  launcher = new LauncherService(dataDir, settings);
  auth = new AuthService(path.join(dataDir, 'session.json'));

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('get-launcher-config', async () => {
  const local = getConfig();
  const apiUrl = local.apiUrl.replace(/\/$/, '');

  try {
    const res = await fetch(`${apiUrl}/api/launcher/config`);
    const json = await res.json() as { success?: boolean; data?: LauncherPublicConfig };
    if (json.success && json.data) {
      return { ...local, ...json.data, apiUrl: local.apiUrl };
    }
  } catch {
    /* serveur indisponible — URLs construites localement */
  }

  return {
    ...local,
    branding: {
      ...local.branding,
      logo: `${apiUrl}/api/launcher/assets/logo.png`,
      background: `${apiUrl}/api/launcher/assets/background.png`,
    },
  };
});

ipcMain.handle('get-auth', () => auth.getSession());

ipcMain.handle('microsoft-login', async () => {
  try {
    const session = await auth.loginMicrosoft();
    try {
      await ensurePlayerSession();
    } catch (err) {
      mainWindow?.webContents.send(
        'launch-log',
        `Amis indisponibles: ${(err as Error).message}\n`
      );
    }
    return { success: true, data: session };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('logout', async () => {
  stopHeartbeat();
  clearPlayerToken();
  await auth.logout();
  return { success: true };
});

ipcMain.handle('ensure-player-session', async () => {
  try {
    if (!auth.getSession()) return { success: false, error: 'Non connecté' };
    await ensurePlayerSession();
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('friends-snapshot', async () => {
  try {
    await ensurePlayerSession();
    return { success: true, data: await apiClient.getFriends() };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('friends-request', async (_e, username: string) => {
  try {
    await ensurePlayerSession();
    return { success: true, data: await apiClient.sendFriendRequest(username) };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('friends-accept', async (_e, id: string) => {
  try {
    await ensurePlayerSession();
    return { success: true, data: await apiClient.acceptFriendRequest(id) };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('friends-decline', async (_e, id: string) => {
  try {
    await ensurePlayerSession();
    return { success: true, data: await apiClient.declineFriendRequest(id) };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('friends-remove', async (_e, uuid: string) => {
  try {
    await ensurePlayerSession();
    return { success: true, data: await apiClient.removeFriend(uuid) };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('friends-messages', async (_e, uuid: string, after?: string) => {
  try {
    await ensurePlayerSession();
    return { success: true, data: await apiClient.getMessages(uuid, after) };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('friends-send-message', async (_e, uuid: string, body: string) => {
  try {
    await ensurePlayerSession();
    return { success: true, data: await apiClient.sendMessage(uuid, body) };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('friends-invite', async (_e, friendUuid: string, instanceId: string) => {
  try {
    await ensurePlayerSession();
    const instance = await apiClient.getInstance(instanceId);
    const host = (instance.serverHost || '').trim();
    if (!host) {
      return { success: false, error: 'Configurez un serveur sur cette instance (admin) avant d\'inviter.' };
    }
    return {
      success: true,
      data: await apiClient.inviteFriend(
        friendUuid,
        host,
        instance.serverPort || 25565,
        instance.name
      ),
    };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('friends-accept-invite', async (_e, inviteId: string, instanceId: string) => {
  try {
    await ensurePlayerSession();
    const invite = await apiClient.acceptInvite(inviteId);
    const launchResult = await launchInstance(instanceId, {
      host: invite.host,
      port: invite.port,
    });
    if (!launchResult.success) return launchResult;
    return { success: true, data: invite };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('friends-decline-invite', async (_e, inviteId: string) => {
  try {
    await ensurePlayerSession();
    return { success: true, data: await apiClient.declineInvite(inviteId) };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('get-instances', async () => {
  try {
    return { success: true, data: await apiClient.getInstances() };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

function errorMessage(err: unknown, depth = 0): string {
  if (depth > 4) return 'Erreur inconnue pendant la synchronisation';

  if (typeof err === 'string' && err.trim()) return err.trim();

  if (err instanceof Error) {
    const parts = [
      err.message,
      err.name && err.name !== 'Error' ? err.name : '',
      (err as Error & { error?: string }).error,
      (err as Error & { jarPath?: string }).jarPath
        ? `fichier: ${(err as Error & { jarPath?: string }).jarPath}`
        : '',
    ].filter(Boolean);

    const cause = (err as Error & { cause?: unknown; causeBy?: unknown }).cause
      ?? (err as Error & { causeBy?: unknown }).causeBy;
    if (cause) {
      const nested = errorMessage(cause, depth + 1);
      if (nested && !nested.startsWith('Erreur inconnue')) parts.push(nested);
    }

    if (err.stack) {
      const interesting = err.stack
        .split('\n')
        .map(l => l.trim())
        .find(l => l && !l.startsWith('at ') && l !== err.message);
      if (interesting && interesting.length < 300) parts.push(interesting);
    }

    const joined = [...new Set(parts)].join(' — ');
    if (joined.trim()) return joined.trim();
  }

  if (err && typeof err === 'object') {
    const anyErr = err as Record<string, unknown>;
    for (const key of ['message', 'error', 'stderr', 'stdout', 'code', 'name']) {
      if (typeof anyErr[key] === 'string' && (anyErr[key] as string).trim()) {
        return String(anyErr[key]);
      }
    }
    try {
      const json = JSON.stringify(err);
      if (json && json !== '{}') return json.slice(0, 500);
    } catch {
      /* ignore */
    }
  }

  return 'Erreur inconnue pendant la synchronisation';
}

ipcMain.handle('sync-instance', async (_event, instanceId: string) => {
  try {
    const instance = await apiClient.getInstance(instanceId);
    reportLaunchProgress('mods', 'Synchronisation', 20);
    mainWindow?.webContents.send('launch-log', `Sync ${instance.name} (${instance.modLoader} ${instance.modLoaderVersion || 'vanilla'})...\n`);
    await launcher.syncInstance(instance, apiClient, onLaunchProgress);
    reportLaunchProgress('done', 'Synchronisation terminée', 100);
    mainWindow?.webContents.send('launch-log', 'Synchronisation terminée.\n');
    return { success: true };
  } catch (err) {
    const message = errorMessage(err);
    console.error('[sync-instance]', err);
    mainWindow?.webContents.send('launch-log', `Erreur sync: ${message}\n`);
    return { success: false, error: message };
  }
});

ipcMain.handle('ping-server', async (_event, host: string, port: number) => {
  try {
    const result = await pingMinecraftServer(host, port);
    return { success: true, data: result };
  } catch (err) {
    return { success: false, error: errorMessage(err), data: { online: false } };
  }
});

ipcMain.handle('get-news', async () => {
  try {
    const cfg = getConfig();
    const apiUrl = cfg.apiUrl.replace(/\/$/, '');
    const res = await fetch(`${apiUrl}/api/news`);
    const json = await res.json() as { success?: boolean; data?: unknown; error?: string };
    if (!json.success) return { success: false, error: json.error || 'News indisponibles' };
    return { success: true, data: json.data || [] };
  } catch (err) {
    return { success: false, error: errorMessage(err), data: [] };
  }
});

ipcMain.handle('open-external', async (_event, url: string) => {
  try {
    const safe = String(url || '');
    if (!/^https?:\/\//i.test(safe)) {
      return { success: false, error: 'URL invalide' };
    }
    await shell.openExternal(safe);
    return { success: true };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
});

ipcMain.handle('launch', async (_event, instanceId: string) => {
  return launchInstance(instanceId);
});

ipcMain.handle('get-instance-settings', async (_event, instanceId: string) => {
  try {
    const instance = await apiClient.getInstance(instanceId);
    const local = settings.get(instanceId);
    return {
      success: true,
      data: {
        local,
        defaults: {
          minRam: instance.minRam,
          maxRam: instance.maxRam,
          javaVersion: instance.javaVersion,
        },
      },
    };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('save-instance-settings', async (_event, instanceId: string, patch: InstanceLocalSettings) => {
  try {
    const current = settings.get(instanceId);
    const next: InstanceLocalSettings = {
      ...current,
      minRam: patch.minRam ?? current.minRam,
      maxRam: patch.maxRam ?? current.maxRam,
    };
    if (patch.javaPath) next.javaPath = patch.javaPath;
    else delete next.javaPath;
    const saved = settings.save(instanceId, next);
    return { success: true, data: saved };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('reset-instance-settings', async (_event, instanceId: string) => {
  try {
    const current = settings.get(instanceId);
    settings.save(instanceId, {
      modOverrides: current.modOverrides,
      packOverrides: current.packOverrides,
      shaderOverrides: current.shaderOverrides,
    });
    return { success: true, data: settings.get(instanceId) };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle(
  'set-content-override',
  async (_event, instanceId: string, kind: 'mods' | 'packs' | 'shaders', contentId: string, enabled: boolean) => {
    try {
      if (kind === 'mods') {
        const instance = await apiClient.getInstance(instanceId);
        const mod = instance.mods.find(m => m.id === contentId);
        if (!mod) return { success: false, error: 'Mod introuvable' };
        if (mod.required !== false) {
          return { success: false, error: 'Ce mod est obligatoire et ne peut pas être désactivé' };
        }
      }

      const mapKey = kind === 'mods' ? 'modOverrides' : kind === 'packs' ? 'packOverrides' : 'shaderOverrides';
      const saved = settings.setOverride(instanceId, mapKey, contentId, enabled);
      return { success: true, data: saved };
    } catch (err) {
      return { success: false, error: errorMessage(err) };
    }
  }
);

ipcMain.handle('list-instance-content', async (_event, instanceId: string) => {
  try {
    const instance = await apiClient.getInstance(instanceId);
    const instanceDir = launcher.getInstanceDir(instanceId);
    return {
      success: true,
      data: {
        instance,
        mods: settings.buildModItems(instance),
        packs: settings.buildContentItems(instance, 'packs', instanceDir),
        shaders: settings.buildContentItems(instance, 'shaders', instanceDir),
        settings: settings.get(instanceId),
      },
    };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('add-local-content', async (_event, instanceId: string, kind: 'packs' | 'shaders') => {
  try {
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: kind === 'packs' ? 'Ajouter un resource pack' : 'Ajouter un shader',
      filters: [{ name: 'ZIP', extensions: ['zip'] }],
      properties: ['openFile'],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { success: true, data: null };
    }

    const filename = launcher.addLocalFile(instanceId, kind, result.filePaths[0]);
    return { success: true, data: { filename } };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('remove-local-content', async (_event, instanceId: string, kind: 'packs' | 'shaders', filename: string) => {
  try {
    launcher.removeLocalFile(instanceId, kind, filename);
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('pick-java-path', async () => {
  try {
    const result = await dialog.showOpenDialog(mainWindow!, {
      title: 'Sélectionner Java',
      filters: process.platform === 'win32'
        ? [{ name: 'Java', extensions: ['exe'] }]
        : undefined,
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { success: true, data: null };
    }
    return { success: true, data: result.filePaths[0] };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

function compareVersions(a: string, b: string): number {
  const parse = (v: string) =>
    v.replace(/^v/i, '').split(/[.+-]/).map(p => parseInt(p.replace(/\D/g, ''), 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

ipcMain.handle('get-app-version', () => app.getVersion());

ipcMain.handle('check-launcher-update', async () => {
  try {
    const cfg = getConfig();
    const apiUrl = cfg.apiUrl.replace(/\/$/, '');
    const platform = process.platform === 'darwin' || process.platform === 'linux'
      ? process.platform
      : 'win32';
    const res = await fetch(`${apiUrl}/api/launcher/update?platform=${platform}`);
    const json = await res.json() as { success?: boolean; data?: LauncherUpdateInfo | null; error?: string };
    if (!json.success) {
      return { success: false, error: json.error || 'Check maj échoué' };
    }
    const remote = json.data;
    if (!remote) {
      return { success: true, data: null };
    }
    const current = app.getVersion();
    if (compareVersions(remote.version, current) <= 0) {
      return { success: true, data: null };
    }
    return {
      success: true,
      data: {
        ...remote,
        currentVersion: current,
      },
    };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
});

ipcMain.handle('install-launcher-update', async (_event, update: LauncherUpdateInfo) => {
  try {
    if (!update?.downloadUrl) {
      return { success: false, error: 'URL de téléchargement manquante' };
    }

    mainWindow?.webContents.send('update-progress', { phase: 'download', percent: 0 });

    const res = await fetch(update.downloadUrl);
    if (!res.ok) {
      return { success: false, error: `Téléchargement échoué (${res.status})` };
    }

    const total = Number(res.headers.get('content-length') || update.size || 0);
    const reader = res.body?.getReader();
    if (!reader) {
      return { success: false, error: 'Flux de téléchargement indisponible' };
    }

    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.length;
        if (total > 0) {
          mainWindow?.webContents.send('update-progress', {
            phase: 'download',
            percent: Math.min(99, Math.round((received / total) * 100)),
          });
        }
      }
    }

    const buffer = Buffer.concat(chunks.map(c => Buffer.from(c)));
    const destDir = path.join(app.getPath('temp'), 'lazycity-updates');
    fs.mkdirSync(destDir, { recursive: true });
    const dest = path.join(destDir, update.filename || `LazyCity-Setup-${update.version}.exe`);
    fs.writeFileSync(dest, buffer);

    mainWindow?.webContents.send('update-progress', { phase: 'install', percent: 100 });

    if (process.platform === 'win32' && dest.toLowerCase().endsWith('.exe')) {
      spawn(dest, [], { detached: true, stdio: 'ignore' }).unref();
    } else {
      const openErr = await shell.openPath(dest);
      if (openErr) {
        return { success: false, error: openErr };
      }
    }

    setTimeout(() => app.quit(), 400);
    return { success: true };
  } catch (err) {
    return { success: false, error: errorMessage(err) };
  }
});
