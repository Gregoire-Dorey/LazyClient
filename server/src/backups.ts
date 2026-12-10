import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { spawnSync } from 'child_process';
import type { BackupInfo } from '@lazycity/shared';

const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

function ensureDir(): void {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

export function listBackups(): BackupInfo[] {
  ensureDir();
  return fs.readdirSync(BACKUPS_DIR)
    .filter(f => f.endsWith('.tar.gz') || f.endsWith('.tgz') || f.endsWith('.zip'))
    .map(filename => {
      const abs = path.join(BACKUPS_DIR, filename);
      const stat = fs.statSync(abs);
      return {
        id: filename,
        filename,
        size: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getBackupPath(id: string): string | null {
  const safe = path.basename(id);
  const abs = path.join(BACKUPS_DIR, safe);
  if (!fs.existsSync(abs)) return null;
  return abs;
}

export function createBackup(): BackupInfo {
  ensureDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `lazycity-backup-${stamp}.tar.gz`;
  const dest = path.join(BACKUPS_DIR, filename);

  // Exclure le dossier backups lui-même pour éviter la récursion
  const result = spawnSync(
    'tar',
    [
      '-czf', dest,
      '--exclude=backups',
      '--exclude=updates/_tmp',
      '-C', DATA_DIR,
      '.',
    ],
    { encoding: 'utf-8' }
  );

  if (result.status !== 0 || !fs.existsSync(dest)) {
    const err = (result.stderr || result.stdout || 'tar a échoué').toString().trim();
    throw new Error(`Échec de la sauvegarde: ${err || 'tar indisponible'}`);
  }

  const stat = fs.statSync(dest);
  return {
    id: filename,
    filename,
    size: stat.size,
    createdAt: stat.mtime.toISOString(),
  };
}

export function deleteBackup(id: string): boolean {
  const abs = getBackupPath(id);
  if (!abs) return false;
  fs.unlinkSync(abs);
  return true;
}

export function restoreBackup(id: string): void {
  const abs = getBackupPath(id);
  if (!abs) throw new Error('Sauvegarde introuvable');

  // Snapshot de sécurité avant restore
  try {
    createBackup();
  } catch {
    /* best effort */
  }

  const result = spawnSync(
    'tar',
    ['-xzf', abs, '-C', DATA_DIR, '--exclude=backups'],
    { encoding: 'utf-8' }
  );

  if (result.status !== 0) {
    const err = (result.stderr || result.stdout || 'tar a échoué').toString().trim();
    throw new Error(`Échec de la restauration: ${err}`);
  }
}

export function saveUploadedBackup(tempPath: string, originalName: string): BackupInfo {
  ensureDir();
  const safe = path.basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const filename = safe.endsWith('.tar.gz') || safe.endsWith('.tgz') || safe.endsWith('.zip')
    ? `${Date.now()}-${safe}`
    : `${Date.now()}-${safe}.tar.gz`;
  const dest = path.join(BACKUPS_DIR, filename);
  fs.renameSync(tempPath, dest);
  const stat = fs.statSync(dest);
  return {
    id: filename,
    filename,
    size: stat.size,
    createdAt: stat.mtime.toISOString(),
  };
}

export function getBackupsDir(): string {
  ensureDir();
  return BACKUPS_DIR;
}

export function newTempName(): string {
  return path.join(getBackupsDir(), `_upload-${crypto.randomUUID()}`);
}
