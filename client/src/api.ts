import type {
  ApiResponse,
  ChatMessage,
  FriendsSnapshot,
  Instance,
  PlayerAuthToken,
  PlayerProfile,
  ServerInvite,
} from '@lazycity/shared';

export class ApiClient {
  private playerToken: string | null = null;

  constructor(private baseUrl: string) {}

  setPlayerToken(token: string | null): void {
    this.playerToken = token;
  }

  private async request<T>(
    path: string,
    init?: RequestInit & { auth?: boolean }
  ): Promise<T> {
    const headers: Record<string, string> = {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers as Record<string, string> | undefined),
    };
    if (init?.auth !== false && this.playerToken) {
      headers.Authorization = `Bearer ${this.playerToken}`;
    }

    const res = await fetch(`${this.baseUrl}/api${path}`, { ...init, headers });
    const json = await res.json() as ApiResponse<T>;
    if (!json.success) throw new Error(json.error || 'Erreur API');
    return json.data as T;
  }

  getInstances(): Promise<Instance[]> {
    return this.request<Instance[]>('/instances', { auth: false });
  }

  getInstance(id: string): Promise<Instance> {
    return this.request<Instance>(`/instances/${id}`, { auth: false });
  }

  async downloadMod(instanceId: string, filename: string): Promise<ArrayBuffer> {
    return this.download(`/instances/${instanceId}/mods/${encodeURIComponent(filename)}/download`, filename);
  }

  async downloadResourcePack(instanceId: string, filename: string): Promise<ArrayBuffer> {
    return this.download(`/instances/${instanceId}/resourcepacks/${encodeURIComponent(filename)}/download`, filename);
  }

  async downloadShader(instanceId: string, filename: string): Promise<ArrayBuffer> {
    return this.download(`/instances/${instanceId}/shaders/${encodeURIComponent(filename)}/download`, filename);
  }

  private async download(path: string, filename: string): Promise<ArrayBuffer> {
    const res = await fetch(`${this.baseUrl}/api${path}`);
    if (!res.ok) throw new Error(`Impossible de télécharger ${filename}`);
    return res.arrayBuffer();
  }

  createPlayerSession(accessToken: string): Promise<PlayerAuthToken> {
    return this.request<PlayerAuthToken>('/players/session', {
      method: 'POST',
      body: JSON.stringify({ accessToken }),
      auth: false,
    });
  }

  heartbeat(presence: 'launcher' | 'in_game' = 'launcher'): Promise<PlayerProfile> {
    return this.request<PlayerProfile>('/players/heartbeat', {
      method: 'POST',
      body: JSON.stringify({ presence }),
    });
  }

  getFriends(): Promise<FriendsSnapshot> {
    return this.request<FriendsSnapshot>('/players/friends');
  }

  sendFriendRequest(username: string) {
    return this.request('/players/friends/request', {
      method: 'POST',
      body: JSON.stringify({ username }),
    });
  }

  acceptFriendRequest(id: string) {
    return this.request(`/players/friends/requests/${encodeURIComponent(id)}/accept`, {
      method: 'POST',
      body: '{}',
    });
  }

  declineFriendRequest(id: string) {
    return this.request(`/players/friends/requests/${encodeURIComponent(id)}/decline`, {
      method: 'POST',
      body: '{}',
    });
  }

  removeFriend(uuid: string) {
    return this.request(`/players/friends/${encodeURIComponent(uuid)}`, {
      method: 'DELETE',
    });
  }

  getMessages(friendUuid: string, after?: string): Promise<ChatMessage[]> {
    const q = after ? `?after=${encodeURIComponent(after)}` : '';
    return this.request<ChatMessage[]>(`/players/friends/${encodeURIComponent(friendUuid)}/messages${q}`);
  }

  sendMessage(friendUuid: string, body: string): Promise<ChatMessage> {
    return this.request<ChatMessage>(`/players/friends/${encodeURIComponent(friendUuid)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  }

  inviteFriend(friendUuid: string, host: string, port: number, instanceName: string): Promise<ServerInvite> {
    return this.request<ServerInvite>(`/players/friends/${encodeURIComponent(friendUuid)}/invite`, {
      method: 'POST',
      body: JSON.stringify({ host, port, instanceName }),
    });
  }

  acceptInvite(id: string): Promise<ServerInvite> {
    return this.request<ServerInvite>(`/players/friends/invites/${encodeURIComponent(id)}/accept`, {
      method: 'POST',
      body: '{}',
    });
  }

  declineInvite(id: string): Promise<ServerInvite> {
    return this.request<ServerInvite>(`/players/friends/invites/${encodeURIComponent(id)}/decline`, {
      method: 'POST',
      body: '{}',
    });
  }
}
