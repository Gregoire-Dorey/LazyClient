import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { authMiddleware } from '../auth';
import { addMod, getInstance, getModsDir } from '../db';
import {
  curseforgeEnabled,
  downloadModFile,
  listModVersions,
  searchMods,
} from '../modProviders';
import type { ModLoader } from '@lazycity/shared';

const router = Router();

router.use(authMiddleware);

router.get('/providers', (_req, res) => {
  res.json({
    success: true,
    data: {
      modrinth: true,
      curseforge: curseforgeEnabled(),
    },
  });
});

router.get('/search', async (req, res) => {
  try {
    const query = String(req.query.q || '');
    const minecraftVersion = String(req.query.minecraft || '');
    const loader = String(req.query.loader || 'fabric') as ModLoader;
    const source = (String(req.query.source || 'all') as 'modrinth' | 'curseforge' | 'all');
    const hits = await searchMods({ query, minecraftVersion, loader, source });
    res.json({ success: true, data: hits });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

router.get('/versions', async (req, res) => {
  try {
    const source = String(req.query.source || 'modrinth') as 'modrinth' | 'curseforge';
    const projectId = String(req.query.projectId || '');
    const minecraftVersion = String(req.query.minecraft || '');
    const loader = String(req.query.loader || 'fabric') as ModLoader;
    if (!projectId) {
      res.status(400).json({ success: false, error: 'projectId requis' });
      return;
    }
    const versions = await listModVersions({ source, projectId, minecraftVersion, loader });
    res.json({ success: true, data: versions });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

router.post('/install', async (req, res) => {
  try {
    const instanceId = String(req.body?.instanceId || '');
    const downloadUrl = String(req.body?.downloadUrl || '');
    const filename = String(req.body?.filename || 'mod.jar').replace(/[^a-zA-Z0-9._-]/g, '_');
    const displayName = String(req.body?.displayName || filename);
    const required = req.body?.required !== false;

    const instance = getInstance(instanceId);
    if (!instance) {
      res.status(404).json({ success: false, error: 'Instance introuvable' });
      return;
    }
    if (!downloadUrl) {
      res.status(400).json({ success: false, error: 'downloadUrl requis' });
      return;
    }

    const buffer = await downloadModFile(downloadUrl);
    const dir = getModsDir(instanceId);
    fs.mkdirSync(dir, { recursive: true });
    const safeName = filename.toLowerCase().endsWith('.jar') ? filename : `${filename}.jar`;
    const dest = path.join(dir, safeName);
    fs.writeFileSync(dest, buffer);

    const mod = addMod(instanceId, {
      filename: safeName,
      displayName,
      size: buffer.length,
      required,
    });

    res.json({ success: true, data: mod });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

export default router;
