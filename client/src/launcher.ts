import path from 'path';
import fs from 'fs';
import { ChildProcess } from 'child_process';
import { launch as xmclLaunch } from '@xmcl/core';
import {
  install,
  getVersionList,
  installFabric,
  installForge,
  installNeoForged,
} from '@xmcl/installer';
import type { Instance, MinecraftSession } from '@lazycity/shared';
import type { ApiClient } from './api';

export class LauncherService {
  private gameDir: string;

  constructor(dataDir: string) {
    this.gameDir = path.join(dataDir, 'game');
    fs.mkdirSync(this.gameDir, { recursive: true });
  }

  getInstanceDir(instanceId: string): string {
    const dir = path.join(this.gameDir, 'instances', instanceId);
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  async syncInstance(instance: Instance, api: ApiClient): Promise<void> {
    const instanceDir = this.getInstanceDir(instance.id);
    const modsDir = path.join(instanceDir, 'mods');
    fs.mkdirSync(modsDir, { recursive: true });

    for (const mod of instance.mods) {
      const modPath = path.join(modsDir, mod.filename);
      const disabledPath = modPath + '.disabled';

      if (!mod.enabled) {
        if (fs.existsSync(modPath)) fs.renameSync(modPath, disabledPath);
        continue;
      }
      if (fs.existsSync(disabledPath)) fs.renameSync(disabledPath, modPath);
      if (!fs.existsSync(modPath)) {
        const data = await api.downloadMod(instance.id, mod.filename);
        fs.writeFileSync(modPath, Buffer.from(data));
      }
    }

    await this.installGame(instance);
  }

  private async installGame(instance: Instance): Promise<void> {
    const versionId = this.resolveVersionId(instance);
    const versionPath = path.join(this.gameDir, 'versions', versionId);
    if (fs.existsSync(path.join(versionPath, `${versionId}.json`))) return;

    const minecraft = this.gameDir;

    if (instance.modLoader === 'vanilla') {
      const list = await getVersionList();
      const meta = list.versions.find(v => v.id === instance.minecraftVersion);
      if (!meta) throw new Error(`Version Minecraft ${instance.minecraftVersion} introuvable`);
      await install(meta, minecraft);
      return;
    }

    switch (instance.modLoader) {
      case 'fabric':
        await installFabric({
          minecraftVersion: instance.minecraftVersion,
          version: instance.modLoaderVersion,
          minecraft,
        });
        break;
      case 'forge':
        await installForge(
          { mcversion: instance.minecraftVersion, version: instance.modLoaderVersion },
          minecraft
        );
        break;
      case 'neoforge':
        await installNeoForged('neoforge', instance.modLoaderVersion, minecraft, {});
        break;
    }
  }

  private resolveVersionId(instance: Instance): string {
    if (instance.modLoader === 'vanilla') return instance.minecraftVersion;
    if (instance.modLoaderVersion) return instance.modLoaderVersion;
    return `${instance.minecraftVersion}-${instance.modLoader}`;
  }

  async launch(instance: Instance, session: MinecraftSession): Promise<ChildProcess> {
    const instanceDir = this.getInstanceDir(instance.id);
    const versionId = this.resolveVersionId(instance);
    const javaPath = await this.findJava(instance.javaVersion);

    return xmclLaunch({
      gamePath: this.gameDir,
      resourcePath: this.gameDir,
      javaPath,
      version: versionId,
      minMemory: instance.minRam,
      maxMemory: instance.maxRam,
      extraJVMArgs: instance.jvmArgs ? instance.jvmArgs.split(' ').filter(Boolean) : undefined,
      accessToken: session.accessToken,
      gameProfile: { id: session.uuid, name: session.username },
      extraExecOption: { cwd: instanceDir },
    });
  }

  private async findJava(version: string): Promise<string> {
    const major = parseInt(version, 10);
    if (process.platform === 'win32') {
      const candidates = [
        process.env.JAVA_HOME,
        `C:\\Program Files\\Java\\jdk-${major}\\bin\\java.exe`,
        `C:\\Program Files\\Eclipse Adoptium\\jdk-${major}\\bin\\java.exe`,
        `C:\\Program Files\\Microsoft\\jdk-${major}\\bin\\java.exe`,
      ].filter(Boolean) as string[];
      for (const c of candidates) {
        const javaPath = c.endsWith('java.exe') ? c : path.join(c, 'bin', 'java.exe');
        if (fs.existsSync(javaPath)) return javaPath;
      }
    }
    return 'java';
  }
}
