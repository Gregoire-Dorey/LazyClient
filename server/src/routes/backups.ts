import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { authMiddleware } from '../auth';
import {
  createBackup,
  deleteBackup,
  getBackupPath,
  getBackupsDir,
  listBackups,
  restoreBackup,
  saveUploadedBackup,
} from '../backups';

const router = Router();

router.use(authMiddleware);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dir = getBackupsDir();
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (_req, file, cb) => {
      cb(null, `_upload-${Date.now()}-${path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_')}`);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024 * 1024 },
});

router.get('/', (_req, res) => {
  res.json({ success: true, data: listBackups() });
});

router.post('/', (_req, res) => {
  try {
    const backup = createBackup();
    res.json({ success: true, data: backup });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

router.get('/:id/download', (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const abs = getBackupPath(id);
  if (!abs) {
    res.status(404).json({ success: false, error: 'Sauvegarde introuvable' });
    return;
  }
  res.download(abs, path.basename(abs));
});

router.post('/:id/restore', (req, res) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    restoreBackup(id);
    res.json({ success: true, data: { restored: true } });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.post('/upload', upload.single('backup'), (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'Fichier requis' });
      return;
    }
    const backup = saveUploadedBackup(req.file.path, req.file.originalname);
    res.json({ success: true, data: backup });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.delete('/:id', (req, res) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!deleteBackup(id)) {
    res.status(404).json({ success: false, error: 'Sauvegarde introuvable' });
    return;
  }
  res.json({ success: true });
});

export default router;
