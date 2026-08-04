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
  toggleMod,
  deleteMod,
  getModsDir,
  getModPath,
  resolveInstanceIconFile,
  getInstanceIconPath,
  INSTANCE_ICONS_DIR,
} from '../db';
import { authMiddleware, optionalAuth } from '../auth';
import { withIconUrl } from '../publicUrls';
import type { CreateInstanceRequest, UpdateInstanceRequest } from '@lazycity/shared';

const router = Router();

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, _file, cb) => {
      cb(null, getModsDir(paramId(req.params.id)));
    },
    filename: (_req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, safe);
    },
  }),
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.originalname.endsWith('.jar') || file.originalname.endsWith('.jar.disabled')) {
      cb(null, true);
    } else {
      cb(new Error('Seuls les fichiers .jar sont acceptés'));
    }
  },
});

const iconUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      fs.mkdirSync(INSTANCE_ICONS_DIR, { recursive: true });
      cb(null, INSTANCE_ICONS_DIR);
    },
    filename: (req, _file, cb) => {
      cb(null, `${paramId(req.params.id)}.png`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Seuls les fichiers image sont acceptés'));
    }
  },
});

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

  const instance = getInstance(paramId(req.params.id));
  if (!instance) {
    fs.unlinkSync(req.file.path);
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  res.json({ success: true, data: withIconUrl(instance) });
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

router.post('/:id/mods', authMiddleware, upload.single('mod'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ success: false, error: 'Fichier mod requis' });
    return;
  }

  const fileBuffer = fs.readFileSync(req.file.path);
  const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');

  const mod = addMod(paramId(req.params.id), {
    filename: req.file.filename,
    displayName: req.body.displayName || req.file.originalname.replace('.jar', ''),
    size: req.file.size,
    sha256,
  });

  if (!mod) {
    fs.unlinkSync(req.file.path);
    res.status(404).json({ success: false, error: 'Instance introuvable' });
    return;
  }

  res.status(201).json({ success: true, data: mod });
});

router.patch('/:id/mods/:modId', authMiddleware, (req, res) => {
  const { enabled } = req.body as { enabled?: boolean };
  if (enabled === undefined) {
    res.status(400).json({ success: false, error: 'enabled requis' });
    return;
  }

  const mod = toggleMod(paramId(req.params.id), paramId(req.params.modId), enabled);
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

export default router;
