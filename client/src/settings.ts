import fs from 'fs';
import path from 'path';
import type { Instance, InstanceLocalSettings, LocalContentItem } from '@lazycity/shared';

export class SettingsStore {
  private overridesDir: string;

  constructor(dataDir: string) {
    this.overridesDir = path.join(dataDir, 'overrides');
    fs.mkdirSync(this.overridesDir, { recursive: true });
  }

  private pathFor(instanceId: string): string {
    return path.join(this.overridesDir, `${instanceId}.json`);
  }

  get(instanceId: string): InstanceLocalSettings {
    try {
      return JSON.parse(fs.readFileSync(this.pathFor(instanceId), 'utf-8')) as InstanceLocalSettings;
    } catch {
      return {};
    }
  }

  save(instanceId: string, settings: InstanceLocalSettings): InstanceLocalSettings {
    const next = { ...settings };
    fs.writeFileSync(this.pathFor(instanceId), JSON.stringify(next, null, 2));
    return next;
  }

  update(instanceId: string, patch: Partial<InstanceLocalSettings>): InstanceLocalSettings {
    const current = this.get(instanceId);
    return this.save(instanceId, { ...current, ...patch });
  }

  reset(instanceId: string): void {
    const file = this.pathFor(instanceId);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }

  setOverride(
    instanceId: string,
    kind: 'modOverrides' | 'packOverrides' | 'shaderOverrides',
    contentId: string,
    enabled: boolean
  ): InstanceLocalSettings {
    const current = this.get(instanceId);
    const map = { ...(current[kind] || {}) };
    map[contentId] = enabled;
    return this.update(instanceId, { [kind]: map });
  }

  resolveEnabled(adminEnabled: boolean, override: boolean | undefined): boolean {
    return override === undefined ? adminEnabled : override;
  }

  buildModItems(instance: Instance): LocalContentItem[] {
    const settings = this.get(instance.id);
    return instance.mods.map(mod => {
      const required = mod.required !== false;
      return {
        id: mod.id,
        filename: mod.filename,
        displayName: mod.displayName,
        size: mod.size,
        source: 'admin' as const,
        required,
        // Obligatoires : toujours actifs. Optionnels : override joueur possible.
        enabled: required
          ? true
          : this.resolveEnabled(mod.enabled, settings.modOverrides?.[mod.id]),
      };
    });
  }

  buildContentItems(
    instance: Instance,
    kind: 'packs' | 'shaders',
    instanceDir: string
  ): LocalContentItem[] {
    const settings = this.get(instance.id);
    const adminItems = kind === 'packs' ? (instance.resourcePacks || []) : (instance.shaders || []);
    const overrideKey = kind === 'packs' ? 'packOverrides' : 'shaderOverrides';
    const folder = kind === 'packs' ? 'resourcepacks' : 'shaderpacks';
    const dir = path.join(instanceDir, folder);
    fs.mkdirSync(dir, { recursive: true });

    const adminFilenames = new Set(adminItems.map(i => i.filename));
    const items: LocalContentItem[] = adminItems.map(item => ({
      id: item.id,
      filename: item.filename,
      displayName: item.displayName,
      size: item.size,
      source: 'admin' as const,
      enabled: this.resolveEnabled(item.enabled, settings[overrideKey]?.[item.id]),
    }));

    if (fs.existsSync(dir)) {
      for (const entry of fs.readdirSync(dir)) {
        if (!entry.toLowerCase().endsWith('.zip')) continue;
        if (entry.endsWith('.disabled')) continue;
        const base = entry.replace(/\.disabled$/i, '');
        if (adminFilenames.has(base) || adminFilenames.has(entry)) continue;

        const full = path.join(dir, entry);
        const stat = fs.statSync(full);
        if (!stat.isFile()) continue;

        items.push({
          filename: entry,
          displayName: entry.replace(/\.zip$/i, ''),
          size: stat.size,
          source: 'local',
          enabled: true,
        });
      }
    }

    return items;
  }
}
