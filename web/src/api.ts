import type { AdminUser, ApiResponse, AuthToken, ContentFile, DashboardStats, Instance, LauncherPlatform, LauncherRelease, MinecraftVersionInfo, ModFile, ModLoader, ModLoaderVersion } from '@lazycity/shared';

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

  getMe: () => request<AdminUser>('/auth/me'),

  getUsers: () => request<AdminUser[]>('/users'),

  createUser: (username: string, password: string) =>
    request<AdminUser>('/users', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  updateUserPassword: (id: string, password: string) =>
    request<AdminUser>(`/users/${id}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ password }),
    }),

  deleteUser: (id: string) =>
    request<void>(`/users/${id}`, { method: 'DELETE' }),

  getInstances: () => request<Instance[]>('/instances'),

  getInstance: (id: string) => request<Instance>(`/instances/${id}`),

  createInstance: (data: Record<string, unknown>) =>
    request<Instance>('/instances', { method: 'POST', body: JSON.stringify(data) }),

  updateInstance: (id: string, data: Record<string, unknown>) =>
    request<Instance>(`/instances/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  deleteInstance: (id: string) =>
    request<void>(`/instances/${id}`, { method: 'DELETE' }),

  uploadMod: (instanceId: string, file: File, options?: { displayName?: string; required?: boolean }) => {
    const form = new FormData();
    form.append('mod', file);
    if (options?.displayName) form.append('displayName', options.displayName);
    form.append('required', options?.required === false ? 'false' : 'true');
    return request<ModFile>(`/instances/${instanceId}/mods`, {
      method: 'POST',
      body: form,
    });
  },

  toggleMod: (instanceId: string, modId: string, enabled: boolean) =>
    request<ModFile>(`/instances/${instanceId}/mods/${modId}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),

  setModRequired: (instanceId: string, modId: string, required: boolean) =>
    request<ModFile>(`/instances/${instanceId}/mods/${modId}`, {
      method: 'PATCH',
      body: JSON.stringify({ required }),
    }),

  deleteMod: (instanceId: string, modId: string) =>
    request<void>(`/instances/${instanceId}/mods/${modId}`, { method: 'DELETE' }),

  uploadResourcePack: (instanceId: string, file: File, displayName?: string) => {
    const form = new FormData();
    form.append('pack', file);
    if (displayName) form.append('displayName', displayName);
    return request<ContentFile>(`/instances/${instanceId}/resourcepacks`, {
      method: 'POST',
      body: form,
    });
  },

  toggleResourcePack: (instanceId: string, packId: string, enabled: boolean) =>
    request<ContentFile>(`/instances/${instanceId}/resourcepacks/${packId}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),

  deleteResourcePack: (instanceId: string, packId: string) =>
    request<void>(`/instances/${instanceId}/resourcepacks/${packId}`, { method: 'DELETE' }),

  uploadShader: (instanceId: string, file: File, displayName?: string) => {
    const form = new FormData();
    form.append('shader', file);
    if (displayName) form.append('displayName', displayName);
    return request<ContentFile>(`/instances/${instanceId}/shaders`, {
      method: 'POST',
      body: form,
    });
  },

  toggleShader: (instanceId: string, shaderId: string, enabled: boolean) =>
    request<ContentFile>(`/instances/${instanceId}/shaders/${shaderId}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),

  deleteShader: (instanceId: string, shaderId: string) =>
    request<void>(`/instances/${instanceId}/shaders/${shaderId}`, { method: 'DELETE' }),

  uploadInstanceIcon: (instanceId: string, file: File) => {
    const form = new FormData();
    form.append('icon', file);
    return request<Instance>(`/instances/${instanceId}/icon`, {
      method: 'POST',
      body: form,
    });
  },

  deleteInstanceIcon: (instanceId: string) =>
    request<Instance>(`/instances/${instanceId}/icon`, { method: 'DELETE' }),

  getMinecraftVersions: () => request<MinecraftVersionInfo[]>('/versions/minecraft'),

  getLoaderVersions: (loader: ModLoader, minecraft: string) =>
    request<ModLoaderVersion[]>(`/versions/loader/${loader}/${minecraft}`),

  getDashboardStats: () => request<DashboardStats>('/stats'),

  getLauncherReleases: () => request<LauncherRelease[]>('/launcher/updates'),

  publishLauncherUpdate: (opts: {
    version: string;
    notes?: string;
    platform: LauncherPlatform;
    file: File;
  }) => {
    const form = new FormData();
    form.append('installer', opts.file);
    form.append('version', opts.version);
    if (opts.notes) form.append('notes', opts.notes);
    form.append('platform', opts.platform);
    return request<LauncherRelease>('/launcher/updates', {
      method: 'POST',
      body: form,
    });
  },

  deleteLauncherRelease: (version: string) =>
    request<void>(`/launcher/updates/${encodeURIComponent(version)}`, { method: 'DELETE' }),

  setToken: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clearToken: () => localStorage.removeItem(TOKEN_KEY),
  hasToken: () => !!getToken(),
};

export type { Instance, ModLoader, MinecraftVersionInfo, ModLoaderVersion, ContentFile, ModFile, AdminUser, DashboardStats, LauncherRelease, LauncherPlatform };
