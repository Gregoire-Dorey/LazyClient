import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import type { ContentFile, Instance, ModFile } from '@lazycity/shared';

const DATA_DIR = process.env.DATA_DIR || './data';
const DB_PATH = path.join(DATA_DIR, 'launcher.db');
const MODS_DIR = path.join(DATA_DIR, 'mods');
const RESOURCEPACKS_DIR = path.join(DATA_DIR, 'resourcepacks');
const SHADERS_DIR = path.join(DATA_DIR, 'shaders');
const INSTANCE_ICONS_DIR = path.join(DATA_DIR, 'instance-icons');
const INSTANCE_BACKGROUNDS_DIR = path.join(DATA_DIR, 'instance-backgrounds');
const BRANDING_ICONS_DIR = path.join(DATA_DIR, 'branding', 'icons');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(MODS_DIR, { recursive: true });
fs.mkdirSync(RESOURCEPACKS_DIR, { recursive: true });
fs.mkdirSync(SHADERS_DIR, { recursive: true });
fs.mkdirSync(INSTANCE_ICONS_DIR, { recursive: true });
fs.mkdirSync(INSTANCE_BACKGROUNDS_DIR, { recursive: true });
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
    server_host TEXT DEFAULT '',
    server_port INTEGER DEFAULT 25565,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS mods (
    id TEXT PRIMARY KEY,
    instance_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    display_name TEXT NOT NULL,
    enabled INTEGER DEFAULT 1,
    required INTEGER DEFAULT 1,
    size INTEGER DEFAULT 0,
    sha256 TEXT,
    uploaded_at TEXT NOT NULL,
    FOREIGN KEY (instance_id) REFERENCES instances(id) ON DELETE CASCADE
  );
