import { Router } from 'express';
import { authMiddleware } from '../auth';
import { getDashboardStats } from '../stats';

const router = Router();

router.get('/', authMiddleware, (_req, res) => {
  try {
    res.json({ success: true, data: getDashboardStats() });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

export default router;
