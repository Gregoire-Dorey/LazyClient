import crypto from 'crypto';
import type {
  ChatMessage,
  FriendEntry,
  FriendRequest,
  FriendsSnapshot,
  PlayerPresence,
  PlayerProfile,
  ServerInvite,
} from '@lazycity/shared';
import { db } from './db';
import { skinUrlFor } from './playerAuth';

const ONLINE_MS = 60_000;

db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    uuid TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    skin_url TEXT DEFAULT '',
    presence TEXT DEFAULT 'offline',
    last_seen_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS friend_requests (
    id TEXT PRIMARY KEY,
    from_uuid TEXT NOT NULL,
    to_uuid TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    FOREIGN KEY (from_uuid) REFERENCES players(uuid) ON DELETE CASCADE,
    FOREIGN KEY (to_uuid) REFERENCES players(uuid) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_friend_requests_pair
    ON friend_requests(from_uuid, to_uuid, status);

  CREATE TABLE IF NOT EXISTS friendships (
    uuid_a TEXT NOT NULL,
    uuid_b TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (uuid_a, uuid_b),
    FOREIGN KEY (uuid_a) REFERENCES players(uuid) ON DELETE CASCADE,
    FOREIGN KEY (uuid_b) REFERENCES players(uuid) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS friend_messages (
    id TEXT PRIMARY KEY,
    from_uuid TEXT NOT NULL,
    to_uuid TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (from_uuid) REFERENCES players(uuid) ON DELETE CASCADE,
    FOREIGN KEY (to_uuid) REFERENCES players(uuid) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS server_invites (
    id TEXT PRIMARY KEY,
    from_uuid TEXT NOT NULL,
    to_uuid TEXT NOT NULL,
    host TEXT NOT NULL,
    port INTEGER NOT NULL,
    instance_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (from_uuid) REFERENCES players(uuid) ON DELETE CASCADE,
    FOREIGN KEY (to_uuid) REFERENCES players(uuid) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS player_connection_events (
    id TEXT PRIMARY KEY,
    uuid TEXT NOT NULL,
    day TEXT NOT NULL,
    connected_at TEXT NOT NULL,
    kind TEXT NOT NULL,
    FOREIGN KEY (uuid) REFERENCES players(uuid) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_player_connection_day
    ON player_connection_events(day);

  CREATE INDEX IF NOT EXISTS idx_player_connection_uuid_day
    ON player_connection_events(uuid, day, kind);
`);

try {
  db.exec('ALTER TABLE players ADD COLUMN banned INTEGER NOT NULL DEFAULT 0');
} catch {
  /* colonne déjà présente */
}

function dayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/** Enregistre une connexion (session launcher ou lancement jeu). */
export function recordPlayerConnection(
  uuid: string,
  kind: 'session' | 'game' = 'session'
): void {
  const id = normalizeUuid(uuid);
  const now = new Date();
  const day = dayKey(now);

  // Une entrée "game" max / jour / joueur ; sessions comptées à chaque login
  if (kind === 'game') {
    const exists = db.prepare(`
      SELECT 1 FROM player_connection_events
      WHERE uuid = ? AND day = ? AND kind = 'game'
      LIMIT 1
    `).get(id, day);
    if (exists) return;
  }

  db.prepare(`
    INSERT INTO player_connection_events (id, uuid, day, connected_at, kind)
    VALUES (?, ?, ?, ?, ?)
  `).run(crypto.randomUUID(), id, day, now.toISOString(), kind);
}

interface PlayerRow {
  uuid: string;
  username: string;
  skin_url: string;
  presence: string;
  last_seen_at: string | null;
  created_at: string;
  banned?: number;
}

function normalizeUuid(uuid: string): string {
  return uuid.replace(/-/g, '').toLowerCase();
}

function pairKey(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

function computePresence(row: PlayerRow): PlayerPresence {
  if (!row.last_seen_at) return 'offline';
  const age = Date.now() - new Date(row.last_seen_at).getTime();
  if (age > ONLINE_MS) return 'offline';
  if (row.presence === 'in_game') return 'in_game';
  return 'launcher';
}

function rowToProfile(row: PlayerRow): PlayerProfile {
  return {
    uuid: row.uuid,
    username: row.username,
    skinUrl: row.skin_url || skinUrlFor(row.uuid, row.username),
    presence: computePresence(row),
    lastSeenAt: row.last_seen_at ?? undefined,
    banned: (row.banned || 0) === 1,
    createdAt: row.created_at,
  };
}

export function upsertPlayer(uuid: string, username: string): PlayerProfile {
  const id = normalizeUuid(uuid);
  const now = new Date().toISOString();
  const skin = skinUrlFor(id, username);
  const existing = db.prepare('SELECT * FROM players WHERE uuid = ?').get(id) as PlayerRow | undefined;

  if (existing && (existing.banned || 0) === 1) {
    throw new Error('Ce compte est banni du launcher.');
  }

  if (existing) {
    db.prepare(`
      UPDATE players SET username = ?, skin_url = ?, last_seen_at = ?, presence = 'launcher'
      WHERE uuid = ?
    `).run(username, skin, now, id);
  } else {
    db.prepare(`
      INSERT INTO players (uuid, username, skin_url, presence, last_seen_at, created_at)
      VALUES (?, ?, ?, 'launcher', ?, ?)
    `).run(id, username, skin, now, now);
  }

  recordPlayerConnection(id, 'session');
  return getPlayer(id)!;
}

export function listPlayersAdmin(): PlayerProfile[] {
  const rows = db.prepare('SELECT * FROM players').all() as unknown as PlayerRow[];
  return rows
    .map(rowToProfile)
    .sort((a, b) => {
      const ta = a.lastSeenAt ? new Date(a.lastSeenAt).getTime() : 0;
      const tb = b.lastSeenAt ? new Date(b.lastSeenAt).getTime() : 0;
      return tb - ta || a.username.localeCompare(b.username);
    });
}

export function setPlayerBanned(uuid: string, banned: boolean): PlayerProfile | null {
  const id = normalizeUuid(uuid);
  const result = db.prepare('UPDATE players SET banned = ? WHERE uuid = ?').run(banned ? 1 : 0, id);
  if (result.changes === 0) return null;
  if (banned) {
    db.prepare(`UPDATE players SET presence = 'offline' WHERE uuid = ?`).run(id);
  }
  return getPlayer(id);
}

export function isPlayerBanned(uuid: string): boolean {
  const row = db.prepare('SELECT banned FROM players WHERE uuid = ?').get(normalizeUuid(uuid)) as
    | { banned: number }
    | undefined;
  return !!row && row.banned === 1;
}

export function getPlayer(uuid: string): PlayerProfile | null {
  const row = db.prepare('SELECT * FROM players WHERE uuid = ?').get(normalizeUuid(uuid)) as PlayerRow | undefined;
  return row ? rowToProfile(row) : null;
}

export function findPlayerByUsername(username: string): PlayerProfile | null {
  const row = db.prepare(
    'SELECT * FROM players WHERE LOWER(username) = LOWER(?)'
  ).get(username.trim()) as PlayerRow | undefined;
  return row ? rowToProfile(row) : null;
}

export function heartbeatPlayer(uuid: string, presence: 'launcher' | 'in_game'): PlayerProfile | null {
  const id = normalizeUuid(uuid);
  const now = new Date().toISOString();
  const prev = db.prepare('SELECT presence FROM players WHERE uuid = ?').get(id) as
    | { presence: string }
    | undefined;
  const result = db.prepare(`
    UPDATE players SET last_seen_at = ?, presence = ? WHERE uuid = ?
  `).run(now, presence, id);
  if (result.changes === 0) return null;

  if (presence === 'in_game' && prev?.presence !== 'in_game') {
    recordPlayerConnection(id, 'game');
  }

  return getPlayer(id);
}

function areFriends(a: string, b: string): boolean {
  const [x, y] = pairKey(normalizeUuid(a), normalizeUuid(b));
  const row = db.prepare(
    'SELECT 1 FROM friendships WHERE uuid_a = ? AND uuid_b = ?'
  ).get(x, y);
  return !!row;
}

export function sendFriendRequest(fromUuid: string, toUsername: string): FriendRequest {
  const from = normalizeUuid(fromUuid);
  const target = findPlayerByUsername(toUsername);
  if (!target) {
    throw new Error('Joueur introuvable. Il doit s\'être connecté au launcher au moins une fois.');
  }
  if (target.uuid === from) {
    throw new Error('Impossible de s\'ajouter soi-même.');
  }
  if (areFriends(from, target.uuid)) {
    throw new Error('Vous êtes déjà amis.');
  }

  const existing = db.prepare(`
    SELECT * FROM friend_requests
    WHERE status = 'pending' AND (
      (from_uuid = ? AND to_uuid = ?) OR (from_uuid = ? AND to_uuid = ?)
    )
  `).get(from, target.uuid, target.uuid, from) as { id: string; from_uuid: string } | undefined;

  if (existing) {
    if (existing.from_uuid === target.uuid) {
      // Demande inverse en attente → accepter automatiquement
      return acceptFriendRequest(from, existing.id);
    }
    throw new Error('Une demande est déjà en attente.');
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO friend_requests (id, from_uuid, to_uuid, status, created_at)
    VALUES (?, ?, ?, 'pending', ?)
  `).run(id, from, target.uuid, now);

  return getFriendRequest(id, from)!;
}

function getFriendRequest(id: string, viewerUuid: string): FriendRequest | null {
  const row = db.prepare('SELECT * FROM friend_requests WHERE id = ?').get(id) as {
    id: string;
    from_uuid: string;
    to_uuid: string;
    status: string;
    created_at: string;
  } | undefined;
  if (!row || row.status !== 'pending') return null;

  const from = getPlayer(row.from_uuid);
  const to = getPlayer(row.to_uuid);
  if (!from || !to) return null;

  return {
    id: row.id,
    from,
    to,
    createdAt: row.created_at,
    direction: row.to_uuid === normalizeUuid(viewerUuid) ? 'incoming' : 'outgoing',
  };
}

export function acceptFriendRequest(viewerUuid: string, requestId: string): FriendRequest {
  const viewer = normalizeUuid(viewerUuid);
  const row = db.prepare('SELECT * FROM friend_requests WHERE id = ?').get(requestId) as {
    id: string;
    from_uuid: string;
    to_uuid: string;
    status: string;
    created_at: string;
  } | undefined;

  if (!row || row.status !== 'pending') throw new Error('Demande introuvable.');
  if (row.to_uuid !== viewer && row.from_uuid !== viewer) {
    throw new Error('Demande introuvable.');
  }
  // Seul le destinataire peut accepter (sauf auto-accept déjà géré)
  if (row.to_uuid !== viewer) throw new Error('Seul le destinataire peut accepter.');

  const now = new Date().toISOString();
  const [a, b] = pairKey(row.from_uuid, row.to_uuid);

  db.prepare(`UPDATE friend_requests SET status = 'accepted' WHERE id = ?`).run(requestId);
  db.prepare(`
    INSERT OR IGNORE INTO friendships (uuid_a, uuid_b, created_at) VALUES (?, ?, ?)
  `).run(a, b, now);

  const from = getPlayer(row.from_uuid)!;
  const to = getPlayer(row.to_uuid)!;
  return {
    id: row.id,
    from,
    to,
    createdAt: row.created_at,
    direction: 'incoming',
  };
}

export function declineFriendRequest(viewerUuid: string, requestId: string): void {
  const viewer = normalizeUuid(viewerUuid);
  const row = db.prepare('SELECT * FROM friend_requests WHERE id = ?').get(requestId) as {
    to_uuid: string;
    from_uuid: string;
    status: string;
  } | undefined;
  if (!row || row.status !== 'pending') throw new Error('Demande introuvable.');
  if (row.to_uuid !== viewer && row.from_uuid !== viewer) {
    throw new Error('Demande introuvable.');
  }
  db.prepare(`UPDATE friend_requests SET status = 'declined' WHERE id = ?`).run(requestId);
}

export function removeFriend(viewerUuid: string, friendUuid: string): void {
  const [a, b] = pairKey(viewerUuid, friendUuid);
  const result = db.prepare(
    'DELETE FROM friendships WHERE uuid_a = ? AND uuid_b = ?'
  ).run(a, b);
  if (result.changes === 0) throw new Error('Ami introuvable.');
}

export function listFriends(viewerUuid: string): FriendEntry[] {
  const viewer = normalizeUuid(viewerUuid);
  const rows = db.prepare(`
    SELECT f.created_at AS friends_since, p.*,
      (
        SELECT MAX(m.created_at) FROM friend_messages m
        WHERE (m.from_uuid = ? AND m.to_uuid = p.uuid)
           OR (m.from_uuid = p.uuid AND m.to_uuid = ?)
      ) AS last_message_at
    FROM friendships f
    JOIN players p ON p.uuid = CASE WHEN f.uuid_a = ? THEN f.uuid_b ELSE f.uuid_a END
    WHERE f.uuid_a = ? OR f.uuid_b = ?
    ORDER BY p.username COLLATE NOCASE
  `).all(viewer, viewer, viewer, viewer, viewer) as unknown as Array<PlayerRow & { friends_since: string; last_message_at: string | null }>;

  return rows.map(row => ({
    ...rowToProfile(row),
    friendsSince: row.friends_since,
    lastMessageAt: row.last_message_at || undefined,
  }));
}

export function listFriendRequests(viewerUuid: string): {
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
} {
  const viewer = normalizeUuid(viewerUuid);
  const rows = db.prepare(`
    SELECT * FROM friend_requests
    WHERE status = 'pending' AND (from_uuid = ? OR to_uuid = ?)
    ORDER BY created_at DESC
  `).all(viewer, viewer) as Array<{
    id: string;
    from_uuid: string;
    to_uuid: string;
    created_at: string;
  }>;

  const incoming: FriendRequest[] = [];
  const outgoing: FriendRequest[] = [];

  for (const row of rows) {
    const from = getPlayer(row.from_uuid);
    const to = getPlayer(row.to_uuid);
    if (!from || !to) continue;
    const req: FriendRequest = {
      id: row.id,
      from,
      to,
      createdAt: row.created_at,
      direction: row.to_uuid === viewer ? 'incoming' : 'outgoing',
    };
    if (req.direction === 'incoming') incoming.push(req);
    else outgoing.push(req);
  }

  return { incoming, outgoing };
}

export function sendMessage(fromUuid: string, toUuid: string, body: string): ChatMessage {
  const from = normalizeUuid(fromUuid);
  const to = normalizeUuid(toUuid);
  const text = body.trim().slice(0, 500);
  if (!text) throw new Error('Message vide.');
  if (!areFriends(from, to)) throw new Error('Vous devez être amis pour discuter.');

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO friend_messages (id, from_uuid, to_uuid, body, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, from, to, text, now);

  return { id, fromUuid: from, toUuid: to, body: text, createdAt: now };
}

export function listMessages(viewerUuid: string, friendUuid: string, after?: string): ChatMessage[] {
  const viewer = normalizeUuid(viewerUuid);
  const friend = normalizeUuid(friendUuid);
  if (!areFriends(viewer, friend)) throw new Error('Vous devez être amis pour discuter.');

  if (after) {
    return (db.prepare(`
      SELECT * FROM friend_messages
      WHERE ((from_uuid = ? AND to_uuid = ?) OR (from_uuid = ? AND to_uuid = ?))
        AND created_at > ?
      ORDER BY created_at ASC
      LIMIT 200
    `).all(viewer, friend, friend, viewer, after) as Array<{
      id: string; from_uuid: string; to_uuid: string; body: string; created_at: string;
    }>).map(r => ({
      id: r.id,
      fromUuid: r.from_uuid,
      toUuid: r.to_uuid,
      body: r.body,
      createdAt: r.created_at,
    }));
  }

  return (db.prepare(`
    SELECT * FROM friend_messages
    WHERE (from_uuid = ? AND to_uuid = ?) OR (from_uuid = ? AND to_uuid = ?)
    ORDER BY created_at ASC
    LIMIT 200
  `).all(viewer, friend, friend, viewer) as Array<{
    id: string; from_uuid: string; to_uuid: string; body: string; created_at: string;
  }>).map(r => ({
    id: r.id,
    fromUuid: r.from_uuid,
    toUuid: r.to_uuid,
    body: r.body,
    createdAt: r.created_at,
  }));
}

export function createServerInvite(
  fromUuid: string,
  toUuid: string,
  host: string,
  port: number,
  instanceName: string
): ServerInvite {
  const from = normalizeUuid(fromUuid);
  const to = normalizeUuid(toUuid);
  if (!areFriends(from, to)) throw new Error('Vous devez être amis pour inviter.');
  const h = host.trim();
  if (!h) throw new Error('Aucun serveur configuré sur cette instance.');

  const id = crypto.randomUUID();
  const now = new Date();
  const expires = new Date(now.getTime() + 2 * 3600_000);
  db.prepare(`
    INSERT INTO server_invites
      (id, from_uuid, to_uuid, host, port, instance_name, status, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
  `).run(id, from, to, h, port || 25565, instanceName || 'Instance', now.toISOString(), expires.toISOString());

  return getInvite(id, to)!;
}

function getInvite(id: string, _viewerUuid: string): ServerInvite | null {
  const row = db.prepare('SELECT * FROM server_invites WHERE id = ?').get(id) as {
    id: string;
    from_uuid: string;
    to_uuid: string;
    host: string;
    port: number;
    instance_name: string;
    status: string;
    created_at: string;
    expires_at: string;
  } | undefined;
  if (!row) return null;
  const from = getPlayer(row.from_uuid);
  if (!from) return null;

  let status = row.status as ServerInvite['status'];
  if (status === 'pending' && new Date(row.expires_at).getTime() < Date.now()) {
    status = 'expired';
    db.prepare(`UPDATE server_invites SET status = 'expired' WHERE id = ?`).run(id);
  }

  return {
    id: row.id,
    from,
    host: row.host,
    port: row.port,
    instanceName: row.instance_name,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    status,
  };
}

export function listPendingInvites(viewerUuid: string): ServerInvite[] {
  const viewer = normalizeUuid(viewerUuid);
  const rows = db.prepare(`
    SELECT id FROM server_invites
    WHERE to_uuid = ? AND status = 'pending'
    ORDER BY created_at DESC
  `).all(viewer) as Array<{ id: string }>;

  return rows
    .map(r => getInvite(r.id, viewer))
    .filter((i): i is ServerInvite => !!i && i.status === 'pending');
}

export function respondServerInvite(
  viewerUuid: string,
  inviteId: string,
  accept: boolean
): ServerInvite {
  const viewer = normalizeUuid(viewerUuid);
  const invite = getInvite(inviteId, viewer);
  if (!invite || invite.status !== 'pending') throw new Error('Invitation introuvable ou expirée.');

  const row = db.prepare('SELECT to_uuid FROM server_invites WHERE id = ?').get(inviteId) as {
    to_uuid: string;
  };
  if (row.to_uuid !== viewer) throw new Error('Invitation introuvable.');

  const status = accept ? 'accepted' : 'declined';
  db.prepare(`UPDATE server_invites SET status = ? WHERE id = ?`).run(status, inviteId);
  return { ...invite, status };
}

export function getFriendsSnapshot(viewerUuid: string): FriendsSnapshot {
  const requests = listFriendRequests(viewerUuid);
  return {
    friends: listFriends(viewerUuid),
    incomingRequests: requests.incoming,
    outgoingRequests: requests.outgoing,
    invites: listPendingInvites(viewerUuid),
  };
}
