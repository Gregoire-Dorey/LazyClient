import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

export interface PlayerAuthPayload {
  typ: 'player';
  uuid: string;
  username: string;
}

declare global {
  namespace Express {
    interface Request {
      player?: PlayerAuthPayload;
    }
  }
}

export function createPlayerToken(player: { uuid: string; username: string }): {
  token: string;
  expiresAt: string;
} {
  const expiresHours = parseInt(process.env.PLAYER_JWT_EXPIRES_HOURS || '168', 10);
  const expiresAt = new Date(Date.now() + expiresHours * 3600_000).toISOString();
  const token = jwt.sign(
    { typ: 'player', uuid: player.uuid, username: player.username } satisfies PlayerAuthPayload,
    JWT_SECRET,
    { expiresIn: `${expiresHours}h` }
  );
  return { token, expiresAt };
}

export function requirePlayer(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'Token joueur manquant' });
    return;
  }

  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET) as PlayerAuthPayload;
    if (payload.typ !== 'player' || !payload.uuid) {
      res.status(401).json({ success: false, error: 'Token joueur invalide' });
      return;
    }
    req.player = {
      typ: 'player',
      uuid: payload.uuid.replace(/-/g, '').toLowerCase(),
      username: payload.username,
    };
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Token joueur invalide ou expiré' });
  }
}

export async function verifyMinecraftAccessToken(accessToken: string): Promise<{
  uuid: string;
  username: string;
} | null> {
  try {
    const res = await fetch('https://api.minecraftservices.com/minecraft/profile', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = await res.json() as { id?: string; name?: string };
    if (!data.id || !data.name) return null;
    return {
      uuid: data.id.replace(/-/g, '').toLowerCase(),
      username: data.name,
    };
  } catch {
    return null;
  }
}

export function skinUrlFor(uuid: string, username: string): string {
  const id = uuid.replace(/-/g, '');
  if (id.length >= 32) return `https://mc-heads.net/avatar/${id}/64`;
  return `https://mc-heads.net/avatar/${encodeURIComponent(username)}/64`;
}
