import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import fs from 'fs';
import { LauncherService } from './launcher';
import { ApiClient } from './api';
import { AuthService } from './auth';
import { loadLauncherConfig } from './config';
import type { LauncherPublicConfig, MinecraftSession } from '@lazycity/shared';

const APP_ROOT = path.join(__dirname, '..');
const USER_CONFIG_PATH = path.join(app.getPath('userData'), 'user.config.json');

let mainWindow: BrowserWindow | null = null;
let launcherConfig: LauncherPublicConfig;
let launcher: LauncherService;
let auth: AuthService;
let apiClient: ApiClient;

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

function createWindow() {
  const cfg = getConfig();

  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 900,
    minHeight: 600,
    title: cfg.name,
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
  apiClient = new ApiClient(cfg.apiUrl);
  launcher = new LauncherService(app.getPath('userData'));
  auth = new AuthService(path.join(app.getPath('userData'), 'session.json'));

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
    return { success: true, data: session };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('logout', async () => {
  await auth.logout();
  return { success: true };
});

ipcMain.handle('get-instances', async () => {
  try {
    return { success: true, data: await apiClient.getInstances() };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('sync-instance', async (_event, instanceId: string) => {
  try {
    const instance = await apiClient.getInstance(instanceId);
    await launcher.syncInstance(instance, apiClient);
    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});

ipcMain.handle('launch', async (_event, instanceId: string) => {
  try {
    const session = auth.getSession();
    if (!session) {
      return { success: false, error: 'Connectez-vous avec un compte Microsoft premium.' };
    }

    const instance = await apiClient.getInstance(instanceId);
    await launcher.syncInstance(instance, apiClient);

    const proc = await launcher.launch(instance, session);

    proc.stdout?.on('data', (data: Buffer) => {
      mainWindow?.webContents.send('launch-log', data.toString());
    });
    proc.stderr?.on('data', (data: Buffer) => {
      mainWindow?.webContents.send('launch-log', data.toString());
    });
    proc.on('close', (code: number) => {
      mainWindow?.webContents.send('launch-exit', code);
    });

    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
});
