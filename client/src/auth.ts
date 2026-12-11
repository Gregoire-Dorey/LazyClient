import fs from 'fs';
import path from 'path';
import { Auth } from 'msmc';
import type { MinecraftSession } from '@lazycity/shared';

function skinUrl(uuid: string, username: string): string {
  const id = uuid.replace(/-/g, '');
  if (id.length >= 32) {
    return `https://mc-heads.net/avatar/${id}/128`;
  }
  return `https://mc-heads.net/avatar/${encodeURIComponent(username)}/128`;
}

function toSession(
  mclc: {
    name?: string;
    uuid: string;
    access_token: string;
    meta?: { refresh?: string; exp?: number };
  },
  fallbackName: string,
  previousRefresh?: string
): MinecraftSession {
  const username = mclc.name || fallbackName;
  const expMs = typeof mclc.meta?.exp === 'number' ? mclc.meta.exp : Date.now() + 23 * 3600_000;
  return {
    username,
    uuid: mclc.uuid.replace(/-/g, '').toLowerCase(),
    accessToken: mclc.access_token,
    refreshToken: mclc.meta?.refresh || previousRefresh,
    skinUrl: skinUrl(mclc.uuid, username),
    expiresAt: new Date(expMs).toISOString(),
  };
}

type TokenCheck = 'valid' | 'invalid' | 'unknown';

/** 401 = token rejeté. 429 / réseau = on ne sait pas, on garde la session. */
async function checkMinecraftToken(accessToken: string): Promise<TokenCheck> {
  try {
    const res = await fetch('https://api.minecraftservices.com/minecraft/profile', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.ok) return 'valid';
    if (res.status === 401 || res.status === 403) return 'invalid';
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

function isLocallyFresh(session: MinecraftSession): boolean {
  if (!session.expiresAt) return false;
  const exp = new Date(session.expiresAt).getTime();
  if (!Number.isFinite(exp)) return false;
  return exp - Date.now() > 5 * 60_000;
}

function isFatalRefreshError(err: unknown): boolean {
  const status = (err as { response?: { status?: number } }).response?.status;
  if (status === 400 || status === 401) return true;
  const message = err instanceof Error ? err.message : String((err as { ts?: string }).ts || '');
  return /invalid_grant|AADSTS70008|AADSTS700082|AADSTS50173|expired/i.test(message);
}

export class AuthService {
  private session: MinecraftSession | null = null;
  private pending: Promise<MinecraftSession> | null = null;

  constructor(private sessionPath: string) {
    this.load();
  }

  getSession(): MinecraftSession | null {
    return this.session;
  }

  isLoggedIn(): boolean {
    return !!this.session?.accessToken;
  }

  async loginMicrosoft(): Promise<MinecraftSession> {
    const authManager = new Auth('select_account');
    const xbox = await authManager.launch('electron', {
      width: 520,
      height: 720,
      title: 'Connexion Microsoft',
      resizable: false,
    });

    const mc = await xbox.getMinecraft();
    if (!mc?.profile?.name || !mc?.profile?.id) {
      throw new Error('Ce compte Microsoft ne possède pas Minecraft Java (version premium requise).');
    }

    this.session = toSession(mc.mclc(true), mc.profile.name);
    this.save();
    return this.session;
  }

  /**
   * Garde la session Microsoft tant qu'elle n'est pas vraiment expirée.
   * Une seule vérification à la fois : le refresh token Microsoft est à usage unique,
   * deux appels en parallèle (chat + amis) l'invalident et déconnectent le compte.
   */
  ensureValidSession(): Promise<MinecraftSession> {
    if (this.pending) return this.pending;
    this.pending = this.ensureValidSessionInner().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  private async ensureValidSessionInner(): Promise<MinecraftSession> {
    if (!this.session?.accessToken) {
      throw new Error('Connectez-vous avec un compte Microsoft premium.');
    }

    if (isLocallyFresh(this.session)) return this.session;

    const state = await checkMinecraftToken(this.session.accessToken);
    if (state === 'valid') {
      this.session.expiresAt = new Date(Date.now() + 50 * 60_000).toISOString();
      this.save();
      return this.session;
    }
    if (state === 'unknown') return this.session;

    if (!this.session.refreshToken) {
      await this.logout();
      throw new Error('Session expirée. Reconnectez-vous avec Microsoft.');
    }

    try {
      const authManager = new Auth('select_account');
      const xbox = await authManager.refresh(this.session.refreshToken);
      const mc = await xbox.getMinecraft();
      if (!mc?.profile?.name || !mc?.profile?.id) {
        await this.logout();
        throw new Error('Session expirée. Reconnectez-vous avec Microsoft.');
      }

      this.session = toSession(mc.mclc(true), mc.profile.name, this.session.refreshToken);
      this.save();
      return this.session;
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('Reconnectez')) throw err;
      if (!isFatalRefreshError(err)) return this.session;
      await this.logout();
      throw new Error('Session expirée. Reconnectez-vous avec Microsoft.');
    }
  }

  async logout(): Promise<void> {
    this.session = null;
    if (fs.existsSync(this.sessionPath)) {
      fs.unlinkSync(this.sessionPath);
    }
  }

  private load(): void {
    try {
      if (fs.existsSync(this.sessionPath)) {
        this.session = JSON.parse(fs.readFileSync(this.sessionPath, 'utf-8'));
        if (this.session?.username) {
          this.session.skinUrl = skinUrl(this.session.uuid, this.session.username);
        }
      }
    } catch {
      this.session = null;
    }
  }

  private save(): void {
    fs.mkdirSync(path.dirname(this.sessionPath), { recursive: true });
    fs.writeFileSync(this.sessionPath, JSON.stringify(this.session, null, 2));
  }
}
