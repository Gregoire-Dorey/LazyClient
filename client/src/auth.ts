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

    const mclc = mc.mclc(true);

    this.session = {
      username: mclc.name || mc.profile.name,
      uuid: mclc.uuid,
      accessToken: mclc.access_token,
      refreshToken: mclc.meta?.refresh,
      skinUrl: skinUrl(mclc.uuid || mc.profile.id, mclc.name || mc.profile.name),
      expiresAt: new Date(Date.now() + 23 * 3600_000).toISOString(),
    };

    this.save();
    return this.session;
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
