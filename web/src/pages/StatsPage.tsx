import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type DashboardStats } from '../api';

const LOADER_LABELS: Record<string, string> = {
  vanilla: 'Vanilla',
  fabric: 'Fabric',
  forge: 'Forge',
  neoforge: 'NeoForge',
  quilt: 'Quilt',
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}

function formatDay(day: string) {
  return new Date(day + 'T12:00:00').toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
  });
}

function deltaHint(today: number, yesterday: number) {
  const d = today - yesterday;
  if (d === 0) return 'stable vs hier';
  const sign = d > 0 ? '+' : '';
  return `${sign}${d} vs hier`;
}

function StatCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 transition-colors ${
        accent
          ? 'bg-gradient-to-br from-brand-600/15 to-transparent border-brand-600/35'
          : 'bg-surface-900/80 border-surface-800 hover:border-surface-700'
      }`}
    >
      <p className="text-[11px] uppercase tracking-[0.08em] text-surface-300">{label}</p>
      <p className={`text-2xl font-semibold mt-2 tabular-nums tracking-tight ${accent ? 'text-brand-400' : 'text-surface-50'}`}>
        {value}
      </p>
      {hint && <p className="text-xs text-surface-300 mt-1.5 leading-snug">{hint}</p>}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-sm font-semibold text-brand-400 mb-3 tracking-wide">
      {children}
    </h3>
  );
}

export default function StatsPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    api.getDashboardStats()
      .then(setStats)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  if (loading && !stats) {
    return (
      <div className="p-8 lg:p-10 flex items-center justify-center min-h-[50vh]">
        <div className="text-surface-300 animate-pulse">Chargement des statistiques...</div>
      </div>
    );
  }

  const onlineTotal = (stats?.players.onlineLauncher || 0) + (stats?.players.onlineInGame || 0);
  const days = stats?.activity.last14Days || [];
  const maxConn = Math.max(1, ...days.map(d => d.connections));
  const activeHover = days.find(d => d.day === hoveredDay) || null;
  const modsDisabled = stats
    ? Math.max(0, stats.content.mods - stats.content.modsEnabled)
    : 0;
  const onlineRate = stats && stats.players.total
    ? Math.round((onlineTotal / stats.players.total) * 100)
    : 0;

  return (
    <div className="p-6 lg:p-10 max-w-7xl mx-auto">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs uppercase tracking-[0.14em] text-brand-400/90 mb-2">Analytics</p>
          <h2 className="text-3xl font-semibold tracking-tight">Statistiques</h2>
          <p className="text-surface-300 mt-1.5 text-sm">
            Métriques détaillées du launcher
            {stats?.generatedAt && (
              <span className="text-surface-300/60">
                {' '}· {new Date(stats.generatedAt).toLocaleTimeString('fr-FR')}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center justify-center bg-surface-800 hover:bg-surface-700 border border-surface-700 text-surface-100 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
        >
          {loading ? 'Actualisation…' : 'Actualiser'}
        </button>
      </header>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm">
          {error}
        </div>
      )}

      {stats && (
        <div className="space-y-8">
          <section>
            <SectionTitle>Utilisateurs</SectionTitle>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <StatCard label="Total joueurs" value={stats.players.total} accent />
              <StatCard label="En ligne" value={onlineTotal} hint={`${onlineRate}% du total`} />
              <StatCard label="Dans le launcher" value={stats.players.onlineLauncher} />
              <StatCard label="En jeu" value={stats.players.onlineInGame} />
              <StatCard label="Hors ligne" value={stats.players.offline} />
              <StatCard label="Administrateurs" value={stats.admins} />
            </div>
          </section>

          <section>
            <SectionTitle>Croissance</SectionTitle>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <StatCard label="Nouveaux aujourd'hui" value={stats.players.newToday} accent />
              <StatCard label="Nouveaux (7 j)" value={stats.players.newThisWeek} />
              <StatCard
                label="Connexions aujourd'hui"
                value={stats.activity.connectionsToday}
                hint={deltaHint(stats.activity.connectionsToday, stats.activity.connectionsYesterday)}
              />
              <StatCard label="Connexions hier" value={stats.activity.connectionsYesterday} />
              <StatCard
                label="Uniques aujourd'hui"
                value={stats.activity.uniquePlayersToday}
                hint={deltaHint(stats.activity.uniquePlayersToday, stats.activity.uniquePlayersYesterday)}
              />
              <StatCard label="Uniques hier" value={stats.activity.uniquePlayersYesterday} />
            </div>
          </section>

          <section>
            <SectionTitle>Activité</SectionTitle>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <StatCard label="Lancements jeu (jour)" value={stats.activity.gameLaunchesToday} accent />
              <StatCard
                label="Connexions (7 j)"
                value={stats.activity.connectionsThisWeek}
                hint={`moy. ${stats.activity.avgDailyConnections7d}/jour`}
              />
              <StatCard label="Uniques (7 j)" value={stats.activity.uniquePlayersThisWeek} />
              <StatCard label="Moyenne / jour (7 j)" value={stats.activity.avgDailyConnections7d} />
              <StatCard
                label="Pic 14 jours"
                value={stats.activity.peakDay?.connections ?? 0}
                hint={stats.activity.peakDay ? formatDay(stats.activity.peakDay.day) : 'aucune donnée'}
              />
              <StatCard
                label="Messages aujourd'hui"
                value={stats.social.messagesToday}
                hint={`${stats.social.messages} au total`}
              />
            </div>
          </section>

          <section>
            <SectionTitle>Contenu</SectionTitle>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <StatCard label="Instances" value={stats.instances.total} accent />
              <StatCard label="Avec serveur" value={stats.instances.withServer} hint="auto-join configuré" />
              <StatCard
                label="Mods"
                value={stats.content.mods}
                hint={`${stats.content.modsRequired} obl. · ${stats.content.modsOptional} opt.`}
              />
              <StatCard
                label="Mods actifs"
                value={stats.content.modsEnabled}
                hint={modsDisabled ? `${modsDisabled} désactivé(s)` : 'tous actifs'}
              />
              <StatCard label="Resource packs" value={stats.content.resourcePacks} />
              <StatCard label="Shaders" value={stats.content.shaders} hint={formatSize(stats.content.totalSizeBytes)} />
            </div>
          </section>

          <section>
            <SectionTitle>Social</SectionTitle>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <StatCard label="Amitiés" value={stats.social.friendships} accent />
              <StatCard label="Demandes en attente" value={stats.social.pendingRequests} />
              <StatCard label="Invitations serveur" value={stats.social.pendingInvites} />
              <StatCard label="Messages total" value={stats.social.messages} />
              <StatCard label="Messages aujourd'hui" value={stats.social.messagesToday} />
              <StatCard
                label="Stockage contenu"
                value={formatSize(stats.content.totalSizeBytes)}
                hint="mods + packs + shaders"
              />
            </div>
          </section>

          <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="xl:col-span-2 rounded-2xl border border-surface-800 bg-surface-900/70 p-5 lg:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
                <div>
                  <h3 className="text-sm font-semibold text-surface-100">Connexions — 14 derniers jours</h3>
                  <p className="text-xs text-surface-300 mt-1">
                    Survole une barre pour le détail du jour
                  </p>
                </div>
                {activeHover && (
                  <div className="text-right text-xs text-surface-300 bg-surface-950/70 border border-surface-800 rounded-xl px-3 py-2">
                    <p className="font-medium text-surface-100">{formatDay(activeHover.day)}</p>
                    <p>{activeHover.connections} connexions · {activeHover.uniquePlayers} uniques</p>
                    <p>{activeHover.gameLaunches} jeux · {activeHover.newPlayers} nouveaux</p>
                  </div>
                )}
              </div>

              <div className="flex items-end gap-1.5 h-44">
                {days.map(d => {
                  const h = Math.round((d.connections / maxConn) * 100);
                  const isHover = hoveredDay === d.day;
                  return (
                    <button
                      key={d.day}
                      type="button"
                      className="flex-1 flex flex-col items-center gap-1.5 min-w-0 h-full justify-end group"
                      onMouseEnter={() => setHoveredDay(d.day)}
                      onMouseLeave={() => setHoveredDay(null)}
                      onFocus={() => setHoveredDay(d.day)}
                      onBlur={() => setHoveredDay(null)}
                    >
                      <span className={`text-[10px] tabular-nums transition-opacity ${isHover ? 'opacity-100 text-brand-400' : 'opacity-40 text-surface-300'}`}>
                        {d.connections || ''}
                      </span>
                      <div className="w-full flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t-md transition-all ${
                            isHover
                              ? 'bg-brand-400 shadow-[0_0_16px_rgba(34,197,94,0.35)]'
                              : 'bg-brand-600/70 group-hover:bg-brand-500'
                          }`}
                          style={{ height: `${Math.max(d.connections > 0 ? 10 : 3, h)}%` }}
                        />
                      </div>
                      <span className="text-[9px] text-surface-300 truncate w-full text-center">
                        {formatDay(d.day).split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-surface-800 bg-surface-900/70 p-5">
              <h3 className="text-sm font-semibold mb-4">Répartition loaders</h3>
              {Object.keys(stats.instances.byLoader).length === 0 ? (
                <p className="text-sm text-surface-300">Aucune instance</p>
              ) : (
                <div className="space-y-3.5">
                  {Object.entries(stats.instances.byLoader)
                    .sort((a, b) => b[1] - a[1])
                    .map(([loader, count]) => {
                      const pct = stats.instances.total
                        ? Math.round((count / stats.instances.total) * 100)
                        : 0;
                      return (
                        <div key={loader}>
                          <div className="flex justify-between text-sm mb-1.5">
                            <span>{LOADER_LABELS[loader] || loader}</span>
                            <span className="text-surface-300 tabular-nums text-xs">{count} · {pct}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-surface-800 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-brand-700 to-brand-400 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}

              <div className="mt-6 pt-4 border-t border-surface-800 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-surface-300">Mods obligatoires</span>
                  <span className="tabular-nums font-medium">{stats.content.modsRequired}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-surface-300">Mods optionnels</span>
                  <span className="tabular-nums font-medium">{stats.content.modsOptional}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-surface-300">Mods désactivés</span>
                  <span className="tabular-nums font-medium">{modsDisabled}</span>
                </div>
              </div>
            </div>
          </section>

          <p className="text-center text-sm text-surface-300">
            <Link to="/" className="text-brand-400 hover:text-brand-300">
              ← Retour à l’accueil
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
