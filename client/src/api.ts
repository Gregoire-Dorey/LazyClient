import type { Instance, ApiResponse } from '@lazycity/shared';

export class ApiClient {
  constructor(private baseUrl: string) {}

  private async request<T>(path: string): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api${path}`);
    const json = await res.json() as ApiResponse<T>;
    if (!json.success) throw new Error(json.error || 'Erreur API');
    return json.data as T;
  }

  getInstances(): Promise<Instance[]> {
    return this.request<Instance[]>('/instances');
  }

  getInstance(id: string): Promise<Instance> {
    return this.request<Instance>(`/instances/${id}`);
  }

  async downloadMod(instanceId: string, filename: string): Promise<ArrayBuffer> {
    const res = await fetch(`${this.baseUrl}/api/instances/${instanceId}/mods/${filename}/download`);
    if (!res.ok) throw new Error(`Impossible de télécharger ${filename}`);
    return res.arrayBuffer();
  }
}
