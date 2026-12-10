import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type DashboardStats } from '../api';
import { useInstances } from '../context/InstancesContext';

const LOADER_LABELS: Record<string, string> = {
  vanilla: 'Vanilla',
  fabric: 'Fabric',
  forge: 'Forge',
  neoforge: 'NeoForge',
  quilt: 'Quilt',
};

function QuickStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-surface-800 bg-surface-900/80 p-5">
      <p className="text-[11px] uppercase tracking-[0.08em] text-surface-300">{label}</p>
      <p className="text-3xl font-semibold mt-2 tabular-nums tracking-tight text-surface-50">
        {value}
      </p>
      {hint && <p className="text-xs text-surface-300 mt-1.5">{hint}</p>}
    </div>
  );
}

export default function DashboardPage() {
  const { instances, refresh } = useInstances();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([refresh(), api.getDashboardStats()])
      .then(([, dash]) => setStats(dash))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [refresh]);

  if (loading) {
    return (
      <div className="p-8 lg:p-10 flex items-center justify-center min-h-[50vh]">
        <div className="text-surface-300 animate-pulse">Chargement...</div>
      </div>
    );
  }

  const onlineTotal = (stats?.players.onlineLauncher || 0) + (stats?.players.onlineInGame || 0);

  return (
    <div className="p-6 lg:p-10 max-w-5xl mx-auto">
      <header className="mb-10">
        <p className="text-xs uppercase tracking-[0.14em] text-brand-400/90 mb-2">Accueil</p>
        <h2 className="text-3xl font-semibold tracking-tight">LazyCity</h2>
        <p className="text-surface-300 mt-1.5 text-sm">
          Vue d’ensemble du launcher
        </p>
      </header>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm">
          {error}
        </div>
      )}

      {/* KPIs essentiels */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-10">
        <QuickStat
          label="Joueurs en ligne"
          value={onlineTotal}
          hint={
            stats
              ? `${stats.players.onlineLauncher} launcher · ${stats.players.onlineInGame} en jeu`
              : undefined
          }
        />
        <QuickStat
          label="Connexions aujourd’hui"
          value={stats?.activity.connectionsToday ?? 0}
          hint={`${stats?.activity.uniquePlayersToday ?? 0} uniques`}
        />
        <QuickStat
          label="Instances"
          value={stats?.instances.total ?? instances.length}
          hint={
            stats
              ? `${stats.instances.withServer} avec serveur`
              : undefined
          }
        />
        <QuickStat
          label="Mods"
          value={stats?.content.mods ?? 0}
          hint={
            stats
              ? `${stats.content.modsEnabled} actifs`
              : undefined
          }
        />
      </section>

      {/* Actions rapides */}
      <section className="mb-10">
        <h3 className="text-sm font-semibold text-surface-100 mb-3">Actions rapides</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Link
            to="/instance/new"
            className="rounded-2xl border border-brand-600/40 bg-brand-600/10 hover:bg-brand-600/20 px-5 py-4 transition-colors"
          >
            <p className="font-medium text-brand-400">Nouvelle instance</p>
            <p className="text-xs text-surface-300 mt-1">Créer un pack Minecraft</p>
          </Link>
          <Link
            to="/updates"
            className="rounded-2xl border border-surface-800 bg-surface-900/80 hover:border-surface-700 px-5 py-4 transition-colors"
          >
            <p className="font-medium text-surface-100">Mises à jour</p>
            <p className="text-xs text-surface-300 mt-1">Publier le launcher</p>
          </Link>
          <Link
            to="/stats"
            className="rounded-2xl border border-surface-800 bg-surface-900/80 hover:border-surface-700 px-5 py-4 transition-colors"
          >
            <p className="font-medium text-surface-100">Statistiques</p>
            <p className="text-xs text-surface-300 mt-1">Métriques détaillées</p>
          </Link>
          <Link
            to="/users"
            className="rounded-2xl border border-surface-800 bg-surface-900/80 hover:border-surface-700 px-5 py-4 transition-colors"
          >
            <p className="font-medium text-surface-100">Administrateurs</p>
            <p className="text-xs text-surface-300 mt-1">Gérer les comptes admin</p>
          </Link>
        </div>
      </section>

      {/* Instances */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-surface-100">Instances</h3>
          {instances.length > 0 && (
            <Link to="/instance/new" className="text-xs text-brand-400 hover:text-brand-300">
              + Ajouter
            </Link>
          )}
        </div>

        {instances.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-surface-700 bg-surface-900/40 px-6 py-12 text-center">
            <p className="text-sm text-surface-300 mb-4">Aucune instance configurée</p>
            <Link
              to="/instance/new"
              className="inline-flex bg-brand-600 hover:bg-brand-500 text-white px-4 py-2 rounded-xl text-sm font-medium transition-colors"
            >
              Créer une instance
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {instances.map(instance => (
              <Link
                key={instance.id}
                to={`/instance/${instance.id}`}
                className="flex items-center gap-3 rounded-xl border border-surface-800 bg-surface-900/70 hover:border-brand-600/40 px-4 py-3 transition-all group"
              >
                <img
                  src={instance.iconUrl || `/api/instances/${instance.id}/icon`}
                  alt=""
                  className="w-11 h-11 rounded-lg object-cover bg-surface-800 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm truncate group-hover:text-brand-400 transition-colors">
                    {instance.name}
                  </p>
                  <p className="text-[11px] text-surface-300 truncate">
                    MC {instance.minecraftVersion} · {LOADER_LABELS[instance.modLoader] || instance.modLoader}
                    {(instance.serverHost || '').trim() ? ' · Serveur' : ''}
                    {' · '}
                    {instance.mods.length} mods
                  </p>
                </div>
                <span className="text-surface-300 group-hover:text-brand-400 text-lg leading-none">›</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
