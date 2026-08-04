import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { loadConfig as loadLauncherConfigFile } from '../launcherConfig';
import { withPublicBrandingUrls } from '../publicUrls';

const router = Router();

const BRANDING_DIR = path.join(process.env.DATA_DIR || './data', 'branding');
const BRANDING_ICONS_DIR = path.join(BRANDING_DIR, 'icons');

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

export default router;