`);

try {
  db.exec('ALTER TABLE mods ADD COLUMN required INTEGER DEFAULT 1');
} catch {
  /* colonne déjà présente */
}

try {
  db.exec("ALTER TABLE instances ADD COLUMN server_host TEXT DEFAULT ''");
} catch {
  /* colonne déjà présente */
}

try {
  db.exec('ALTER TABLE instances ADD COLUMN server_port INTEGER DEFAULT 25565');
} catch {
  /* colonne déjà présente */
}

try {
  db.exec("ALTER TABLE instances ADD COLUMN whats_new TEXT DEFAULT ''");
} catch {
  /* colonne déjà présente */
}

db.exec(`

  CREATE TABLE IF NOT EXISTS resource_packs (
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

  CREATE TABLE IF NOT EXISTS shaders (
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
  server_host: string | null;
  server_port: number | null;
  whats_new: string | null;
  created_at: string;
  updated_at: string;
}

interface ContentRow {
  id: string;
  instance_id: string;
  filename: string;
  display_name: string;
  enabled: number;
  size: number;
  sha256: string | null;
  uploaded_at: string;
}

interface ModRow extends ContentRow {
  required: number | null;
}

function rowToContent(row: ContentRow): ContentFile {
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

function rowToMod(row: ModRow): ModFile {
  return {
    ...rowToContent(row),
    required: row.required !== 0,
  };
}

function getModsForInstance(instanceId: string): ModFile[] {
  const rows = db.prepare(
    'SELECT * FROM mods WHERE instance_id = ? ORDER BY required DESC, display_name'
  ).all(instanceId) as unknown as ModRow[];
  return rows.map(rowToMod);
}

function getContentForInstance(table: 'resource_packs' | 'shaders', instanceId: string): ContentFile[] {
  const rows = db.prepare(`SELECT * FROM ${table} WHERE instance_id = ? ORDER BY display_name`).all(instanceId) as unknown as ContentRow[];
  return rows.map(rowToContent);
}

function rowToInstance(row: InstanceRow): Instance {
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
    serverHost: row.server_host ?? '',
    serverPort: row.server_port ?? 25565,
    whatsNew: row.whats_new ?? '',
    mods: getModsForInstance(row.id),
    resourcePacks: getContentForInstance('resource_packs', row.id),
    shaders: getContentForInstance('shaders', row.id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface AdminUserRecord {
  id: string;
  username: string;
  createdAt: string;
}

interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  created_at: string;
}

function rowToAdminUser(row: Pick<UserRow, 'id' | 'username' | 'created_at'>): AdminUserRecord {
  return {
    id: row.id,
    username: row.username,
    createdAt: row.created_at,
  };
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

export function authenticateUser(username: string, password: string): AdminUserRecord | null {
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as UserRow | undefined;
  if (!row) return null;
  if (!bcrypt.compareSync(password, row.password_hash)) return null;
  return rowToAdminUser(row);
}

/** @deprecated use authenticateUser */
export function verifyUser(username: string, password: string): boolean {
  return !!authenticateUser(username, password);
}

export function listUsers(): AdminUserRecord[] {
  const rows = db.prepare('SELECT id, username, created_at FROM users ORDER BY username').all() as unknown as Array<Pick<UserRow, 'id' | 'username' | 'created_at'>>;
  return rows.map(rowToAdminUser);
}

export function getUserById(id: string): AdminUserRecord | null {
  const row = db.prepare('SELECT id, username, created_at FROM users WHERE id = ?').get(id) as Pick<UserRow, 'id' | 'username' | 'created_at'> | undefined;
  return row ? rowToAdminUser(row) : null;
}

export function countUsers(): number {
  const row = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  return row.count;
}

export function createUser(username: string, password: string): AdminUserRecord {
  const trimmed = username.trim();
  if (!trimmed) throw new Error('Nom d\'utilisateur requis');
  if (trimmed.length < 3) throw new Error('Nom d\'utilisateur trop court (min. 3)');
  if (password.length < 4) throw new Error('Mot de passe trop court (min. 4)');

  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(trimmed);
  if (existing) throw new Error('Ce nom d\'utilisateur existe déjà');

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)').run(
    id,
    trimmed,
    bcrypt.hashSync(password, 12),
    now
  );

  return { id, username: trimmed, createdAt: now };
}

export function updateUserPassword(id: string, password: string): boolean {
  if (password.length < 4) throw new Error('Mot de passe trop court (min. 4)');
  const result = db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    bcrypt.hashSync(password, 12),
    id
  );
  return result.changes > 0;
}

export function deleteUser(id: string): void {
  if (countUsers() <= 1) {
    throw new Error('Impossible de supprimer le dernier administrateur');
  }
  const result = db.prepare('DELETE FROM users WHERE id = ?').run(id);
  if (result.changes === 0) throw new Error('Utilisateur introuvable');
}

export function getAllInstances(): Instance[] {
  const rows = db.prepare('SELECT * FROM instances ORDER BY name').all() as unknown as InstanceRow[];
  return rows.map(rowToInstance);
}

export function getInstance(id: string): Instance | null {
  const row = db.prepare('SELECT * FROM instances WHERE id = ?').get(id) as InstanceRow | undefined;
  if (!row) return null;
  return rowToInstance(row);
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
  serverHost?: string;
  serverPort?: number;
  whatsNew?: string;
}): Instance {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO instances (id, name, description, minecraft_version, mod_loader, mod_loader_version,
      java_version, min_ram, max_ram, jvm_args, game_args, icon, server_host, server_port, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
    (data.serverHost ?? '').trim(),
    data.serverPort ?? 25565,
    now,
    now
  );

  fs.mkdirSync(path.join(MODS_DIR, id), { recursive: true });
  fs.mkdirSync(path.join(RESOURCEPACKS_DIR, id), { recursive: true });
  fs.mkdirSync(path.join(SHADERS_DIR, id), { recursive: true });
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
  serverHost: string;
  serverPort: number;
  whatsNew: string;
}>): Instance | null {
  const existing = getInstance(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const serverHost = data.serverHost !== undefined
    ? data.serverHost.trim()
    : existing.serverHost;
  const serverPort = data.serverPort !== undefined
    ? data.serverPort
    : existing.serverPort;

  db.prepare(`
    UPDATE instances SET
      name = ?, description = ?, minecraft_version = ?, mod_loader = ?,
      mod_loader_version = ?, java_version = ?, min_ram = ?, max_ram = ?,
      jvm_args = ?, game_args = ?, icon = ?, server_host = ?, server_port = ?,
      whats_new = ?, updated_at = ?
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
    serverHost,
    serverPort || 25565,
    data.whatsNew !== undefined ? data.whatsNew : (existing.whatsNew ?? ''),
    now,
    id
  );

  return getInstance(id);
}

export function deleteInstance(id: string): boolean {
  const result = db.prepare('DELETE FROM instances WHERE id = ?').run(id);
  for (const dir of [path.join(MODS_DIR, id), path.join(RESOURCEPACKS_DIR, id), path.join(SHADERS_DIR, id)]) {
    if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  }
  clearInstanceIconFiles(id);
  return result.changes > 0;
}

function addContent(
  table: 'resource_packs' | 'shaders',
  instanceId: string,
  file: { filename: string; displayName: string; size: number; sha256?: string }
): ContentFile | null {
  if (!getInstance(instanceId)) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO ${table} (id, instance_id, filename, display_name, enabled, size, sha256, uploaded_at)
    VALUES (?, ?, ?, ?, 1, ?, ?, ?)
  `).run(id, instanceId, file.filename, file.displayName, file.size, file.sha256 ?? null, now);

  return getContentForInstance(table, instanceId).find(m => m.id === id)!;
}

function toggleContent(
  table: 'resource_packs' | 'shaders',
  instanceId: string,
  contentId: string,
  enabled: boolean
): ContentFile | null {
  const result = db.prepare(`UPDATE ${table} SET enabled = ? WHERE id = ? AND instance_id = ?`).run(enabled ? 1 : 0, contentId, instanceId);
  if (result.changes === 0) return null;
  return getContentForInstance(table, instanceId).find(m => m.id === contentId) ?? null;
}

function deleteContent(
  table: 'mods' | 'resource_packs' | 'shaders',
  baseDir: string,
  instanceId: string,
  contentId: string
): boolean {
  const row = db.prepare(`SELECT filename FROM ${table} WHERE id = ? AND instance_id = ?`).get(contentId, instanceId) as { filename: string } | undefined;
  if (!row) return false;

  const filePath = path.join(baseDir, instanceId, row.filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

  const result = db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(contentId);
  return result.changes > 0;
}

function ensureContentDir(baseDir: string, instanceId: string): string {
  const dir = path.join(baseDir, instanceId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function addMod(
  instanceId: string,
  file: { filename: string; displayName: string; size: number; sha256?: string; required?: boolean }
): ModFile | null {
  if (!getInstance(instanceId)) return null;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const required = file.required !== false ? 1 : 0;

  db.prepare(`
    INSERT INTO mods (id, instance_id, filename, display_name, enabled, required, size, sha256, uploaded_at)
    VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)
  `).run(id, instanceId, file.filename, file.displayName, required, file.size, file.sha256 ?? null, now);

  return getModsForInstance(instanceId).find(m => m.id === id)!;
}

export function updateMod(
  instanceId: string,
  modId: string,
  data: { enabled?: boolean; required?: boolean }
): ModFile | null {
  const existing = getModsForInstance(instanceId).find(m => m.id === modId);
  if (!existing) return null;

  db.prepare(`
    UPDATE mods SET enabled = ?, required = ? WHERE id = ? AND instance_id = ?
  `).run(
    (data.enabled ?? existing.enabled) ? 1 : 0,
    (data.required ?? existing.required) ? 1 : 0,
    modId,
    instanceId
  );

  return getModsForInstance(instanceId).find(m => m.id === modId) ?? null;
}

export function toggleMod(instanceId: string, modId: string, enabled: boolean): ModFile | null {
  return updateMod(instanceId, modId, { enabled });
}

export function setModRequired(instanceId: string, modId: string, required: boolean): ModFile | null {
  // Un mod obligatoire est toujours activé côté admin
  return updateMod(instanceId, modId, required ? { required: true, enabled: true } : { required: false });
}

export function deleteMod(instanceId: string, modId: string): boolean {
  return deleteContent('mods', MODS_DIR, instanceId, modId);
}

export function getModPath(instanceId: string, filename: string): string {
  return path.join(MODS_DIR, instanceId, filename);
}

export function getModsDir(instanceId: string): string {
  return ensureContentDir(MODS_DIR, instanceId);
}

export function addResourcePack(instanceId: string, file: { filename: string; displayName: string; size: number; sha256?: string }): ContentFile | null {
  return addContent('resource_packs', instanceId, file);
}

export function toggleResourcePack(instanceId: string, packId: string, enabled: boolean): ContentFile | null {
  return toggleContent('resource_packs', instanceId, packId, enabled);
}

export function deleteResourcePack(instanceId: string, packId: string): boolean {
  return deleteContent('resource_packs', RESOURCEPACKS_DIR, instanceId, packId);
}

export function getResourcePackPath(instanceId: string, filename: string): string {
  return path.join(RESOURCEPACKS_DIR, instanceId, filename);
}

export function getResourcePacksDir(instanceId: string): string {
  return ensureContentDir(RESOURCEPACKS_DIR, instanceId);
}

export function addShader(instanceId: string, file: { filename: string; displayName: string; size: number; sha256?: string }): ContentFile | null {
  return addContent('shaders', instanceId, file);
}

export function toggleShader(instanceId: string, shaderId: string, enabled: boolean): ContentFile | null {
  return toggleContent('shaders', instanceId, shaderId, enabled);
}

export function deleteShader(instanceId: string, shaderId: string): boolean {
  return deleteContent('shaders', SHADERS_DIR, instanceId, shaderId);
}

export function getShaderPath(instanceId: string, filename: string): string {
  return path.join(SHADERS_DIR, instanceId, filename);
}

export function getShadersDir(instanceId: string): string {
  return ensureContentDir(SHADERS_DIR, instanceId);
}

const INSTANCE_ICON_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'] as const;

export function getInstanceIconPath(instanceId: string, ext = '.png'): string {
  return path.join(INSTANCE_ICONS_DIR, `${instanceId}${ext}`);
}

export function findInstanceIconFile(instanceId: string): string | null {
  for (const ext of INSTANCE_ICON_EXTS) {
    const filePath = path.join(INSTANCE_ICONS_DIR, `${instanceId}${ext}`);
    if (fs.existsSync(filePath)) return filePath;
  }
  return null;
}

export function clearInstanceIconFiles(instanceId: string, keepPath?: string): void {
  for (const ext of INSTANCE_ICON_EXTS) {
    const filePath = path.join(INSTANCE_ICONS_DIR, `${instanceId}${ext}`);
    if (keepPath && path.resolve(filePath) === path.resolve(keepPath)) continue;
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
}

export function touchInstance(id: string): Instance | null {
  const existing = getInstance(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  db.prepare('UPDATE instances SET updated_at = ? WHERE id = ?').run(now, id);
  return getInstance(id);
}

export function getDefaultIconPath(iconKey: string): string {
  return path.join(BRANDING_ICONS_DIR, `${iconKey}.png`);
}

export function resolveInstanceIconFile(instanceId: string, iconKey: string): string | null {
  const custom = findInstanceIconFile(instanceId);
  if (custom) return custom;

  const byKey = getDefaultIconPath(iconKey);
  if (fs.existsSync(byKey)) return byKey;

  const logo = path.join(DATA_DIR, 'branding', 'logo.png');
  if (fs.existsSync(logo)) return logo;

  return null;
}

export function findInstanceBackgroundFile(instanceId: string): string | null {
  for (const ext of INSTANCE_ICON_EXTS) {
    const filePath = path.join(INSTANCE_BACKGROUNDS_DIR, `${instanceId}${ext}`);
    if (fs.existsSync(filePath)) return filePath;
  }
  return null;
}

export function clearInstanceBackgroundFiles(instanceId: string, keepPath?: string): void {
  for (const ext of INSTANCE_ICON_EXTS) {
    const filePath = path.join(INSTANCE_BACKGROUNDS_DIR, `${instanceId}${ext}`);
    if (keepPath && path.resolve(filePath) === path.resolve(keepPath)) continue;
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
}

export function instanceHasBackground(instanceId: string): boolean {
  return !!findInstanceBackgroundFile(instanceId);
}

export { INSTANCE_ICON_EXTS };
export {
  MODS_DIR,
  RESOURCEPACKS_DIR,
  SHADERS_DIR,
  DATA_DIR,
  INSTANCE_ICONS_DIR,
  INSTANCE_BACKGROUNDS_DIR,
  BRANDING_ICONS_DIR,
  db,
};
