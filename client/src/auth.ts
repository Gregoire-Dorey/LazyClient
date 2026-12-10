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

async function isMinecraftTokenValid(accessToken: string): Promise<boolean> {
  try {
    const res = await fetch('https://api.minecraftservices.com/minecraft/profile', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export class AuthService {
  private session: MinecraftSession | null = null;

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
   * Vérifie le token auprès de Mojang et le renouvelle si besoin.
   * msmc fromMclcToken ne rafraîchit PAS un token déjà expiré — il faut Auth.refresh().
   */
  async ensureValidSession(): Promise<MinecraftSession> {
    if (!this.session?.accessToken) {
      throw new Error('Connectez-vous avec un compte Microsoft premium.');
    }

    if (await isMinecraftTokenValid(this.session.accessToken)) {
      return this.session;
    }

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

      if (!(await isMinecraftTokenValid(this.session.accessToken))) {
        await this.logout();
        throw new Error('Impossible de renouveler la session. Reconnectez-vous avec Microsoft.');
      }

      return this.session;
    } catch (err) {
      const message = (err as Error).message || '';
      if (message.includes('Reconnectez') || message.includes('renouveler')) throw err;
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
