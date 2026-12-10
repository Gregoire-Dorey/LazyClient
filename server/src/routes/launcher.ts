import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { loadConfig as loadLauncherConfigFile } from '../launcherConfig';
import { withPublicBrandingUrls, PUBLIC_URL } from '../publicUrls';
import { authMiddleware } from '../auth';
import {
  deleteRelease,
  detectPlatform,
  getLatestForPlatform,
  getReleaseFilePath,
  getUpdatesDir,
  listReleases,
  publishRelease,
} from '../updates';
import type { LauncherPlatform } from '@lazycity/shared';

const router = Router();

const BRANDING_DIR = path.join(process.env.DATA_DIR || './data', 'branding');
const BRANDING_ICONS_DIR = path.join(BRANDING_DIR, 'icons');

const PLATFORMS = new Set<LauncherPlatform>(['win32', 'linux', 'darwin']);

function asPlatform(value: unknown): LauncherPlatform | null {
  if (typeof value !== 'string') return null;
  return PLATFORMS.has(value as LauncherPlatform) ? (value as LauncherPlatform) : null;
}

const updateUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const tmp = path.join(getUpdatesDir(), '_tmp');
      fs.mkdirSync(tmp, { recursive: true });
      cb(null, tmp);
    },
    filename: (_req, file, cb) => {
      cb(null, `${Date.now()}-${path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_')}`);
    },
  }),
  limits: { fileSize: 1024 * 1024 * 1024 }, // 1 Go
  fileFilter: (_req, file, cb) => {
    const name = file.originalname.toLowerCase();
    const ok =
      name.endsWith('.exe') ||
      name.endsWith('.msi') ||
      name.endsWith('.appimage') ||
      name.endsWith('.dmg') ||
      name.endsWith('.pkg') ||
      name.endsWith('.deb') ||
      name.endsWith('.rpm') ||
      name.endsWith('.zip') ||
      name.endsWith('.tar.gz');
    if (ok) cb(null, true);
    else cb(new Error('Format non supporté (.exe, .msi, .AppImage, .dmg, .zip…)'));
  },
});

router.get('/config', (_req, res) => {
  const config = withPublicBrandingUrls(loadLauncherConfigFile());
  res.json({ success: true, data: config });
});

router.get('/assets/:file', (req, res) => {
  const filename = Array.isArray(req.params.file) ? req.params.file[0] : req.params.file;
  const safe = path.basename(filename);
  const filePath = path.join(BRANDING_DIR, safe);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ success: false, error: 'Asset introuvable' });
    return;
  }
  res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  res.sendFile(path.resolve(filePath));
});

router.get('/icons/:name', (req, res) => {
  const name = Array.isArray(req.params.name) ? req.params.name[0] : req.params.name;
  const safe = path.basename(name).replace(/[^a-zA-Z0-9_-]/g, '');
  const filePath = path.join(BRANDING_ICONS_DIR, `${safe}.png`);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ success: false, error: 'Icône introuvable' });
    return;
  }
  res.sendFile(path.resolve(filePath));
});

/** Check publique : dernière version pour une plateforme */
router.get('/update', (req, res) => {
  const platform = asPlatform(req.query.platform) || 'win32';
  const latest = getLatestForPlatform(platform);
  if (!latest) {
    res.json({ success: true, data: null });
    return;
  }
  res.json({
    success: true,
    data: {
      ...latest,
      downloadUrl: `${PUBLIC_URL.replace(/\/$/, '')}${latest.downloadUrl}`,
    },
  });
});

/** Liste admin des releases */
router.get('/updates', authMiddleware, (_req, res) => {
  res.json({ success: true, data: listReleases() });
});

/** Publier / remplacer un installateur */
router.post('/updates', authMiddleware, (req, res) => {
  updateUpload.single('installer')(req, res, (err) => {
    if (err) {
      res.status(400).json({ success: false, error: err.message || 'Upload échoué' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ success: false, error: 'Fichier installateur requis' });
      return;
    }

    const version = String(req.body.version || '').trim();
    const notes = String(req.body.notes || '');
    let platform = asPlatform(req.body.platform);
    if (!platform) platform = detectPlatform(req.file.originalname);
    if (!platform) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
      res.status(400).json({
        success: false,
        error: 'Plateforme non détectée — choisissez Windows, Linux ou macOS',
      });
      return;
    }

    try {
      const release = publishRelease({
        version,
        notes,
        platform,
        tempPath: req.file.path,
        originalFilename: req.file.originalname,
      });
      res.json({ success: true, data: release });
    } catch (e) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
      res.status(400).json({ success: false, error: (e as Error).message });
    }
  });
});

/** Téléchargement public */
router.get('/updates/:version/download', (req, res) => {
  const version = Array.isArray(req.params.version) ? req.params.version[0] : req.params.version;
  const platform = asPlatform(req.query.platform) || 'win32';
  const found = getReleaseFilePath(version, platform);
  if (!found) {
    res.status(404).json({ success: false, error: 'Release introuvable' });
    return;
  }

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${found.file.filename}"`);
  res.setHeader('Content-Length', String(found.file.size));
  res.setHeader('X-Checksum-SHA256', found.file.sha256);
  res.sendFile(path.resolve(found.absPath));
});

/** Supprimer une release */
router.delete('/updates/:version', authMiddleware, (req, res) => {
  const version = Array.isArray(req.params.version) ? req.params.version[0] : req.params.version;
  if (!deleteRelease(version)) {
    res.status(404).json({ success: false, error: 'Release introuvable' });
    return;
  }
  res.json({ success: true });
});

export default router;
