import path from 'path';
import fs from 'fs';
import { ChildProcess, execFile } from 'child_process';
import { promisify } from 'util';
import { launch as xmclLaunch } from '@xmcl/core';

const execFileAsync = promisify(execFile);
import {
  install,
  getVersionList,
  installFabric,
  installForge,
  installNeoForged,
  installByProfile,
  installQuiltVersion,
} from '@xmcl/installer';
import type { ContentFile, Instance, InstanceLocalSettings, MinecraftSession } from '@lazycity/shared';
import type { ApiClient } from './api';
import type { SettingsStore } from './settings';

/** Limite la concurrence pour éviter EMFILE (trop de fichiers ouverts) sous Windows */
const INSTALL_OPTS = {
  assetsDownloadConcurrency: 16,
  librariesDownloadConcurrency: 8,
} as const;

export class LauncherService {
  private gameDir: string;

  constructor(dataDir: string, private settings: SettingsStore) {
    this.gameDir = path.join(dataDir, 'game');
    fs.mkdirSync(this.gameDir, { recursive: true });
  }

  getInstanceDir(instanceId: string): string {
    const dir = path.join(this.gameDir, 'instances', instanceId);
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  async syncInstance(
    instance: Instance,
    api: ApiClient,
    onProgress?: (info: { step: string; label: string; percent: number }) => void
  ): Promise<void> {
    const instanceDir = this.getInstanceDir(instance.id);
    const local = this.settings.get(instance.id);

    onProgress?.({ step: 'mods', label: 'Téléchargement des mods', percent: 25 });
    await this.syncContentFolder({
      dir: path.join(instanceDir, 'mods'),
      items: (instance.mods || []).map(mod => ({
        ...mod,
        // Mods obligatoires toujours forcés actifs au sync
        enabled: mod.required !== false ? true : mod.enabled,
      })),
      overrides: Object.fromEntries(
        Object.entries(local.modOverrides || {}).filter(([modId]) => {
          const mod = (instance.mods || []).find(m => m.id === modId);
          return mod && mod.required === false;
        })
      ),
      download: (filename) => api.downloadMod(instance.id, filename),
      preserveUnknown: false,
    });

    onProgress?.({ step: 'packs', label: 'Resource packs', percent: 45 });
    await this.syncContentFolder({
      dir: path.join(instanceDir, 'resourcepacks'),
      items: instance.resourcePacks || [],
      overrides: local.packOverrides || {},
      download: (filename) => api.downloadResourcePack(instance.id, filename),
      preserveUnknown: true,
    });

    onProgress?.({ step: 'shaders', label: 'Shaders', percent: 55 });
    await this.syncContentFolder({
      dir: path.join(instanceDir, 'shaderpacks'),
      items: instance.shaders || [],
      overrides: local.shaderOverrides || {},
      download: (filename) => api.downloadShader(instance.id, filename),
      preserveUnknown: true,
    });

    onProgress?.({ step: 'minecraft', label: 'Installation de Minecraft', percent: 70 });
    await this.installGame(instance);
    onProgress?.({ step: 'minecraft', label: 'Minecraft prêt', percent: 88 });
  }

  private async syncContentFolder(opts: {
    dir: string;
    items: ContentFile[];
    overrides: Record<string, boolean>;
    download: (filename: string) => Promise<ArrayBuffer>;
    preserveUnknown: boolean;
  }): Promise<void> {
    fs.mkdirSync(opts.dir, { recursive: true });
    const managed = new Set(opts.items.map(i => i.filename));

    for (const item of opts.items) {
      const enabled = opts.overrides[item.id] === undefined ? item.enabled : opts.overrides[item.id];
      const activePath = path.join(opts.dir, item.filename);
      const disabledPath = `${activePath}.disabled`;

      if (!enabled) {
        if (fs.existsSync(activePath)) fs.renameSync(activePath, disabledPath);
        continue;
      }

      if (fs.existsSync(disabledPath)) fs.renameSync(disabledPath, activePath);
      if (!fs.existsSync(activePath)) {
        const data = await opts.download(item.filename);
        fs.writeFileSync(activePath, Buffer.from(data));
      }
    }

    if (!opts.preserveUnknown && fs.existsSync(opts.dir)) {
      for (const entry of fs.readdirSync(opts.dir)) {
        const base = entry.replace(/\.disabled$/i, '');
        if (!managed.has(base) && !managed.has(entry)) {
          fs.rmSync(path.join(opts.dir, entry), { force: true, recursive: true });
        }
      }
    }
  }

  private installedVersionPath(instanceId: string): string {
    return path.join(this.getInstanceDir(instanceId), 'installed-version.json');
  }

  private readInstalledVersion(instance: Instance): string | null {
    try {
      const data = JSON.parse(fs.readFileSync(this.installedVersionPath(instance.id), 'utf-8')) as {
        versionId: string;
        minecraftVersion: string;
        modLoader: string;
        modLoaderVersion: string;
      };
      if (
        data.minecraftVersion === instance.minecraftVersion &&
        data.modLoader === instance.modLoader &&
        data.modLoaderVersion === (instance.modLoaderVersion || '') &&
        data.versionId &&
        this.isLoaderInstallComplete(instance, data.versionId)
      ) {
        return data.versionId;
      }
    } catch {
      /* pas encore installé */
    }
    return null;
  }

  private writeInstalledVersion(instance: Instance, versionId: string): void {
    fs.writeFileSync(
      this.installedVersionPath(instance.id),
      JSON.stringify({
        versionId,
        minecraftVersion: instance.minecraftVersion,
        modLoader: instance.modLoader,
        modLoaderVersion: instance.modLoaderVersion || '',
      }, null, 2)
    );
  }

  private isVersionInstalled(versionId: string): boolean {
    return fs.existsSync(path.join(this.gameDir, 'versions', versionId, `${versionId}.json`));
  }

  /**
   * NeoForge n'est jouable que si le jar client patché a été généré.
   * Ancien format (≤1.21): neoforge-<ver>-client.jar
   * Nouveau format (26+): minecraft-client-patched-<ver>.jar
   */
  private isNeoForgeReady(loaderVersion: string): boolean {
    const legacyClient = path.join(
      this.gameDir,
      'libraries',
      'net',
      'neoforged',
      'neoforge',
      loaderVersion,
      `neoforge-${loaderVersion}-client.jar`
    );
    const modernPatched = path.join(
      this.gameDir,
      'libraries',
      'net',
      'neoforged',
      'minecraft-client-patched',
      loaderVersion,
      `minecraft-client-patched-${loaderVersion}.jar`
    );
    const ok = (p: string) => fs.existsSync(p) && fs.statSync(p).size > 0;
    return ok(legacyClient) || ok(modernPatched);
  }

  private isLoaderInstallComplete(instance: Instance, versionId: string): boolean {
    if (!this.isVersionInstalled(versionId)) return false;
    if (instance.modLoader === 'neoforge') {
      return this.isNeoForgeReady(instance.modLoaderVersion);
    }
    return true;
  }

  private isVanillaReady(minecraftVersion: string): boolean {
    const base = path.join(this.gameDir, 'versions', minecraftVersion);
    return fs.existsSync(path.join(base, `${minecraftVersion}.json`))
      && fs.existsSync(path.join(base, `${minecraftVersion}.jar`));
  }

  private async ensureVanillaInstalled(minecraftVersion: string): Promise<void> {
    if (this.isVanillaReady(minecraftVersion)) return;

    const list = await getVersionList();
    const meta = list.versions.find(v => v.id === minecraftVersion);
    if (!meta) throw new Error(`Version Minecraft ${minecraftVersion} introuvable`);
    await this.withInstallRetry(() => install(meta, this.gameDir, { ...INSTALL_OPTS }));

    if (!this.isVanillaReady(minecraftVersion)) {
      throw new Error(
        `Installation Minecraft ${minecraftVersion} incomplète (jar manquant). Réessayez la synchronisation.`
      );
    }
  }

  private isEmfileError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const e = err as NodeJS.ErrnoException & { errors?: unknown[]; message?: string };
    if (e.code === 'EMFILE') return true;
    if (typeof e.message === 'string' && e.message.includes('EMFILE')) return true;
    if (Array.isArray(e.errors)) return e.errors.some(inner => this.isEmfileError(inner));
    const cause = (err as { cause?: unknown }).cause;
    return cause ? this.isEmfileError(cause) : false;
  }

