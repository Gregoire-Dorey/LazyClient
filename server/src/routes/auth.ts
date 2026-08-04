import { Router } from 'express';
import { createToken, authMiddleware } from '../auth';
import { verifyUser } from '../db';

const router = Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };

  if (!username || !password) {
    res.status(400).json({ success: false, error: 'Identifiants requis' });
    return;
  }

  if (!verifyUser(username, password)) {
    res.status(401).json({ success: false, error: 'Identifiants incorrects' });
    return;
  }

  const auth = createToken(username);
  res.json({ success: true, data: auth });
});

router.get('/me', authMiddleware, (req, res) => {
  res.json({ success: true, data: { username: req.user!.username } });
});

export default router;
