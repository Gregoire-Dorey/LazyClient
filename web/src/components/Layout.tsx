import { Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { username, logout } = useAuth();
  const location = useLocation();

  return (
    <div className="min-h-screen flex">
      <aside className="w-64 bg-surface-900 border-r border-surface-800 flex flex-col">
        <div className="p-6 border-b border-surface-800">
          <h1 className="text-xl font-bold text-brand-400">LazyCity</h1>
          <p className="text-xs text-surface-300 mt-1">Launcher Manager</p>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          <Link
            to="/"
            className={`block px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              location.pathname === '/'
                ? 'bg-brand-600/20 text-brand-400'
                : 'text-surface-300 hover:bg-surface-800 hover:text-surface-100'
            }`}
          >
            Instances
          </Link>
          <Link
            to="/instance/new"
            className={`block px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              location.pathname === '/instance/new'
                ? 'bg-brand-600/20 text-brand-400'
                : 'text-surface-300 hover:bg-surface-800 hover:text-surface-100'
            }`}
          >
            + Nouvelle instance
          </Link>
        </nav>

        <div className="p-4 border-t border-surface-800">
          <div className="flex items-center justify-between">
            <span className="text-sm text-surface-300">{username}</span>
            <button
              onClick={logout}
              className="text-xs text-surface-300 hover:text-red-400 transition-colors"
            >
              Déconnexion
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
