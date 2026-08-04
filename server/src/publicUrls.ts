import type { Instance } from '@lazycity/shared';
import path from 'path';

const PUBLIC_URL = (process.env.PUBLIC_URL || 'http://localhost:3001').replace(/\/$/, '');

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
  return {
    ...instance,
    iconUrl: `${PUBLIC_URL}/api/instances/${instance.id}/icon`,
  };
}

export function withPublicBrandingUrls<T extends { branding?: { logo?: string; background?: string } }>(config: T): T {
  if (!config.branding) return config;
  return {
    ...config,
    branding: {
      ...config.branding,
      logo: resolveAssetUrl(config.branding.logo, '/api/launcher/assets/logo.png'),
      background: resolveAssetUrl(config.branding.background, '/api/launcher/assets/background.png'),
    },
  };
}

export { PUBLIC_URL };
