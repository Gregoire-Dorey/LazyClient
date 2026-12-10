import { Router } from 'express';
import { authMiddleware } from '../auth';
import {
  listUsers,
  createUser,
  deleteUser,
  updateUserPassword,
  getUserById,
} from '../db';

const router = Router();

function paramId(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

router.use(authMiddleware);

router.get('/', (_req, res) => {
  res.json({ success: true, data: listUsers() });
});

router.post('/', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };

  if (!username || !password) {
    res.status(400).json({ success: false, error: 'username et password requis' });
    return;
  }

  try {
    const user = createUser(username, password);
    res.status(201).json({ success: true, data: user });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.patch('/:id/password', (req, res) => {
  const id = paramId(req.params.id);
  const { password } = req.body as { password?: string };

  if (!password) {
    res.status(400).json({ success: false, error: 'password requis' });
    return;
  }

  if (!getUserById(id)) {
    res.status(404).json({ success: false, error: 'Utilisateur introuvable' });
    return;
  }

  try {
    updateUserPassword(id, password);
    res.json({ success: true, data: getUserById(id) });
  } catch (err) {
    res.status(400).json({ success: false, error: (err as Error).message });
  }
});

router.delete('/:id', (req, res) => {
  const id = paramId(req.params.id);

  if (req.user?.id && req.user.id === id) {
    res.status(400).json({ success: false, error: 'Vous ne pouvez pas supprimer votre propre compte' });
    return;
  }

  try {
    deleteUser(id);
    res.json({ success: true });
  } catch (err) {
    const message = (err as Error).message;
    const status = message.includes('introuvable') ? 404 : 400;
    res.status(status).json({ success: false, error: message });
  }
});

export default router;
