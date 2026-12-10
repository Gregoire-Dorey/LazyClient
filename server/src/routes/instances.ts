import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import {
  getAllInstances,
  getInstance,
  createInstance,
  updateInstance,
  deleteInstance,
  addMod,
  updateMod,
  setModRequired,
  deleteMod,
  getModsDir,
  getModPath,
  addResourcePack,
  toggleResourcePack,
  deleteResourcePack,
  getResourcePacksDir,
  getResourcePackPath,
  addShader,
  toggleShader,
  deleteShader,
  getShadersDir,
  getShaderPath,
  resolveInstanceIconFile,
  clearInstanceIconFiles,
  findInstanceBackgroundFile,
  clearInstanceBackgroundFiles,
  touchInstance,
  INSTANCE_ICONS_DIR,
  INSTANCE_BACKGROUNDS_DIR,
} from '../db';
import { authMiddleware, optionalAuth } from '../auth';
import { withIconUrl } from '../publicUrls';
import type { CreateInstanceRequest, UpdateInstanceRequest } from '@lazycity/shared';

const router = Router();

const ICON_MIME_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

function safeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function contentUpload(getDir: (instanceId: string) => string, accept: (filename: string) => boolean, errorMsg: string) {
  return multer({
    storage: multer.diskStorage({
      destination: (req, _file, cb) => {
        cb(null, getDir(paramId(req.params.id)));
      },
      filename: (_req, file, cb) => {
        cb(null, safeFilename(file.originalname));
      },
    }),
    limits: { fileSize: 500 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (accept(file.originalname.toLowerCase())) cb(null, true);
      else cb(new Error(errorMsg));
    },
  });
}

const uploadMod = contentUpload(
  getModsDir,
  name => name.endsWith('.jar') || name.endsWith('.jar.disabled'),
  'Seuls les fichiers .jar sont acceptés'
);

const uploadPack = contentUpload(
  getResourcePacksDir,
  name => name.endsWith('.zip'),
  'Seuls les fichiers .zip sont acceptés'
);

const uploadShader = contentUpload(
  getShadersDir,
  name => name.endsWith('.zip'),
  'Seuls les fichiers .zip sont acceptés'
);

function imageUpload(destDir: string, maxBytes = 12 * 1024 * 1024) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdirSync(destDir, { recursive: true });
        cb(null, destDir);
      },
      filename: (req, file, cb) => {
        const ext = ICON_MIME_EXT[file.mimetype] || path.extname(file.originalname).toLowerCase() || '.png';
        cb(null, `${paramId(req.params.id)}${ext}`);
      },
    }),
    limits: { fileSize: maxBytes },
    fileFilter: (_req, file, cb) => {
      if (ICON_MIME_EXT[file.mimetype] || file.mimetype.startsWith('image/')) {
        cb(null, true);
      } else {
        cb(new Error('Seuls les fichiers image sont acceptés (png, jpg, webp, gif)'));
      }
    },
  });
}

const iconUpload = imageUpload(INSTANCE_ICONS_DIR, 5 * 1024 * 1024);
const backgroundUpload = imageUpload(INSTANCE_BACKGROUNDS_DIR, 12 * 1024 * 1024);

function hashFile(filePath: string): string {
  const fileBuffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(fileBuffer).digest('hex');
}

router.get('/', optionalAuth, (_req, res) => {
  res.json({ success: true, data: getAllInstances().map(withIconUrl) });
});

router.get('/:id/icon', optionalAuth, (req, res) => {
  const id = paramId(req.params.id);
  const instance = getInstance(id);
  if (!instance) {
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  const filePath = resolveInstanceIconFile(id, instance.icon);
  if (!filePath) {
    res.status(404).json({ success: false, error: 'Icône introuvable' });
    return;
  }

  res.setHeader('Cache-Control', 'public, max-age=300');
  res.sendFile(path.resolve(filePath));
});

router.post('/:id/icon', authMiddleware, iconUpload.single('icon'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ success: false, error: 'Fichier image requis' });
    return;
  }

  const id = paramId(req.params.id);
  const existing = getInstance(id);
  if (!existing) {
    fs.unlinkSync(req.file.path);
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  clearInstanceIconFiles(id, req.file.path);
  const instance = touchInstance(id);
  res.json({ success: true, data: withIconUrl(instance!) });
});

