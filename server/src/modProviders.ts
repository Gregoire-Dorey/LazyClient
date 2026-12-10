import type { ModLoader, ModSearchHit, ModVersionHit } from '@lazycity/shared';

const MODRINTH = 'https://api.modrinth.com/v2';
const CURSEFORGE = 'https://api.curseforge.com/v1';
const USER_AGENT = 'LazyCityLauncher/1.0 (admin panel)';

const LOADER_TO_MODRINTH: Record<string, string> = {
  fabric: 'fabric',
  forge: 'forge',
  neoforge: 'neoforge',
  quilt: 'quilt',
};

const LOADER_TO_CURSEFORGE: Record<string, number> = {
  forge: 1,
  fabric: 4,
  quilt: 5,
  neoforge: 6,
};

function curseforgeKey(): string | null {
  return process.env.CURSEFORGE_API_KEY?.trim() || null;
}

export async function searchMods(opts: {
  query: string;
  minecraftVersion: string;
  loader: ModLoader;
  source?: 'modrinth' | 'curseforge' | 'all';
  limit?: number;
}): Promise<ModSearchHit[]> {
  const source = opts.source || 'all';
  const limit = opts.limit || 20;
  const results: ModSearchHit[] = [];

  if (source === 'modrinth' || source === 'all') {
    results.push(...await searchModrinth(opts.query, opts.minecraftVersion, opts.loader, limit));
  }
  if ((source === 'curseforge' || source === 'all') && curseforgeKey()) {
    results.push(...await searchCurseforge(opts.query, opts.minecraftVersion, opts.loader, limit));
  }

  return results.slice(0, limit);
}

async function searchModrinth(
  query: string,
  mc: string,
  loader: ModLoader,
  limit: number
): Promise<ModSearchHit[]> {
  try {
    const facets: string[][] = [['project_type:mod']];
    if (mc) facets.push([`versions:${mc}`]);
    const mrLoader = LOADER_TO_MODRINTH[loader];
    if (mrLoader) facets.push([`categories:${mrLoader}`]);

    const url = new URL(`${MODRINTH}/search`);
    url.searchParams.set('query', query || ' ');
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('facets', JSON.stringify(facets));

    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) return [];
    const data = await res.json() as {
      hits: Array<{
        project_id: string;
        slug: string;
        title: string;
        description: string;
        icon_url?: string;
        downloads: number;
        categories?: string[];
      }>;
    };

    return (data.hits || []).map(h => ({
      source: 'modrinth' as const,
      id: h.project_id,
      slug: h.slug,
      title: h.title,
      description: h.description || '',
      iconUrl: h.icon_url || '',
      downloads: h.downloads || 0,
      categories: h.categories || [],
    }));
  } catch {
    return [];
  }
}

async function searchCurseforge(
  query: string,
  mc: string,
  loader: ModLoader,
  limit: number
): Promise<ModSearchHit[]> {
  const key = curseforgeKey();
  if (!key) return [];
  try {
    const url = new URL(`${CURSEFORGE}/mods/search`);
    url.searchParams.set('gameId', '432');
    url.searchParams.set('classId', '6'); // Mods
    url.searchParams.set('searchFilter', query || '');
    url.searchParams.set('pageSize', String(limit));
    if (mc) url.searchParams.set('gameVersion', mc);
    const cfLoader = LOADER_TO_CURSEFORGE[loader];
    if (cfLoader) url.searchParams.set('modLoaderType', String(cfLoader));

    const res = await fetch(url, {
      headers: { 'x-api-key': key, Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = await res.json() as {
      data: Array<{
        id: number;
        slug: string;
        name: string;
        summary?: string;
        logo?: { url?: string };
        downloadCount?: number;
        categories?: Array<{ name: string }>;
      }>;
    };

    return (data.data || []).map(m => ({
      source: 'curseforge' as const,
      id: String(m.id),
      slug: m.slug,
      title: m.name,
      description: m.summary || '',
      iconUrl: m.logo?.url || '',
      downloads: m.downloadCount || 0,
      categories: (m.categories || []).map(c => c.name),
    }));
  } catch {
    return [];
  }
}

export async function listModVersions(opts: {
  source: 'modrinth' | 'curseforge';
  projectId: string;
  minecraftVersion: string;
  loader: ModLoader;
}): Promise<ModVersionHit[]> {
  if (opts.source === 'modrinth') {
    return listModrinthVersions(opts.projectId, opts.minecraftVersion, opts.loader);
  }
  return listCurseforgeVersions(opts.projectId, opts.minecraftVersion, opts.loader);
}

async function listModrinthVersions(
  projectId: string,
  mc: string,
  loader: ModLoader
): Promise<ModVersionHit[]> {
  try {
    const url = new URL(`${MODRINTH}/project/${encodeURIComponent(projectId)}/version`);
    if (mc) url.searchParams.append('game_versions', JSON.stringify([mc]));
    const mrLoader = LOADER_TO_MODRINTH[loader];
    if (mrLoader) url.searchParams.append('loaders', JSON.stringify([mrLoader]));

    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) return [];
    const versions = await res.json() as Array<{
      id: string;
      name: string;
      version_number: string;
      loaders: string[];
      game_versions: string[];
      version_type: string;
      files: Array<{ filename: string; url: string; size: number; primary: boolean }>;
    }>;

    return versions.slice(0, 30).map(v => {
      const file = v.files.find(f => f.primary) || v.files[0];
      return {
        id: v.id,
        name: v.name,
        versionNumber: v.version_number,
        loaders: v.loaders || [],
        gameVersions: v.game_versions || [],
        filename: file?.filename || `${v.version_number}.jar`,
        downloadUrl: file?.url || '',
        fileSize: file?.size || 0,
        releaseType: v.version_type || 'release',
      };
    }).filter(v => v.downloadUrl);
  } catch {
    return [];
  }
}

async function listCurseforgeVersions(
  projectId: string,
  mc: string,
  loader: ModLoader
): Promise<ModVersionHit[]> {
  const key = curseforgeKey();
  if (!key) return [];
  try {
    const url = new URL(`${CURSEFORGE}/mods/${encodeURIComponent(projectId)}/files`);
    url.searchParams.set('pageSize', '30');
    if (mc) url.searchParams.set('gameVersion', mc);
    const cfLoader = LOADER_TO_CURSEFORGE[loader];
    if (cfLoader) url.searchParams.set('modLoaderType', String(cfLoader));

    const res = await fetch(url, {
      headers: { 'x-api-key': key, Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = await res.json() as {
      data: Array<{
        id: number;
        displayName: string;
        fileName: string;
        fileLength: number;
        downloadUrl?: string;
        gameVersions?: string[];
        releaseType: number;
      }>;
    };

    const releaseLabel = (t: number) => (t === 1 ? 'release' : t === 2 ? 'beta' : 'alpha');

    return (data.data || [])
      .filter(f => f.downloadUrl)
      .map(f => ({
        id: String(f.id),
        name: f.displayName,
        versionNumber: f.displayName,
        loaders: [],
        gameVersions: f.gameVersions || [],
        filename: f.fileName,
        downloadUrl: f.downloadUrl!,
        fileSize: f.fileLength || 0,
        releaseType: releaseLabel(f.releaseType),
      }));
  } catch {
    return [];
  }
}

export async function downloadModFile(downloadUrl: string): Promise<Buffer> {
  const res = await fetch(downloadUrl, {
    headers: { 'User-Agent': USER_AGENT },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`Téléchargement échoué (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

export function curseforgeEnabled(): boolean {
  return !!curseforgeKey();
}
