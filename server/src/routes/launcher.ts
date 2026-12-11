import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import { getBrandingDir, loadConfig as loadLauncherConfigFile, saveConfig } from '../launcherConfig';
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

const BRANDING_DIR = getBrandingDir();
const BRANDING_ICONS_DIR = path.join(BRANDING_DIR, 'icons');

const brandingUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(BRANDING_DIR, { recursive: true });
      cb(null, BRANDING_DIR);
    },
    filename: (req, file, cb) => {
      const kind = String(req.params.kind || '');
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      const name = kind === 'background' ? `background${ext === '.jpg' ? '.jpg' : '.png'}` : `logo${ext === '.jpg' ? '.jpg' : '.png'}`;
      // Toujours png/jpg attendus par l'init — normalise en .png si besoin
      cb(null, kind === 'background' ? 'background.png' : 'logo.png');
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(png|jpeg|jpg|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Image PNG/JPG/WebP/GIF requise'));
  },
});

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

/** Admin : mettre à jour nom / tagline / couleurs / liens */
router.put('/config', authMiddleware, (req, res) => {
  try {
    const body = req.body || {};
    const saved = saveConfig({
      name: body.name !== undefined ? String(body.name) : undefined,
      tagline: body.tagline !== undefined ? String(body.tagline) : undefined,
      premiumOnly: body.premiumOnly,
      branding: body.branding
        ? {
            accentColor: body.branding.accentColor,
            accentHover: body.branding.accentHover,
            surfaceColor: body.branding.surfaceColor,
            textColor: body.branding.textColor,
            logo: body.branding.logo,
            background: body.branding.background,
          }
        : undefined,
      links: body.links
        ? {
            discord: body.links.discord !== undefined ? String(body.links.discord) : undefined,
            website: body.links.website !== undefined ? String(body.links.website) : undefined,
          }
        : undefined,
      banner: body.banner
        ? {
            text: String(body.banner.text ?? '').slice(0, 280),
            enabled: Boolean(body.banner.enabled) && String(body.banner.text ?? '').trim().length > 0,
          }
        : undefined,
    });
    res.json({ success: true, data: withPublicBrandingUrls(saved) });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.post('/branding/:kind', authMiddleware, (req, res) => {
  const kind = Array.isArray(req.params.kind) ? req.params.kind[0] : req.params.kind;
  if (kind !== 'logo' && kind !== 'background') {
    res.status(400).json({ success: false, error: 'kind doit être logo ou background' });
    return;
  }
  brandingUpload.single('file')(req, res, (err) => {
    if (err) {
      res.status(400).json({ success: false, error: err.message || 'Upload échoué' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ success: false, error: 'Fichier requis' });
      return;
    }
    const saved = saveConfig({
      branding: {
        logo: '/api/launcher/assets/logo.png',
        background: '/api/launcher/assets/background.png',
        accentColor: loadLauncherConfigFile().branding.accentColor,
      },
    });
    res.json({ success: true, data: withPublicBrandingUrls(saved) });
  });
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
