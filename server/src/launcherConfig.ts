import path from 'path';
import fs from 'fs';
import type { LauncherPublicConfig } from '@lazycity/shared';
import { PUBLIC_URL } from './publicUrls';

const DATA_DIR = process.env.DATA_DIR || './data';
const CONFIG_PATH = path.join(DATA_DIR, 'launcher.config.json');

export function defaults(): LauncherPublicConfig {
  return {
    name: 'LazyCity',
    tagline: 'Launcher officiel',
    apiUrl: PUBLIC_URL,
    premiumOnly: true,
    branding: {
      logo: '/api/launcher/assets/logo.png',
      background: '/api/launcher/assets/background.png',
      accentColor: '#22c55e',
    },
    links: {},
    banner: { text: '', enabled: false },
  };
}

export function loadConfig(): LauncherPublicConfig {
  const base = defaults();
  if (!fs.existsSync(CONFIG_PATH)) return base;
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')) as Partial<LauncherPublicConfig>;
    return {
      ...base,
      ...raw,
      branding: { ...base.branding, ...(raw.branding || {}) },
      links: { ...(base.links || {}), ...(raw.links || {}) },
      banner: {
        text: raw.banner?.text ?? base.banner?.text ?? '',
        enabled: raw.banner?.enabled ?? base.banner?.enabled ?? false,
      },
    };
  } catch {
    return base;
  }
}

export function saveConfig(patch: Partial<LauncherPublicConfig>): LauncherPublicConfig {
  const current = loadConfig();
  const next: LauncherPublicConfig = {
    ...current,
    ...patch,
    branding: { ...current.branding, ...(patch.branding || {}) },
    links: { ...(current.links || {}), ...(patch.links || {}) },
    banner: {
      text: patch.banner?.text ?? current.banner?.text ?? '',
      enabled: patch.banner?.enabled ?? current.banner?.enabled ?? false,
    },
  };
  // Keep asset paths as relative API paths in stored file
  if (next.branding.logo?.includes('/api/launcher/assets/')) {
    next.branding.logo = '/api/launcher/assets/logo.png';
  }
  if (next.branding.background?.includes('/api/launcher/assets/')) {
    next.branding.background = '/api/launcher/assets/background.png';
  }
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2));
  return loadConfig();
}

export function getBrandingDir(): string {
  const dir = path.join(DATA_DIR, 'branding');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
