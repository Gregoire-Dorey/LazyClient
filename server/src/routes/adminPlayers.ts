import { Router } from 'express';
import { authMiddleware } from '../auth';
import { listPlayersAdmin, setPlayerBanned } from '../social';

const router = Router();

router.use(authMiddleware);

router.get('/', (_req, res) => {
  res.json({ success: true, data: listPlayersAdmin() });
});

router.post('/:uuid/ban', (req, res) => {
  const uuid = Array.isArray(req.params.uuid) ? req.params.uuid[0] : req.params.uuid;
  const player = setPlayerBanned(uuid, true);
  if (!player) {
    res.status(404).json({ success: false, error: 'Joueur introuvable' });
    return;
  }
  res.json({ success: true, data: player });
});

router.post('/:uuid/unban', (req, res) => {
  const uuid = Array.isArray(req.params.uuid) ? req.params.uuid[0] : req.params.uuid;
  const player = setPlayerBanned(uuid, false);
  if (!player) {
    res.status(404).json({ success: false, error: 'Joueur introuvable' });
    return;
  }
  res.json({ success: true, data: player });
});

export default router;
