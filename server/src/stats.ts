import type { DailyActivityPoint, DashboardStats } from '@lazycity/shared';
import { db, countUsers, getAllInstances } from './db';

const ONLINE_MS = 60_000;

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function emptyDay(day: string): DailyActivityPoint {
  return { day, connections: 0, uniquePlayers: 0, gameLaunches: 0, newPlayers: 0 };
}

function buildLast14Days(): DailyActivityPoint[] {
  const today = new Date();
  const start = addDays(today, -13);
  const startDay = dayKey(start);

  const connectionRows = db.prepare(`
    SELECT
      day,
      SUM(CASE WHEN kind = 'session' THEN 1 ELSE 0 END) as connections,
      COUNT(DISTINCT CASE WHEN kind = 'session' THEN uuid END) as unique_players,
      SUM(CASE WHEN kind = 'game' THEN 1 ELSE 0 END) as game_launches
    FROM player_connection_events
    WHERE day >= ?
    GROUP BY day
  `).all(startDay) as Array<{
    day: string;
    connections: number;
    unique_players: number;
    game_launches: number;
  }>;

  const newPlayerRows = db.prepare(`
    SELECT substr(created_at, 1, 10) as day, COUNT(*) as c
    FROM players
    WHERE substr(created_at, 1, 10) >= ?
    GROUP BY substr(created_at, 1, 10)
  `).all(startDay) as Array<{ day: string; c: number }>;

  const byDay = new Map<string, DailyActivityPoint>();
  for (let i = 0; i < 14; i++) {
    const day = dayKey(addDays(start, i));
    byDay.set(day, emptyDay(day));
  }

  for (const row of connectionRows) {
    const point = byDay.get(row.day) || emptyDay(row.day);
    point.connections = row.connections || 0;
    point.uniquePlayers = row.unique_players || 0;
    point.gameLaunches = row.game_launches || 0;
    byDay.set(row.day, point);
  }

  for (const row of newPlayerRows) {
    const point = byDay.get(row.day);
    if (point) point.newPlayers = row.c || 0;
  }

  return Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day));
}

