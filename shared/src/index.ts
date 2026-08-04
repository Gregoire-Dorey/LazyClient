export type ModLoader = 'vanilla' | 'fabric' | 'forge' | 'neoforge' | 'quilt';

export interface ModFile {
  id: string;
  filename: string;
  displayName: string;
  enabled: boolean;
  size: number;
  sha256?: string;
  uploadedAt: string;
}

export interface Instance {
  id: string;
  name: string;
  description: string;
  minecraftVersion: string;
  modLoader: ModLoader;
  modLoaderVersion: string;
  javaVersion: string;
  minRam: number;
  maxRam: number;
  jvmArgs: string;
  gameArgs: string;
  icon: string;
  iconUrl?: string;
  mods: ModFile[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateInstanceRequest {
  name: string;
  description?: string;
  minecraftVersion: string;
  modLoader: ModLoader;
  modLoaderVersion?: string;
  javaVersion?: string;
  minRam?: number;
  maxRam?: number;
  jvmArgs?: string;
  gameArgs?: string;
  icon?: string;
}

export interface UpdateInstanceRequest extends Partial<CreateInstanceRequest> {}

export interface MinecraftVersionInfo {
  id: string;
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha';
  releaseTime: string;
}

export interface ModLoaderVersion {
  minecraft: string;
  loader: ModLoader;
  version: string;
  stable: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface AuthToken {
  token: string;
  expiresAt: string;
}

export interface LauncherConfig {
  apiUrl: string;
  dataDir: string;
  lastSync?: string;
}

export interface LaunchRequest {
  instanceId: string;
  username: string;
  uuid?: string;
  accessToken?: string;
}

export interface LauncherBranding {
  logo: string;
  background: string;
  accentColor: string;
  accentHover?: string;
  surfaceColor?: string;
  textColor?: string;
}

export interface LauncherPublicConfig {
  name: string;
  tagline: string;
  apiUrl: string;
  premiumOnly: boolean;
  branding: LauncherBranding;
  links?: {
    discord?: string;
    website?: string;
  };
  icons?: Record<string, string>;
}

export interface MinecraftSession {
  username: string;
  uuid: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
  skinUrl?: string;
}

export const DEFAULT_JVM_ARGS = '-XX:+UnlockExperimentalVMOptions -XX:+UseG1GC -XX:G1NewSizePercent=20 -XX:G1ReservePercent=20 -XX:MaxGCPauseMillis=50 -XX:G1HeapRegionSize=32M';
export const DEFAULT_MIN_RAM = 2048;
export const DEFAULT_MAX_RAM = 4096;
export const DEFAULT_JAVA_VERSION = '21';
