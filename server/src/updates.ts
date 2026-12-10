import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import type { LauncherPlatform, LauncherRelease, LauncherUpdateFile, LauncherUpdateInfo } from '@lazycity/shared';

const DATA_DIR = process.env.DATA_DIR || './data';
const UPDATES_DIR = path.join(DATA_DIR, 'updates');
const MANIFEST_PATH = path.join(UPDATES_DIR, 'manifest.json');

interface Manifest {
  releases: LauncherRelease[];
}

function ensureDir(): void {
  fs.mkdirSync(UPDATES_DIR, { recursive: true });
}

function readManifest(): Manifest {
  ensureDir();
  if (!fs.existsSync(MANIFEST_PATH)) return { releases: [] };
  try {
    const data = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8')) as Manifest;
    return { releases: Array.isArray(data.releases) ? data.releases : [] };
  } catch {
    return { releases: [] };
  }
}

function writeManifest(manifest: Manifest): void {
  ensureDir();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
}

export function parseVersion(version: string): number[] {
  return version
    .replace(/^v/i, '')
    .split(/[.+-]/)
    .map(part => parseInt(part.replace(/\D/g, ''), 10) || 0);
}

/** >0 si a > b, <0 si a < b, 0 si égal */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

export function isValidVersion(version: string): boolean {
  return /^\d+(\.\d+){0,3}([-+][a-zA-Z0-9._-]+)?$/.test(version.trim());
}

export function detectPlatform(filename: string): LauncherPlatform | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.exe') || lower.endsWith('.msi') || lower.endsWith('.nupkg')) return 'win32';
  if (lower.endsWith('.appimage') || lower.endsWith('.deb') || lower.endsWith('.rpm') || lower.endsWith('.tar.gz')) {
    return 'linux';
  }
  if (lower.endsWith('.dmg') || lower.endsWith('.pkg') || lower.endsWith('.zip')) {
    // .zip ambigu — on laisse le choix côté admin, mais on propose darwin pour .dmg/.pkg
    if (lower.endsWith('.dmg') || lower.endsWith('.pkg')) return 'darwin';
  }
  return null;
}

export function listReleases(): LauncherRelease[] {
  return readManifest().releases
    .slice()
    .sort((a, b) => compareVersions(b.version, a.version));
}

export function getLatestForPlatform(platform: LauncherPlatform): LauncherUpdateInfo | null {
  const releases = listReleases();
  for (const release of releases) {
    const file = release.files.find(f => f.platform === platform);
    if (!file) continue;
    return {
      version: release.version,
      notes: release.notes,
      publishedAt: release.publishedAt,
      downloadUrl: `/api/launcher/updates/${encodeURIComponent(release.version)}/download?platform=${platform}`,
      filename: file.filename,
      size: file.size,
      sha256: file.sha256,
      platform,
    };
  }
  return null;
}

export function getReleaseFilePath(version: string, platform: LauncherPlatform): { release: LauncherRelease; file: LauncherUpdateFile; absPath: string } | null {
  const release = readManifest().releases.find(r => r.version === version);
  if (!release) return null;
  const file = release.files.find(f => f.platform === platform);
  if (!file) return null;
  const absPath = path.join(UPDATES_DIR, version, file.filename);
  if (!fs.existsSync(absPath)) return null;
  return { release, file, absPath };
}

export function publishRelease(opts: {
  version: string;
  notes: string;
  platform: LauncherPlatform;
  tempPath: string;
  originalFilename: string;
}): LauncherRelease {
  const version = opts.version.trim().replace(/^v/i, '');
  if (!isValidVersion(version)) {
    throw new Error('Version invalide (ex: 1.2.0)');
  }

  ensureDir();
  const versionDir = path.join(UPDATES_DIR, version);
  fs.mkdirSync(versionDir, { recursive: true });

  const safeName = path.basename(opts.originalFilename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const destPath = path.join(versionDir, safeName);

  // Remplace l’ancien fichier de cette plateforme s’il existe sous un autre nom
  const manifest = readManifest();
  let release = manifest.releases.find(r => r.version === version);
  if (release) {
    const old = release.files.find(f => f.platform === opts.platform);
    if (old) {
      const oldPath = path.join(versionDir, old.filename);
      if (fs.existsSync(oldPath) && path.resolve(oldPath) !== path.resolve(destPath)) {
        try { fs.unlinkSync(oldPath); } catch { /* ignore */ }
      }
      release.files = release.files.filter(f => f.platform !== opts.platform);
    }
  }

  fs.renameSync(opts.tempPath, destPath);
  const buffer = fs.readFileSync(destPath);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const fileMeta: LauncherUpdateFile = {
    platform: opts.platform,
    filename: safeName,
    size: buffer.length,
    sha256,
  };

  if (!release) {
    release = {
      version,
      notes: opts.notes.trim(),
      publishedAt: new Date().toISOString(),
      files: [fileMeta],
    };
    manifest.releases.push(release);
  } else {
    release.notes = opts.notes.trim() || release.notes;
    release.publishedAt = new Date().toISOString();
    release.files.push(fileMeta);
  }

  writeManifest(manifest);
  return release;
}

export function deleteRelease(version: string): boolean {
  const manifest = readManifest();
  const idx = manifest.releases.findIndex(r => r.version === version);
  if (idx < 0) return false;

  manifest.releases.splice(idx, 1);
  writeManifest(manifest);

  const versionDir = path.join(UPDATES_DIR, version);
  if (fs.existsSync(versionDir)) {
    fs.rmSync(versionDir, { recursive: true, force: true });
  }
  return true;
}

export function getUpdatesDir(): string {
  ensureDir();
  return UPDATES_DIR;
}