export function getDashboardStats(): DashboardStats {
  const instances = getAllInstances();
  const byLoader: Record<string, number> = {};
  let withServer = 0;

  for (const inst of instances) {
    byLoader[inst.modLoader] = (byLoader[inst.modLoader] || 0) + 1;
    if ((inst.serverHost || '').trim()) withServer += 1;
  }

  const modAgg = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN required != 0 THEN 1 ELSE 0 END) as required_count,
      SUM(CASE WHEN required = 0 THEN 1 ELSE 0 END) as optional_count,
      SUM(CASE WHEN enabled != 0 THEN 1 ELSE 0 END) as enabled_count,
      COALESCE(SUM(size), 0) as size_sum
    FROM mods
  `).get() as {
    total: number;
    required_count: number;
    optional_count: number;
    enabled_count: number;
    size_sum: number;
  };

  const packAgg = db.prepare(`
    SELECT COUNT(*) as total, COALESCE(SUM(size), 0) as size_sum FROM resource_packs
  `).get() as { total: number; size_sum: number };

  const shaderAgg = db.prepare(`
    SELECT COUNT(*) as total, COALESCE(SUM(size), 0) as size_sum FROM shaders
  `).get() as { total: number; size_sum: number };

  let playersTotal = 0;
  let onlineLauncher = 0;
  let onlineInGame = 0;
  let offline = 0;
  let newToday = 0;
  let newThisWeek = 0;
  let friendships = 0;
  let pendingRequests = 0;
  let messages = 0;
  let messagesToday = 0;
  let pendingInvites = 0;
  let last14Days: DailyActivityPoint[] = [];
  let connectionsToday = 0;
  let connectionsYesterday = 0;
  let uniquePlayersToday = 0;
  let uniquePlayersYesterday = 0;
  let gameLaunchesToday = 0;
  let connectionsThisWeek = 0;
  let uniquePlayersThisWeek = 0;
  let avgDailyConnections7d = 0;
  let peakDay: DailyActivityPoint | null = null;

  try {
    playersTotal = (db.prepare('SELECT COUNT(*) as c FROM players').get() as { c: number }).c;

    const playerRows = db.prepare(
      'SELECT presence, last_seen_at FROM players'
    ).all() as Array<{ presence: string; last_seen_at: string | null }>;

    const now = Date.now();
    for (const row of playerRows) {
      const age = row.last_seen_at ? now - new Date(row.last_seen_at).getTime() : Infinity;
      if (age > ONLINE_MS) offline += 1;
      else if (row.presence === 'in_game') onlineInGame += 1;
      else onlineLauncher += 1;
    }

    const today = dayKey(new Date());
    const weekAgo = dayKey(addDays(new Date(), -6));

    newToday = (db.prepare(
      `SELECT COUNT(*) as c FROM players WHERE substr(created_at, 1, 10) = ?`
    ).get(today) as { c: number }).c;

    newThisWeek = (db.prepare(
      `SELECT COUNT(*) as c FROM players WHERE substr(created_at, 1, 10) >= ?`
    ).get(weekAgo) as { c: number }).c;

    friendships = (db.prepare('SELECT COUNT(*) as c FROM friendships').get() as { c: number }).c;
    pendingRequests = (db.prepare(
      "SELECT COUNT(*) as c FROM friend_requests WHERE status = 'pending'"
    ).get() as { c: number }).c;
    messages = (db.prepare('SELECT COUNT(*) as c FROM friend_messages').get() as { c: number }).c;
    messagesToday = (db.prepare(
      `SELECT COUNT(*) as c FROM friend_messages WHERE substr(created_at, 1, 10) = ?`
    ).get(today) as { c: number }).c;
    pendingInvites = (db.prepare(
      "SELECT COUNT(*) as c FROM server_invites WHERE status = 'pending' AND expires_at > ?"
    ).get(new Date().toISOString()) as { c: number }).c;

    last14Days = buildLast14Days();
    const yesterday = dayKey(addDays(new Date(), -1));
    const todayPoint = last14Days.find(d => d.day === today) || emptyDay(today);
    const yesterdayPoint = last14Days.find(d => d.day === yesterday) || emptyDay(yesterday);

    connectionsToday = todayPoint.connections;
    uniquePlayersToday = todayPoint.uniquePlayers;
    gameLaunchesToday = todayPoint.gameLaunches;
    connectionsYesterday = yesterdayPoint.connections;
    uniquePlayersYesterday = yesterdayPoint.uniquePlayers;

    const last7 = last14Days.slice(-7);
    connectionsThisWeek = last7.reduce((s, d) => s + d.connections, 0);
    uniquePlayersThisWeek = (db.prepare(`
      SELECT COUNT(DISTINCT uuid) as c FROM player_connection_events
      WHERE kind = 'session' AND day >= ?
    `).get(weekAgo) as { c: number }).c;
    avgDailyConnections7d = Math.round((connectionsThisWeek / 7) * 10) / 10;

    peakDay = [...last14Days].sort((a, b) => b.connections - a.connections)[0] || null;
    if (peakDay && peakDay.connections === 0) peakDay = null;
  } catch {
    /* tables sociales absentes */
  }

  return {
    instances: {
      total: instances.length,
      withServer,
      byLoader,
    },
    content: {
      mods: modAgg.total || 0,
      modsRequired: modAgg.required_count || 0,
      modsOptional: modAgg.optional_count || 0,
      modsEnabled: modAgg.enabled_count || 0,
      resourcePacks: packAgg.total || 0,
      shaders: shaderAgg.total || 0,
      totalSizeBytes: (modAgg.size_sum || 0) + (packAgg.size_sum || 0) + (shaderAgg.size_sum || 0),
    },
    players: {
      total: playersTotal,
      onlineLauncher,
      onlineInGame,
      offline,
      newToday,
      newThisWeek,
    },
    activity: {
      connectionsToday,
      connectionsYesterday,
      uniquePlayersToday,
      uniquePlayersYesterday,
      gameLaunchesToday,
      connectionsThisWeek,
      uniquePlayersThisWeek,
      avgDailyConnections7d,
      peakDay,
      last14Days,
    },
    social: {
      friendships,
      pendingRequests,
      messages,
      messagesToday,
      pendingInvites,
    },
    admins: countUsers(),
    generatedAt: new Date().toISOString(),
  };
}
