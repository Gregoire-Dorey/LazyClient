import type { ApiResponse, AuthToken, Instance, MinecraftVersionInfo, ModLoader, ModLoaderVersion } from '@lazycity/shared';

const TOKEN_KEY = 'lazycity_token';

function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`/api${path}`, { ...options, headers });
  const json = await res.json() as ApiResponse<T>;

  if (!json.success) {
    throw new Error(json.error || 'Erreur inconnue');
  }

  return json.data as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<AuthToken>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getMe: () => request<{ username: string }>('/auth/me'),

  getInstances: () => request<Instance[]>('/instances'),

  getInstance: (id: string) => request<Instance>(`/instances/${id}`),

  createInstance: (data: Record<string, unknown>) =>
    request<Instance>('/instances', { method: 'POST', body: JSON.stringify(data) }),

  updateInstance: (id: string, data: Record<string, unknown>) =>
    request<Instance>(`/instances/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  deleteInstance: (id: string) =>
    request<void>(`/instances/${id}`, { method: 'DELETE' }),

  uploadMod: (instanceId: string, file: File, displayName?: string) => {
    const form = new FormData();
    form.append('mod', file);
    if (displayName) form.append('displayName', displayName);
    return request<Instance['mods'][0]>(`/instances/${instanceId}/mods`, {
      method: 'POST',
      body: form,
    });
  },

  toggleMod: (instanceId: string, modId: string, enabled: boolean) =>
    request<Instance['mods'][0]>(`/instances/${instanceId}/mods/${modId}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),

  deleteMod: (instanceId: string, modId: string) =>
    request<void>(`/instances/${instanceId}/mods/${modId}`, { method: 'DELETE' }),

  uploadInstanceIcon: (instanceId: string, file: File) => {
    const form = new FormData();
    form.append('icon', file);
    return request<Instance>(`/instances/${instanceId}/icon`, {
      method: 'POST',
      body: form,
    });
  },

  getMinecraftVersions: () => request<MinecraftVersionInfo[]>('/versions/minecraft'),

  getLoaderVersions: (loader: ModLoader, minecraft: string) =>
    request<ModLoaderVersion[]>(`/versions/loader/${loader}/${minecraft}`),

  setToken: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clearToken: () => localStorage.removeItem(TOKEN_KEY),
  hasToken: () => !!getToken(),
};

export type { Instance, ModLoader, MinecraftVersionInfo, ModLoaderVersion };
