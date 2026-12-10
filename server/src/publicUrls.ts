import type { Instance } from '@lazycity/shared';
import fs from 'fs';
import path from 'path';
import { instanceHasBackground } from './db';

const PUBLIC_URL = (process.env.PUBLIC_URL || 'http://localhost:3001').replace(/\/$/, '');
const BRANDING_DIR = path.join(process.env.DATA_DIR || './data', 'branding');

function assetVersion(filename: string): string {
  try {
    return String(fs.statSync(path.join(BRANDING_DIR, filename)).mtimeMs);
  } catch {
    return String(Date.now());
  }
}

function withCacheBust(url: string, filename: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}v=${assetVersion(filename)}`;
}

function resolveAssetUrl(relative: string | undefined, fallback: string): string {
  if (!relative) return `${PUBLIC_URL}${fallback}`;
  if (relative.startsWith('http')) return relative;
  if (relative.startsWith('/api/')) return `${PUBLIC_URL}${relative}`;

  const normalized = relative.replace(/\\/g, '/');
  if (normalized.includes('icons/')) {
    const name = path.basename(normalized, path.extname(normalized));
    return `${PUBLIC_URL}/api/launcher/icons/${name}`;
  }

  const filename = path.basename(normalized);
  return `${PUBLIC_URL}/api/launcher/assets/${filename}`;
}

export function withIconUrl(instance: Instance): Instance {
  const version = encodeURIComponent(instance.updatedAt || Date.now().toString());
  const hasBackground = instanceHasBackground(instance.id);
  return {
    ...instance,
    iconUrl: `${PUBLIC_URL}/api/instances/${instance.id}/icon?v=${version}`,
    backgroundUrl: hasBackground
      ? `${PUBLIC_URL}/api/instances/${instance.id}/background?v=${version}`
      : undefined,
    hasBackground,
  };
}

export function withPublicBrandingUrls<T extends { branding?: { logo?: string; background?: string } }>(config: T): T {
  if (!config.branding) return config;
  const logo = resolveAssetUrl(config.branding.logo, '/api/launcher/assets/logo.png');
  const background = resolveAssetUrl(config.branding.background, '/api/launcher/assets/background.png');
  return {
    ...config,
    branding: {
      ...config.branding,
      logo: withCacheBust(logo, 'logo.png'),
      background: withCacheBust(background, 'background.png'),
    },
  };
}

export { PUBLIC_URL };