router.delete('/:id/icon', authMiddleware, (req, res) => {
  const id = paramId(req.params.id);
  const existing = getInstance(id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  clearInstanceIconFiles(id);
  const instance = touchInstance(id);
  res.json({ success: true, data: withIconUrl(instance!) });
});

router.get('/:id/background', optionalAuth, (req, res) => {
  const id = paramId(req.params.id);
  const instance = getInstance(id);
  if (!instance) {
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  const filePath = findInstanceBackgroundFile(id);
  if (!filePath) {
    res.status(404).json({ success: false, error: 'Fond introuvable' });
    return;
  }

  res.setHeader('Cache-Control', 'public, max-age=300');
  res.sendFile(path.resolve(filePath));
});

router.post('/:id/background', authMiddleware, backgroundUpload.single('background'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ success: false, error: 'Fichier image requis' });
    return;
  }

  const id = paramId(req.params.id);
  const existing = getInstance(id);
  if (!existing) {
    fs.unlinkSync(req.file.path);
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  clearInstanceBackgroundFiles(id, req.file.path);
  const instance = touchInstance(id);
  res.json({ success: true, data: withIconUrl(instance!) });
});

router.delete('/:id/background', authMiddleware, (req, res) => {
  const id = paramId(req.params.id);
  const existing = getInstance(id);
  if (!existing) {
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  clearInstanceBackgroundFiles(id);
  const instance = touchInstance(id);
  res.json({ success: true, data: withIconUrl(instance!) });
});

router.get('/:id', optionalAuth, (req, res) => {
  const instance = getInstance(paramId(req.params.id));
  if (!instance) {
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }
  res.json({ success: true, data: withIconUrl(instance) });
});

router.post('/', authMiddleware, (req, res) => {
  const body = req.body as CreateInstanceRequest;

  if (!body.name || !body.minecraftVersion || !body.modLoader) {
    res.status(400).json({ success: false, error: 'name, minecraftVersion et modLoader sont requis' });
    return;
  }

  const instance = createInstance(body);
  res.status(201).json({ success: true, data: withIconUrl(instance) });
});

router.put('/:id', authMiddleware, (req, res) => {
  const body = req.body as UpdateInstanceRequest;
  const instance = updateInstance(paramId(req.params.id), body);

  if (!instance) {
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  res.json({ success: true, data: withIconUrl(instance) });
});

router.delete('/:id', authMiddleware, (req, res) => {
  const deleted = deleteInstance(paramId(req.params.id));
  if (!deleted) {
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }
  res.json({ success: true });
});

router.post('/:id/mods', authMiddleware, uploadMod.single('mod'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ success: false, error: 'Fichier mod requis' });
    return;
  }

  const requiredRaw = req.body.required;
  const required = requiredRaw === undefined
    ? true
    : requiredRaw === true || requiredRaw === 'true' || requiredRaw === '1';

  const mod = addMod(paramId(req.params.id), {
    filename: req.file.filename,
    displayName: req.body.displayName || req.file.originalname.replace(/\.jar(\.disabled)?$/i, ''),
    size: req.file.size,
    sha256: hashFile(req.file.path),
    required,
  });

  if (!mod) {
    fs.unlinkSync(req.file.path);
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  res.status(201).json({ success: true, data: mod });
});

router.patch('/:id/mods/:modId', authMiddleware, (req, res) => {
  const { enabled, required } = req.body as { enabled?: boolean; required?: boolean };
  if (enabled === undefined && required === undefined) {
    res.status(400).json({ success: false, error: 'enabled ou required requis' });
    return;
  }

  const id = paramId(req.params.id);
  const modId = paramId(req.params.modId);

  let mod = null;
  if (required !== undefined) {
    mod = setModRequired(id, modId, required);
  }
  if (enabled !== undefined) {
    mod = updateMod(id, modId, { enabled });
  }

  if (!mod) {
    res.status(404).json({ success: false, error: 'Mod introuvable' });
    return;
  }

  res.json({ success: true, data: mod });
});

