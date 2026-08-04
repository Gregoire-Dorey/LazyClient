import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import type { Instance, ModFile } from '@lazycity/shared';

const DATA_DIR = process.env.DATA_DIR || './data';
const DB_PATH = path.join(DATA_DIR, 'launcher.db');
const MODS_DIR = path.join(DATA_DIR, 'mods');
const INSTANCE_ICONS_DIR = path.join(DATA_DIR, 'instance-icons');
const BRANDING_ICONS_DIR = path.join(DATA_DIR, 'branding', 'icons');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(MODS_DIR, { recursive: true });
fs.mkdirSync(INSTANCE_ICONS_DIR, { recursive: true });
fs.mkdirSync(BRANDING_ICONS_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS instances (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    minecraft_version TEXT NOT NULL,
    mod_loader TEXT NOT NULL DEFAULT 'vanilla',
    mod_loader_version TEXT DEFAULT '',
    java_version TEXT DEFAULT '21',
    min_ram INTEGER DEFAULT 2048,
    max_ram INTEGER DEFAULT 4096,
    jvm_args TEXT DEFAULT '',
    game_args TEXT DEFAULT '',
    icon TEXT DEFAULT 'grass',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS mods (
    id TEXT PRIMARY KEY,
    instance_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    display_name TEXT NOT NULL,
    enabled INTEGER DEFAULT 1,
    size INTEGER DEFAULT 0,
    sha256 TEXT,
    uploaded_at TEXT NOT NULL,
    FOREIGN KEY (instance_id) REFERENCES instances(id) ON DELETE CASCADE
  );
`);

interface InstanceRow {
  id: string;
  name: string;
  description: string;
  minecraft_version: string;
  mod_loader: string;
  mod_loader_version: string;
  java_version: string;
  min_ram: number;
  max_ram: number;
  jvm_args: string;
  game_args: string;
  icon: string;
  created_at: string;
  updated_at: string;
}

interface ModRow {
  id: string;
  instance_id: string;
  filename: string;
  display_name: string;
  enabled: number;
  size: number;
  sha256: string | null;
  uploaded_at: string;
}

function rowToMod(row: ModRow): ModFile {
  return {
    id: row.id,
    filename: row.filename,
    displayName: row.display_name,
    enabled: row.enabled === 1,
    size: row.size,
    sha256: row.sha256 ?? undefined,
    uploadedAt: row.uploaded_at,
  };
}

function rowToInstance(row: InstanceRow, mods: ModFile[]): Instance {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    minecraftVersion: row.minecraft_version,
    modLoader: row.mod_loader as Instance['modLoader'],
    modLoaderVersion: row.mod_loader_version,
    javaVersion: row.java_version,
    minRam: row.min_ram,
    maxRam: row.max_ram,
    jvmArgs: row.jvm_args,
    gameArgs: row.game_args,
    icon: row.icon,
    mods,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getModsForInstance(instanceId: string): ModFile[] {
  const rows = db.prepare('SELECT * FROM mods WHERE instance_id = ? ORDER BY display_name').all(instanceId) as unknown as ModRow[];
  return rows.map(rowToMod);
}

export function initAdmin(username: string, password: string): void {
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) return;

  const hash = bcrypt.hashSync(password, 12);
  db.prepare('INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)').run(
    crypto.randomUUID(),
    username,
    hash,
    new Date().toISOString()
  );
}

export function verifyUser(username: string, password: string): boolean {
  const row = db.prepare('SELECT password_hash FROM users WHERE username = ?').get(username) as { password_hash: string } | undefined;
  if (!row) return false;
  return bcrypt.compareSync(password, row.password_hash);
}

export function getAllInstances(): Instance[] {
  const rows = db.prepare('SELECT * FROM instances ORDER BY name').all() as unknown as InstanceRow[];
  return rows.map(row => rowToInstance(row, getModsForInstance(row.id)));
}

export function getInstance(id: string): Instance | null {
  const row = db.prepare('SELECT * FROM instances WHERE id = ?').get(id) as InstanceRow | undefined;
  if (!row) return null;
  return rowToInstance(row, getModsForInstance(id));
}

export function createInstance(data: {
  name: string;
  description?: string;
  minecraftVersion: string;
  modLoader: string;
  modLoaderVersion?: string;
  javaVersion?: string;
  minRam?: number;
  maxRam?: number;
  jvmArgs?: string;
  gameArgs?: string;
  icon?: string;
}): Instance {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO instances (id, name, description, minecraft_version, mod_loader, mod_loader_version,
      java_version, min_ram, max_ram, jvm_args, game_args, icon, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    data.name,
    data.description ?? '',
    data.minecraftVersion,
    data.modLoader,
    data.modLoaderVersion ?? '',
    data.javaVersion ?? '21',
    data.minRam ?? 2048,
    data.maxRam ?? 4096,
    data.jvmArgs ?? '',
    data.gameArgs ?? '',
    data.icon ?? 'grass',
    now,
    now
  );

  fs.mkdirSync(path.join(MODS_DIR, id), { recursive: true });
  return getInstance(id)!;
}

export function updateInstance(id: string, data: Partial<{
  name: string;
  description: string;
  minecraftVersion: string;
  modLoader: string;
  modLoaderVersion: string;
  javaVersion: string;
  minRam: number;
  maxRam: number;
  jvmArgs: string;
  gameArgs: string;
  icon: string;
}>): Instance | null {
  const existing = getInstance(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE instances SET
      name = ?, description = ?, minecraft_version = ?, mod_loader = ?,
      mod_loader_version = ?, java_version = ?, min_ram = ?, max_ram = ?,
      jvm_args = ?, game_args = ?, icon = ?, updated_at = ?
    WHERE id = ?
  `).run(
    data.name ?? existing.name,
    data.description ?? existing.description,
    data.minecraftVersion ?? existing.minecraftVersion,
    data.modLoader ?? existing.modLoader,
    data.modLoaderVersion ?? existing.modLoaderVersion,
    data.javaVersion ?? existing.javaVersion,
    data.minRam ?? existing.minRam,
    data.maxRam ?? existing.maxRam,
    data.jvmArgs ?? existing.jvmArgs,
    data.gameArgs ?? existing.gameArgs,
    data.icon ?? existing.icon,
    now,
    id
  );

  return getInstance(id);
}

