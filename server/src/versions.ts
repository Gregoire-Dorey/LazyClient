import type { MinecraftVersionInfo, ModLoader, ModLoaderVersion } from '@lazycity/shared';

const VERSION_MANIFEST_URL = 'https://launchermeta.mojang.com/mc/game/version_manifest_v2.json';

let cachedVersions: MinecraftVersionInfo[] | null = null;
let cacheTime = 0;
const CACHE_TTL = 3600_000;

export async function fetchMinecraftVersions(): Promise<MinecraftVersionInfo[]> {
  if (cachedVersions && Date.now() - cacheTime < CACHE_TTL) {
    return cachedVersions;
  }

  const response = await fetch(VERSION_MANIFEST_URL);
  if (!response.ok) throw new Error('Impossible de récupérer les versions Minecraft');

  const data = await response.json() as {
    versions: Array<{ id: string; type: string; releaseTime: string }>;
  };

  cachedVersions = data.versions.map(v => ({
    id: v.id,
    type: v.type as MinecraftVersionInfo['type'],
    releaseTime: v.releaseTime,
  }));

  cacheTime = Date.now();
  return cachedVersions;
}

export async function fetchModLoaderVersions(minecraft: string, loader: ModLoader): Promise<ModLoaderVersion[]> {
  switch (loader) {
    case 'fabric':
      return fetchFabricVersions(minecraft);
    case 'forge':
      return fetchForgeVersions(minecraft);
    case 'neoforge':
      return fetchNeoForgeVersions(minecraft);
    case 'quilt':
      return fetchQuiltVersions(minecraft);
    default:
      return [];
  }
}

async function fetchFabricVersions(minecraft: string): Promise<ModLoaderVersion[]> {
  try {
    const res = await fetch('https://meta.fabricmc.net/v2/versions/loader');
    if (!res.ok) return [];
    const loaders = await res.json() as Array<{ version: string; stable: boolean }>;

    const gameRes = await fetch(`https://meta.fabricmc.net/v2/versions/loader/${minecraft}`);
    if (!gameRes.ok) return [];

    const gameLoaders = await gameRes.json() as Array<{ loader: { version: string; stable: boolean } }>;
    return gameLoaders.slice(0, 10).map(g => ({
      minecraft,
      loader: 'fabric' as ModLoader,
      version: g.loader.version,
      stable: g.loader.stable,
    }));
  } catch {
    return [];
  }
}

async function fetchForgeVersions(minecraft: string): Promise<ModLoaderVersion[]> {
  try {
    const res = await fetch(`https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json`);
    if (!res.ok) return [];
    const data = await res.json() as { promos: Record<string, string> };

    const versions: ModLoaderVersion[] = [];
    for (const [key, version] of Object.entries(data.promos)) {
      if (key.startsWith(minecraft + '-')) {
        versions.push({
          minecraft,
          loader: 'forge',
          version: `${minecraft}-${version}`,
          stable: key.includes('recommended'),
        });
      }
    }
    return versions;
  } catch {
    return [];
  }
}

async function fetchNeoForgeVersions(minecraft: string): Promise<ModLoaderVersion[]> {
  try {
    const res = await fetch('https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml');
    if (!res.ok) return [];
    const xml = await res.text();

    const versions: ModLoaderVersion[] = [];
    const versionRegex = /<version>([^<]+)<\/version>/g;
    let match;
    while ((match = versionRegex.exec(xml)) !== null) {
      const ver = match[1];
      if (ver.startsWith(minecraft)) {
        versions.push({
          minecraft,
          loader: 'neoforge',
          version: ver,
          stable: true,
        });
      }
    }
    return versions.slice(-5).reverse();
  } catch {
    return [];
  }
}

async function fetchQuiltVersions(minecraft: string): Promise<ModLoaderVersion[]> {
  try {
    const res = await fetch(`https://meta.quiltmc.org/v3/versions/loader/${minecraft}`);
    if (!res.ok) return [];
    const loaders = await res.json() as Array<{ loader: { version: string; stable: boolean } }>;
    return loaders.slice(0, 10).map(l => ({
      minecraft,
      loader: 'quilt' as ModLoader,
      version: l.loader.version,
      stable: l.loader.stable,
    }));
  } catch {
    return [];
  }
}