router.delete('/:id/mods/:modId', authMiddleware, (req, res) => {
  const deleted = deleteMod(paramId(req.params.id), paramId(req.params.modId));
  if (!deleted) {
    res.status(404).json({ success: false, error: 'Mod introuvable' });
    return;
  }
  res.json({ success: true });
});

router.get('/:id/mods/:filename/download', optionalAuth, (req, res) => {
  const filePath = getModPath(paramId(req.params.id), paramId(req.params.filename));
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ success: false, error: 'Fichier introuvable' });
    return;
  }
  res.download(filePath);
});

router.post('/:id/resourcepacks', authMiddleware, uploadPack.single('pack'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ success: false, error: 'Fichier resource pack requis' });
    return;
  }

  const pack = addResourcePack(paramId(req.params.id), {
    filename: req.file.filename,
    displayName: req.body.displayName || req.file.originalname.replace(/\.zip$/i, ''),
    size: req.file.size,
    sha256: hashFile(req.file.path),
  });

  if (!pack) {
    fs.unlinkSync(req.file.path);
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  res.status(201).json({ success: true, data: pack });
});

router.patch('/:id/resourcepacks/:packId', authMiddleware, (req, res) => {
  const { enabled } = req.body as { enabled?: boolean };
  if (enabled === undefined) {
    res.status(400).json({ success: false, error: 'enabled requis' });
    return;
  }

  const pack = toggleResourcePack(paramId(req.params.id), paramId(req.params.packId), enabled);
  if (!pack) {
    res.status(404).json({ success: false, error: 'Resource pack introuvable' });
    return;
  }

  res.json({ success: true, data: pack });
});

router.delete('/:id/resourcepacks/:packId', authMiddleware, (req, res) => {
  const deleted = deleteResourcePack(paramId(req.params.id), paramId(req.params.packId));
  if (!deleted) {
    res.status(404).json({ success: false, error: 'Resource pack introuvable' });
    return;
  }
  res.json({ success: true });
});

router.get('/:id/resourcepacks/:filename/download', optionalAuth, (req, res) => {
  const filePath = getResourcePackPath(paramId(req.params.id), paramId(req.params.filename));
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ success: false, error: 'Fichier introuvable' });
    return;
  }
  res.download(filePath);
});

router.post('/:id/shaders', authMiddleware, uploadShader.single('shader'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ success: false, error: 'Fichier shader requis' });
    return;
  }

  const shader = addShader(paramId(req.params.id), {
    filename: req.file.filename,
    displayName: req.body.displayName || req.file.originalname.replace(/\.zip$/i, ''),
    size: req.file.size,
    sha256: hashFile(req.file.path),
  });

  if (!shader) {
    fs.unlinkSync(req.file.path);
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  res.status(201).json({ success: true, data: shader });
});

router.patch('/:id/shaders/:shaderId', authMiddleware, (req, res) => {
  const { enabled } = req.body as { enabled?: boolean };
  if (enabled === undefined) {
    res.status(400).json({ success: false, error: 'enabled requis' });
    return;
  }

  const shader = toggleShader(paramId(req.params.id), paramId(req.params.shaderId), enabled);
  if (!shader) {
    res.status(404).json({ success: false, error: 'Shader introuvable' });
    return;
  }

  res.json({ success: true, data: shader });
});

router.delete('/:id/shaders/:shaderId', authMiddleware, (req, res) => {
  const deleted = deleteShader(paramId(req.params.id), paramId(req.params.shaderId));
  if (!deleted) {
    res.status(404).json({ success: false, error: 'Shader introuvable' });
    return;
  }
  res.json({ success: true });
});

router.get('/:id/shaders/:filename/download', optionalAuth, (req, res) => {
  const filePath = getShaderPath(paramId(req.params.id), paramId(req.params.filename));
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ success: false, error: 'Fichier introuvable' });
    return;
  }
  res.download(filePath);
});

export default router;
