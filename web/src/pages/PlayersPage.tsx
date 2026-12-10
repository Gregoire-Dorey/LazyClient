import { useEffect, useState } from 'react';
import { api, type PlayerProfile } from '../api';

const PRESENCE: Record<string, string> = {
  offline: 'Hors ligne',
  launcher: 'Launcher',
  in_game: 'En jeu',
};

export default function PlayersPage() {
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  async function refresh() {
    setPlayers(await api.getPlayers());
  }

  useEffect(() => {
    refresh().catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const filtered = players.filter(p =>
    !q.trim() || p.username.toLowerCase().includes(q.trim().toLowerCase())
  );

  async function toggleBan(p: PlayerProfile) {
    setBusy(p.uuid);
    setError('');
    try {
      if (p.banned) await api.unbanPlayer(p.uuid);
      else await api.banPlayer(p.uuid);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <div className="p-8 text-surface-300">Chargement...</div>;

  return (
    <div className="p-6 lg:p-10 max-w-4xl mx-auto">
      <header className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.14em] text-brand-400/90 mb-2">Communauté</p>
          <h2 className="text-3xl font-semibold tracking-tight">Joueurs</h2>
          <p className="text-surface-300 mt-1.5 text-sm">{players.length} comptes · présence temps réel</p>
        </div>
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Rechercher…"
          className="bg-surface-900 border border-surface-700 rounded-xl px-3 py-2 text-sm w-full sm:w-56"
        />
      </header>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm">{error}</div>
      )}

      <div className="space-y-2">
        {filtered.length === 0 && <p className="text-sm text-surface-300">Aucun joueur.</p>}
        {filtered.map(p => (
          <div key={p.uuid} className="flex items-center gap-3 rounded-xl border border-surface-800 bg-surface-900/70 px-4 py-3">
            <img src={p.skinUrl} alt="" className="w-10 h-10 rounded-lg bg-surface-800" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-medium truncate">{p.username}</span>
                {p.banned && <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-red-500/20 text-red-400">banni</span>}
              </div>
              <p className="text-xs text-surface-300">
                {PRESENCE[p.presence] || p.presence}
                {p.lastSeenAt ? ` · vu ${new Date(p.lastSeenAt).toLocaleString('fr-FR')}` : ''}
              </p>
            </div>
            <button
              type="button"
              disabled={busy === p.uuid}
              onClick={() => toggleBan(p)}
              className={`text-xs px-3 py-1.5 rounded-lg border transition-colors disabled:opacity-50 ${
                p.banned
                  ? 'border-brand-600/40 text-brand-400 hover:bg-brand-600/10'
                  : 'border-red-500/30 text-red-400 hover:bg-red-500/10'
              }`}
            >
              {busy === p.uuid ? '…' : p.banned ? 'Débannir' : 'Bannir'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
