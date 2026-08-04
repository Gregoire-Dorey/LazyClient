import path from 'path';
import fs from 'fs';
import type { LauncherPublicConfig } from '@lazycity/shared';
import { PUBLIC_URL } from './publicUrls';

const CONFIG_PATH = path.join(process.env.DATA_DIR || './data', 'launcher.config.json');

export function loadConfig(): LauncherPublicConfig {
  const defaults: LauncherPublicConfig = {
    name: 'LazyCity',
    tagline: 'Launcher officiel',
    apiUrl: PUBLIC_URL,
    premiumOnly: true,
    branding: {
      logo: '/api/launcher/assets/logo.png',
      background: '/api/launcher/assets/background.png',
      accentColor: '#22c55e',
    },
  };

  if (!fs.existsSync(CONFIG_PATH)) return defaults;
  try {
    return { ...defaults, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')) };
  } catch {
    return defaults;
  }
}
