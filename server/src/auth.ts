import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

export interface AuthPayload {
  id: string;
  username: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'Token manquant' });
    return;
  }

  try {
    const token = header.slice(7);
    const payload = jwt.verify(token, JWT_SECRET) as AuthPayload & { username: string; typ?: string };
    if (payload.typ === 'player') {
      res.status(401).json({ success: false, error: 'Token admin requis' });
      return;
    }
    // Compat tokens anciens (username seul)
    if (!payload.id && payload.username) {
      req.user = { id: '', username: payload.username };
    } else {
      req.user = { id: payload.id, username: payload.username };
    }
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Token invalide ou expiré' });
  }
}

export function createToken(user: { id: string; username: string }): { token: string; expiresAt: string } {
  const expiresHours = parseInt(process.env.JWT_EXPIRES_HOURS || '168', 10);
  const expiresAt = new Date(Date.now() + expiresHours * 3600_000).toISOString();
  const token = jwt.sign(
    { typ: 'admin', id: user.id, username: user.username },
    JWT_SECRET,
    { expiresIn: `${expiresHours}h` }
  );
  return { token, expiresAt };
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(header.slice(7), JWT_SECRET) as AuthPayload;
      req.user = { id: payload.id || '', username: payload.username };
    } catch { /* ignore */ }
  }
  next();
}
