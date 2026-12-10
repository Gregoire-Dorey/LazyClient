import { useEffect, useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useInstances } from '../context/InstancesContext';

const LOADER_SHORT: Record<string, string> = {
  vanilla: 'Van',
  fabric: 'Fab',
  forge: 'Forge',
  neoforge: 'Neo',
  quilt: 'Quilt',
};

function navClass(active: boolean) {
  return `block px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
    active
      ? 'bg-brand-600/20 text-brand-400'
      : 'text-surface-300 hover:bg-surface-800/80 hover:text-surface-100'
  }`;
}

export default function Layout() {
  const { username, logout } = useAuth();
  const { instances } = useInstances();
  const location = useLocation();
  const onInstanceRoute = location.pathname.startsWith('/instance');
  const [instancesOpen, setInstancesOpen] = useState(onInstanceRoute);

  useEffect(() => {
    if (onInstanceRoute) setInstancesOpen(true);
  }, [onInstanceRoute]);

  return (
    <div className="min-h-screen flex bg-surface-950">
      <aside className="w-72 shrink-0 bg-surface-900/95 border-r border-surface-800 flex flex-col backdrop-blur">
        <div className="px-5 py-5 border-b border-surface-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-lg shadow-brand-600/20 flex items-center justify-center text-sm font-bold text-white">
              LC
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-surface-100">LazyCity</h1>
              <p className="text-[11px] text-surface-300">Launcher Manager</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <Link to="/" className={navClass(location.pathname === '/')}>
            Accueil
          </Link>
          <Link to="/stats" className={navClass(location.pathname === '/stats')}>
            Statistiques
          </Link>
          <Link to="/players" className={navClass(location.pathname === '/players')}>
            Joueurs
          </Link>
          <Link to="/news" className={navClass(location.pathname === '/news')}>
            Annonces
          </Link>
          <Link to="/updates" className={navClass(location.pathname === '/updates')}>
            Mises à jour
          </Link>
          <Link to="/branding" className={navClass(location.pathname === '/branding')}>
            Branding
          </Link>
          <Link to="/backups" className={navClass(location.pathname === '/backups')}>
            Sauvegardes
          </Link>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setInstancesOpen(o => !o)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                onInstanceRoute
                  ? 'text-brand-400'
                  : 'text-surface-300 hover:bg-surface-800/80 hover:text-surface-100'
              }`}
            >
              <span>Instances</span>
              <span className="flex items-center gap-2">
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-surface-800 text-surface-300 tabular-nums">
                  {instances.length}
                </span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform ${instancesOpen ? 'rotate-90' : ''}`}
                  viewBox="0 0 16 16"
                  fill="currentColor"
                  aria-hidden
                >
                  <path d="M6 3.5 11 8l-5 4.5V3.5Z" />
                </svg>
              </span>
            </button>

            {instancesOpen && (
              <div className="mt-1 ml-2 pl-2 border-l border-surface-800 space-y-0.5">
                <Link
                  to="/instance/new"
                  className={navClass(location.pathname === '/instance/new')}
                >
                  + Nouvelle instance
                </Link>

                {instances.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-surface-300/80">Aucune instance</p>
                ) : (
                  instances.map(inst => {
                    const active = location.pathname === `/instance/${inst.id}`;
                    return (
                      <Link
                        key={inst.id}
                        to={`/instance/${inst.id}`}
                        title={`${inst.name} — Minecraft ${inst.minecraftVersion}`}
                        className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors ${
                          active
                            ? 'bg-brand-600/20 text-brand-400'
                            : 'text-surface-300 hover:bg-surface-800/80 hover:text-surface-100'
                        }`}
                      >
                        <img
                          src={inst.iconUrl || `/api/instances/${inst.id}/icon`}
                          alt=""
                          className="w-7 h-7 rounded-md object-cover bg-surface-800 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-[13px]">{inst.name}</div>
                          <div className="truncate text-[10px] text-surface-300/90">
                            {inst.minecraftVersion}
                            {' · '}
                            {LOADER_SHORT[inst.modLoader] || inst.modLoader}
                          </div>
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            )}
          </div>

          <div className="pt-2">
            <Link to="/users" className={navClass(location.pathname === '/users')}>
              Administrateurs
            </Link>
          </div>
        </nav>

        <div className="p-4 border-t border-surface-800">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-950/60 border border-surface-800 px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wide text-surface-300">Connecté</p>
              <p className="text-sm font-medium truncate">{username}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="shrink-0 text-xs text-surface-300 hover:text-red-400 transition-colors"
            >
              Quitter
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-auto min-w-0">
        <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_rgba(34,197,94,0.06),_transparent_50%)]">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