  /** Relance l'install en cas d'EMFILE (handles Windows saturés). */
  private async withInstallRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
    let lastErr: unknown;
    for (let i = 0; i < attempts; i++) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
        if (!this.isEmfileError(err) || i === attempts - 1) throw err;
        await new Promise(r => setTimeout(r, 1500 * (i + 1)));
      }
    }
    throw lastErr;
  }

  private candidateVersionIds(instance: Instance): string[] {
    const loaderVer = instance.modLoaderVersion || '';
    const mc = instance.minecraftVersion;
    if (instance.modLoader === 'vanilla') return [mc];
    return [
      `neoforge-${loaderVer}`,
      `forge-${loaderVer}`,
      loaderVer,
      `fabric-loader-${loaderVer}-${mc}`,
      `quilt-loader-${loaderVer}-${mc}`,
      `${mc}-forge-${loaderVer}`,
      `${mc}-${loaderVer}`,
      `${mc}-${instance.modLoader}-${loaderVer}`,
    ].filter(Boolean);
  }

  private findExistingVersionId(instance: Instance): string | null {
    for (const id of this.candidateVersionIds(instance)) {
      if (this.isLoaderInstallComplete(instance, id)) return id;
    }
    return null;
  }

  private async finishNeoForgeInstall(instance: Instance, javaPath: string): Promise<string> {
    const versionId = `neoforge-${instance.modLoaderVersion}`;
    const profilePath = path.join(this.gameDir, 'versions', versionId, 'install_profile.json');
    const minecraft = this.gameDir;

    if (fs.existsSync(profilePath) && this.isVersionInstalled(versionId)) {
      const profile = JSON.parse(fs.readFileSync(profilePath, 'utf-8'));
      await this.withInstallRetry(() =>
        installByProfile(profile, minecraft, { java: javaPath, ...INSTALL_OPTS })
      );
    } else {
      const result = await this.withInstallRetry(() =>
        installNeoForged('neoforge', instance.modLoaderVersion, minecraft, {
          java: javaPath,
          ...INSTALL_OPTS,
        })
      );
      return typeof result === 'string' ? result : versionId;
    }

    return versionId;
  }

  private async installGame(instance: Instance): Promise<string> {
    const requiredJava = parseInt(instance.javaVersion || '21', 10) || 21;
    const javaPath = await this.resolveJavaPath(this.settings.get(instance.id).javaPath, requiredJava);

    const cached = this.readInstalledVersion(instance);
    if (cached && this.isLoaderInstallComplete(instance, cached)) return cached;

    // Déjà présent et complet sur disque
    const existing = this.findExistingVersionId(instance);
    if (existing) {
      if (instance.modLoader !== 'vanilla' && !this.isVanillaReady(instance.minecraftVersion)) {
        await this.ensureVanillaInstalled(instance.minecraftVersion);
      }
      this.writeInstalledVersion(instance, existing);
      return existing;
    }

    // NeoForge/Forge ont besoin du jar vanilla avant le jarsplitter
    await this.ensureVanillaInstalled(instance.minecraftVersion);

    if (instance.modLoader === 'vanilla') {
      this.writeInstalledVersion(instance, instance.minecraftVersion);
      return instance.minecraftVersion;
    }

    if (!instance.modLoaderVersion?.trim()) {
      throw new Error(
        `Version ${instance.modLoader} manquante pour l'instance "${instance.name}". ` +
        `Éditez l'instance dans le panneau admin et choisissez une version de loader.`
      );
    }

    const minecraft = this.gameDir;
    let versionId: string;

    try {
      switch (instance.modLoader) {
        case 'fabric': {
          const result = await this.withInstallRetry(() =>
            installFabric({
              minecraftVersion: instance.minecraftVersion,
              version: instance.modLoaderVersion,
              minecraft,
              ...INSTALL_OPTS,
            })
          );
          versionId = typeof result === 'string'
            ? result
            : `fabric-loader-${instance.modLoaderVersion}-${instance.minecraftVersion}`;
          break;
        }
        case 'forge': {
          const result = await this.withInstallRetry(() =>
            installForge(
              { mcversion: instance.minecraftVersion, version: instance.modLoaderVersion },
              minecraft,
              { java: javaPath, ...INSTALL_OPTS }
            )
          );
          versionId = typeof result === 'string' ? result : instance.modLoaderVersion;
          break;
        }
        case 'neoforge': {
          versionId = await this.finishNeoForgeInstall(instance, javaPath);
          break;
        }
        case 'quilt': {
          versionId = await this.withInstallRetry(() =>
            installQuiltVersion({
              minecraftVersion: instance.minecraftVersion,
              version: instance.modLoaderVersion,
              minecraft,
              ...INSTALL_OPTS,
            })
          );
          break;
        }
        default:
          throw new Error(`Mod loader inconnu: ${instance.modLoader}`);
      }
    } catch (err) {
      const recovered = this.findExistingVersionId(instance);
      if (recovered) {
        this.writeInstalledVersion(instance, recovered);
        return recovered;
      }
      throw err;
    }

    if (!this.isLoaderInstallComplete(instance, versionId)) {
      const found = this.findExistingVersionId(instance);
      if (!found) {
        throw new Error(
          `Installation ${instance.modLoader} incomplète (jar client patché introuvable). ` +
          `Réessayez Synchroniser. Java ${requiredJava}+ est requis pour générer les patchs.`
        );
      }
      versionId = found;
    }

    this.writeInstalledVersion(instance, versionId);
    return versionId;
  }

  async launch(
    instance: Instance,
    session: MinecraftSession,
    local?: InstanceLocalSettings,
    serverOverride?: { host: string; port: number },
    onProgress?: (info: { step: string; label: string; percent: number }) => void
  ): Promise<ChildProcess> {
    const settings = local || this.settings.get(instance.id);
    const instanceDir = this.getInstanceDir(instance.id);
    const versionId = await this.installGame(instance);
    const requiredJava = parseInt(instance.javaVersion || '21', 10) || 21;
    const javaPath = await this.resolveJavaPath(settings.javaPath, requiredJava);

    const configured = this.resolveServerTarget(instance);
    const serverHost = (serverOverride?.host || configured.host || '').trim();
    const serverPort = serverOverride?.port || configured.port || 25565;
    const useQuickPlay = !!(serverHost && this.supportsQuickPlay(instance.minecraftVersion));
    const extraMCArgs = instance.gameArgs
      ? instance.gameArgs.split(/\s+/).filter(Boolean)
      : [];

    // UUID attendu sans tirets par le client (comme mclc / launcher officiel)
    const profileId = session.uuid.replace(/-/g, '').toLowerCase();

    onProgress?.({ step: 'launch', label: 'Lancement de Minecraft', percent: 96 });

    // gamePath = dossier instance (mods/saves) ; resourcePath = libs/assets/versions partagés
    return xmclLaunch({
      gamePath: instanceDir,
      resourcePath: this.gameDir,
      javaPath,
      version: versionId,
      minMemory: settings.minRam ?? instance.minRam,
      maxMemory: settings.maxRam ?? instance.maxRam,
      extraJVMArgs: instance.jvmArgs ? instance.jvmArgs.split(' ').filter(Boolean) : undefined,
      extraMCArgs: extraMCArgs.length > 0 ? extraMCArgs : undefined,
      accessToken: session.accessToken,
      gameProfile: { id: profileId, name: session.username },
      // Compte Microsoft : msa (mojang provoque "Authentication failed" en multi)
      userType: 'msa' as 'mojang',
      extraExecOption: { cwd: instanceDir },
      ...(useQuickPlay
        ? {
            features: {
              is_quick_play_multiplayer: {
                quickPlayMultiplayer: `${serverHost}:${serverPort}`,
              },
            },
          }
        : {}),
      ...(serverHost && !useQuickPlay
        ? { server: { ip: serverHost, port: serverPort } }
        : {}),
    });
  }

  /** Parse host[:port] depuis la config instance. */
  private resolveServerTarget(instance: Instance): { host: string; port: number } {
    const raw = (instance.serverHost || '').trim();
    const fallbackPort = instance.serverPort || 25565;
    if (!raw) return { host: '', port: fallbackPort };

    if (raw.startsWith('[')) {
      const m = /^\[([^\]]+)\](?::(\d+))?$/.exec(raw);
      if (m) {
        return { host: m[1], port: m[2] ? parseInt(m[2], 10) : fallbackPort };
      }
    }

    const colon = raw.lastIndexOf(':');
    if (colon > 0 && /^\d+$/.test(raw.slice(colon + 1))) {
      return { host: raw.slice(0, colon), port: parseInt(raw.slice(colon + 1), 10) };
    }

    return { host: raw, port: fallbackPort };
  }

  /** Minecraft 1.20+ utilise --quickPlayMultiplayer au lieu de --server/--port. */
  private supportsQuickPlay(minecraftVersion: string): boolean {
    const m = /^(\d+)\.(\d+)/.exec(minecraftVersion || '');
    if (!m) return true;
    const major = parseInt(m[1], 10);
    const minor = parseInt(m[2], 10);
    return major > 1 || (major === 1 && minor >= 20);
  }

  private async resolveJavaPath(configuredPath: string | undefined, requiredMajor: number): Promise<string> {
    if (configuredPath) {
      const major = await this.getJavaMajor(configuredPath);
      if (major === null) {
        throw new Error(`Java introuvable: ${configuredPath}`);
      }
      if (major < requiredMajor) {
        throw new Error(
          `Java ${major} détecté (${configuredPath}), mais Minecraft/NeoForge exige Java ${requiredMajor}+. ` +
          `Changez le chemin Java dans Paramètres, ou installez Java ${requiredMajor}.`
        );
      }
      return configuredPath;
    }

    const found = await this.findJava(requiredMajor);
    if (!found) {
      throw new Error(
        `Java ${requiredMajor} requis pour cette instance, mais introuvable. ` +
        `Installez Java ${requiredMajor} (Temurin/Oracle) ou indiquez le chemin dans Paramètres → Chemin Java.`
      );
    }
    return found;
  }

  private async getJavaMajor(javaPath: string): Promise<number | null> {
    try {
      const { stdout, stderr } = await execFileAsync(javaPath, ['-version'], { windowsHide: true });
      const output = `${stderr}\n${stdout}`;
      // openjdk version "21.0.2" | java version "1.8.0_481"
      const match = /version\s+"(\d+)(?:\.(\d+))?/.exec(output);
      if (!match) return null;
      const major = parseInt(match[1], 10);
      // Ancien format 1.8.x → major 8
      if (major === 1) return match[2] ? parseInt(match[2], 10) : null;
      return major;
    } catch {
      return null;
    }
  }

  private collectJavaCandidates(requiredMajor: number): string[] {
    const candidates: string[] = [];
    const push = (p?: string | null) => {
      if (!p) return;
      const javaPath = p.endsWith('java.exe') || p.endsWith('java')
        ? p
        : path.join(p, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
      if (!candidates.includes(javaPath)) candidates.push(javaPath);
    };

    push(process.env.JAVA_HOME);

    if (process.platform === 'win32') {
      const roots = [
        'C:\\Program Files\\Java',
        'C:\\Program Files\\Eclipse Adoptium',
        'C:\\Program Files\\Microsoft',
        'C:\\Program Files\\Zulu',
        'C:\\Program Files\\Amazon Corretto',
        'C:\\Program Files\\BellSoft',
      ];

      // Chemins exacts courants
      push(`C:\\Program Files\\Java\\jdk-${requiredMajor}`);
      push(`C:\\Program Files\\Eclipse Adoptium\\jdk-${requiredMajor}`);
      push(`C:\\Program Files\\Microsoft\\jdk-${requiredMajor}`);

      for (const root of roots) {
        if (!fs.existsSync(root)) continue;
        for (const entry of fs.readdirSync(root)) {
          // jdk-21, jdk-21.0.2, jdk-21.0.2+13-LTS, temurin-21.0.2, etc.
          if (new RegExp(`(^|[-_])${requiredMajor}([.\\-_]|$)`).test(entry)) {
            push(path.join(root, entry));
          }
        }
      }
    }

    push('java');
    return candidates.filter(p => p === 'java' || fs.existsSync(p));
  }

  private async findJava(requiredMajor: number): Promise<string | null> {
    for (const candidate of this.collectJavaCandidates(requiredMajor)) {
      const major = await this.getJavaMajor(candidate);
      if (major !== null && major >= requiredMajor) {
        return candidate;
      }
    }
    return null;
  }

  addLocalFile(instanceId: string, kind: 'packs' | 'shaders', sourcePath: string): string {
    const folder = kind === 'packs' ? 'resourcepacks' : 'shaderpacks';
    const dir = path.join(this.getInstanceDir(instanceId), folder);
    fs.mkdirSync(dir, { recursive: true });
    const filename = path.basename(sourcePath).replace(/[^a-zA-Z0-9._-]/g, '_');
    const dest = path.join(dir, filename);
    fs.copyFileSync(sourcePath, dest);
    return filename;
  }

  removeLocalFile(instanceId: string, kind: 'packs' | 'shaders', filename: string): void {
    const folder = kind === 'packs' ? 'resourcepacks' : 'shaderpacks';
    const filePath = path.join(this.getInstanceDir(instanceId), folder, filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    const disabled = `${filePath}.disabled`;
    if (fs.existsSync(disabled)) fs.unlinkSync(disabled);
  }
}
