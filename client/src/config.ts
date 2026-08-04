import fs from 'fs';
import path from 'path';
import type { LauncherPublicConfig } from '@lazycity/shared';

const DEFAULT: LauncherPublicConfig = {
  name: 'LazyCity',
  tagline: 'Launcher officiel',
  apiUrl: 'http://localhost:3001',
  premiumOnly: true,
  branding: {
    logo: 'assets/logo.png',
    background: 'assets/background.png',
    accentColor: '#22c55e',
    accentHover: '#4ade80',
    surfaceColor: '#18181b',
    textColor: '#f4f4f5',
  },
  icons: { default: 'assets/logo.png' },
};

export function loadLauncherConfig(appRoot: string): LauncherPublicConfig {
  const candidates = [
    path.join(appRoot, 'launcher.config.json'),
    path.join(appRoot, '..', 'launcher.config.json'),
    path.join(__dirname, '..', 'launcher.config.json'),
  ];

  for (const file of candidates) {
    if (fs.existsSync(file)) {
      try {
        return { ...DEFAULT, ...JSON.parse(fs.readFileSync(file, 'utf-8')) };
      } catch { /* ignore */ }
    }
  }
  return DEFAULT;
}

export function resolveAsset(appRoot: string, relativePath: string): string {
  const clean = relativePath.replace(/^\//, '');
  const candidates = [
    path.join(appRoot, clean),
    path.join(appRoot, '..', clean),
    path.join(__dirname, '..', clean),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return path.join(appRoot, clean);
}
