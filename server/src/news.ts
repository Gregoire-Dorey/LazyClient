import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import type { NewsPost } from '@lazycity/shared';
import { db } from './db';
import { PUBLIC_URL } from './publicUrls';

const DATA_DIR = process.env.DATA_DIR || './data';
export const NEWS_IMAGES_DIR = path.join(DATA_DIR, 'news');

fs.mkdirSync(NEWS_IMAGES_DIR, { recursive: true });

db.exec(`
  CREATE TABLE IF NOT EXISTS news_posts (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

try {
  db.exec('ALTER TABLE news_posts ADD COLUMN image TEXT');
} catch {
  /* colonne déjà présente */
}

interface NewsRow {
  id: string;
  title: string;
  body: string;
  published: number;
  image: string | null;
  created_at: string;
  updated_at: string;
}

function rowToPost(row: NewsRow): NewsPost {
  const image = row.image || undefined;
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    published: row.published === 1,
    image,
    imageUrl: image
      ? `${PUBLIC_URL}/api/news/${row.id}/image?v=${encodeURIComponent(row.updated_at)}`
      : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listNews(opts?: { publishedOnly?: boolean }): NewsPost[] {
  const rows = (opts?.publishedOnly
    ? db.prepare('SELECT * FROM news_posts WHERE published = 1 ORDER BY created_at DESC').all()
    : db.prepare('SELECT * FROM news_posts ORDER BY created_at DESC').all()
  ) as unknown as NewsRow[];
  return rows.map(rowToPost);
}

export function getNews(id: string): NewsPost | null {
  const row = db.prepare('SELECT * FROM news_posts WHERE id = ?').get(id) as NewsRow | undefined;
  return row ? rowToPost(row) : null;
}

export function createNews(data: {
  title: string;
  body: string;
  published?: boolean;
  image?: string | null;
}): NewsPost {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const published = data.published === false ? 0 : 1;
  db.prepare(`
    INSERT INTO news_posts (id, title, body, published, image, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, data.title.trim(), data.body.trim(), published, data.image || null, now, now);
  return getNews(id)!;
}

export function updateNews(
  id: string,
  data: Partial<{ title: string; body: string; published: boolean; image: string | null; clearImage: boolean }>
): NewsPost | null {
  const existing = getNews(id);
  if (!existing) return null;
  const now = new Date().toISOString();

  let image: string | null = existing.image || null;
  if (data.clearImage) {
    if (image) removeNewsImageFile(image);
    image = null;
  } else if (data.image !== undefined) {
    if (existing.image && existing.image !== data.image) {
      removeNewsImageFile(existing.image);
    }
    image = data.image;
  }

  db.prepare(`
    UPDATE news_posts SET title = ?, body = ?, published = ?, image = ?, updated_at = ?
    WHERE id = ?
  `).run(
    data.title?.trim() ?? existing.title,
    data.body?.trim() ?? existing.body,
    data.published !== undefined ? (data.published ? 1 : 0) : (existing.published ? 1 : 0),
    image,
    now,
    id
  );
  return getNews(id);
}

export function deleteNews(id: string): boolean {
  const existing = getNews(id);
  if (!existing) return false;
  if (existing.image) removeNewsImageFile(existing.image);
  return db.prepare('DELETE FROM news_posts WHERE id = ?').run(id).changes > 0;
}

export function getNewsImagePath(filename: string): string | null {
  const safe = path.basename(filename);
  const abs = path.join(NEWS_IMAGES_DIR, safe);
  if (!fs.existsSync(abs)) return null;
  return abs;
}

function removeNewsImageFile(filename: string): void {
  const abs = getNewsImagePath(filename);
  if (abs) {
    try { fs.unlinkSync(abs); } catch { /* ignore */ }
  }
}

export function storeNewsImage(tempPath: string, originalName: string, newsId: string): string {
  fs.mkdirSync(NEWS_IMAGES_DIR, { recursive: true });
  const ext = path.extname(originalName).toLowerCase() || '.png';
  const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
  const useExt = allowed.includes(ext) ? ext : '.png';
  const filename = `${newsId}${useExt}`;
  const dest = path.join(NEWS_IMAGES_DIR, filename);
  // Nettoie d'éventuelles anciennes extensions
  for (const e of allowed) {
    const old = path.join(NEWS_IMAGES_DIR, `${newsId}${e}`);
    if (fs.existsSync(old) && path.resolve(old) !== path.resolve(dest)) {
      try { fs.unlinkSync(old); } catch { /* ignore */ }
    }
  }
  fs.renameSync(tempPath, dest);
  return filename;
}
