import { Router } from 'express';
import { fetchMinecraftVersions, fetchModLoaderVersions } from '../versions';
import type { ModLoader } from '@lazycity/shared';

const router = Router();

router.get('/minecraft', async (_req, res) => {
  try {
    const versions = await fetchMinecraftVersions();
    res.json({ success: true, data: versions });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

router.get('/loader/:loader/:minecraft', async (req, res) => {
  try {
    const loader = (Array.isArray(req.params.loader) ? req.params.loader[0] : req.params.loader) as ModLoader;
    const minecraft = Array.isArray(req.params.minecraft) ? req.params.minecraft[0] : req.params.minecraft;
    const versions = await fetchModLoaderVersions(minecraft, loader);
    res.json({ success: true, data: versions });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

export default router;