export function deleteInstance(id: string): boolean {
  const result = db.prepare('DELETE FROM instances WHERE id = ?').run(id);
  const modDir = path.join(MODS_DIR, id);
  if (fs.existsSync(modDir)) {
    fs.rmSync(modDir, { recursive: true, force: true });
  }
  const iconPath = getInstanceIconPath(id);
  if (fs.existsSync(iconPath)) {
    fs.unlinkSync(iconPath);
  }
  return result.changes > 0;
}

export function addMod(instanceId: string, file: { filename: string; displayName: string; size: number; sha256?: string }): ModFile | null {
  if (!getInstance(instanceId)) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO mods (id, instance_id, filename, display_name, enabled, size, sha256, uploaded_at)
    VALUES (?, ?, ?, ?, 1, ?, ?, ?)
  `).run(id, instanceId, file.filename, file.displayName, file.size, file.sha256 ?? null, now);

  return getModsForInstance(instanceId).find(m => m.id === id)!;
}

export function toggleMod(instanceId: string, modId: string, enabled: boolean): ModFile | null {
  const result = db.prepare('UPDATE mods SET enabled = ? WHERE id = ? AND instance_id = ?').run(enabled ? 1 : 0, modId, instanceId);
  if (result.changes === 0) return null;
  return getModsForInstance(instanceId).find(m => m.id === modId) ?? null;
}

export function deleteMod(instanceId: string, modId: string): boolean {
  const row = db.prepare('SELECT filename FROM mods WHERE id = ? AND instance_id = ?').get(modId, instanceId) as { filename: string } | undefined;
  if (!row) return false;

  const filePath = path.join(MODS_DIR, instanceId, row.filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

  const result = db.prepare('DELETE FROM mods WHERE id = ?').run(modId);
  return result.changes > 0;
}

export function getModPath(instanceId: string, filename: string): string {
  return path.join(MODS_DIR, instanceId, filename);
}

export function getModsDir(instanceId: string): string {
  const dir = path.join(MODS_DIR, instanceId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getInstanceIconPath(instanceId: string): string {
  return path.join(INSTANCE_ICONS_DIR, `${instanceId}.png`);
}

export function getDefaultIconPath(iconKey: string): string {
  return path.join(BRANDING_ICONS_DIR, `${iconKey}.png`);
}

export function resolveInstanceIconFile(instanceId: string, iconKey: string): string | null {
  const custom = getInstanceIconPath(instanceId);
  if (fs.existsSync(custom)) return custom;

  const byKey = getDefaultIconPath(iconKey);
  if (fs.existsSync(byKey)) return byKey;

  const logo = path.join(DATA_DIR, 'branding', 'logo.png');
  if (fs.existsSync(logo)) return logo;

  return null;
}

export { MODS_DIR, DATA_DIR, INSTANCE_ICONS_DIR, BRANDING_ICONS_DIR };
