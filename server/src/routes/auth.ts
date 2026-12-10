import { Router } from 'express';
import { createToken, authMiddleware } from '../auth';
import { authenticateUser, getUserById } from '../db';

const router = Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };

  if (!username || !password) {
    res.status(400).json({ success: false, error: 'Identifiants requis' });
    return;
  }

  const user = authenticateUser(username, password);
  if (!user) {
    res.status(401).json({ success: false, error: 'Identifiants incorrects' });
    return;
  }

  const auth = createToken(user);
  res.json({
    success: true,
    data: {
      ...auth,
      user,
    },
  });
});

router.get('/me', authMiddleware, (req, res) => {
  if (req.user!.id) {
    const user = getUserById(req.user!.id);
    if (user) {
      res.json({ success: true, data: user });
      return;
    }
  }

  // Token legacy sans id
  res.json({
    success: true,
    data: {
      id: req.user!.id || '',
      username: req.user!.username,
      createdAt: '',
    },
  });
});

export default router;
