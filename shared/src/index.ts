export type ModLoader = 'vanilla' | 'fabric' | 'forge' | 'neoforge' | 'quilt';

export interface ContentFile {
  id: string;
  filename: string;
  displayName: string;
  enabled: boolean;
  size: number;
  sha256?: string;
  uploadedAt: string;
}

export interface ModFile extends ContentFile {
  /** true = obligatoire (joueur ne peut pas désactiver) */
  required: boolean;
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
  /** Fond launcher dédié à cette instance (si uploadé) */
  backgroundUrl?: string;
  hasBackground?: boolean;
  /** Hôte du serveur Minecraft (vide = pas de serveur dédié) */
  serverHost: string;
  /** Port TCP (défaut 25565) */
  serverPort: number;
  mods: ModFile[];
  resourcePacks: ContentFile[];
  shaders: ContentFile[];
  /** Note courte affichée aux joueurs sur la carte de l'instance */
  whatsNew?: string;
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
  serverHost?: string;
  serverPort?: number;
  whatsNew?: string;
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
  user: AdminUser;
}

export interface AdminUser {
  id: string;
  username: string;
  createdAt: string;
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
  /** Message affiché en haut du launcher pour tous les joueurs */
  banner?: {
    text: string;
    enabled: boolean;
  };
}

export interface MinecraftSession {
  username: string;
  uuid: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
  skinUrl?: string;
}

export interface InstanceLocalSettings {
  minRam?: number;
  maxRam?: number;
  javaPath?: string;
  modOverrides?: Record<string, boolean>;
  packOverrides?: Record<string, boolean>;
  shaderOverrides?: Record<string, boolean>;
}

export interface LocalContentItem {
  filename: string;
  displayName: string;
  size: number;
  source: 'admin' | 'local';
  id?: string;
  enabled: boolean;
  required?: boolean;
}

export const DEFAULT_JVM_ARGS = '-XX:+UnlockExperimentalVMOptions -XX:+UseG1GC -XX:G1NewSizePercent=20 -XX:G1ReservePercent=20 -XX:MaxGCPauseMillis=50 -XX:G1HeapRegionSize=32M';
export const DEFAULT_MIN_RAM = 2048;
export const DEFAULT_MAX_RAM = 4096;
export const DEFAULT_JAVA_VERSION = '21';

/** Présence launcher */
export type PlayerPresence = 'offline' | 'launcher' | 'in_game';

export interface PlayerProfile {
  uuid: string;
  username: string;
  skinUrl: string;
  presence: PlayerPresence;
  lastSeenAt?: string;
  banned?: boolean;
  createdAt?: string;
}

export interface NewsPost {
  id: string;
  title: string;
  body: string;
  published: boolean;
  /** Nom de fichier image stocké (optionnel) */
  image?: string;
  /** URL publique de l'image */
  imageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ModSearchHit {
  source: 'modrinth' | 'curseforge';
  id: string;
  slug: string;
  title: string;
  description: string;
  iconUrl: string;
  downloads: number;
  categories: string[];
}

export interface ModVersionHit {
  id: string;
  name: string;
  versionNumber: string;
  loaders: string[];
  gameVersions: string[];
  filename: string;
  downloadUrl: string;
  fileSize: number;
  releaseType: string;
}

export interface BackupInfo {
  id: string;
  filename: string;
  size: number;
  createdAt: string;
}

export interface PlayerAuthToken {
  token: string;
  expiresAt: string;
  player: PlayerProfile;
}

export interface FriendEntry extends PlayerProfile {
  friendsSince: string;
  /** Date du dernier message échangé, s'il y en a un */
  lastMessageAt?: string;
}

export interface FriendRequest {
  id: string;
  from: PlayerProfile;
  to: PlayerProfile;
  createdAt: string;
  direction: 'incoming' | 'outgoing';
}

export interface ChatMessage {
  id: string;
  fromUuid: string;
  toUuid: string;
  body: string;
  createdAt: string;
}

export interface ServerInvite {
  id: string;
  from: PlayerProfile;
  host: string;
  port: number;
  instanceName: string;
  createdAt: string;
  expiresAt: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
}

export interface FriendsSnapshot {
  friends: FriendEntry[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  invites: ServerInvite[];
}

export interface DailyActivityPoint {
  /** YYYY-MM-DD */
  day: string;
  /** Connexions launcher (événements session) */
  connections: number;
  /** Joueurs uniques ayant ouvert le launcher */
  uniquePlayers: number;
  /** Joueurs ayant lancé le jeu au moins une fois */
  gameLaunches: number;
  /** Nouveaux comptes ce jour */
  newPlayers: number;
}

export interface DashboardStats {
  instances: {
    total: number;
    withServer: number;
    byLoader: Record<string, number>;
  };
  content: {
    mods: number;
    modsRequired: number;
    modsOptional: number;
    modsEnabled: number;
    resourcePacks: number;
    shaders: number;
    totalSizeBytes: number;
  };
  players: {
    total: number;
    onlineLauncher: number;
    onlineInGame: number;
    offline: number;
    newToday: number;
    newThisWeek: number;
  };
  activity: {
    connectionsToday: number;
    connectionsYesterday: number;
    uniquePlayersToday: number;
    uniquePlayersYesterday: number;
    gameLaunchesToday: number;
    connectionsThisWeek: number;
    uniquePlayersThisWeek: number;
    avgDailyConnections7d: number;
    peakDay: DailyActivityPoint | null;
    last14Days: DailyActivityPoint[];
  };
  social: {
    friendships: number;
    pendingRequests: number;
    messages: number;
    messagesToday: number;
    pendingInvites: number;
  };
  admins: number;
  generatedAt: string;
}

/** Plateforme d’installateur launcher */
export type LauncherPlatform = 'win32' | 'linux' | 'darwin';

export interface LauncherUpdateFile {
  platform: LauncherPlatform;
  filename: string;
  size: number;
  sha256: string;
}

export interface LauncherRelease {
  version: string;
  notes: string;
  publishedAt: string;
  files: LauncherUpdateFile[];
}

/** Réponse publique pour le client (dernière version pour une plateforme) */
export interface LauncherUpdateInfo {
  version: string;
  notes: string;
  publishedAt: string;
  downloadUrl: string;
  filename: string;
  size: number;
  sha256: string;
  platform: LauncherPlatform;
}
