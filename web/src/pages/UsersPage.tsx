import { FormEvent, useEffect, useState } from 'react';
import { api, type AdminUser } from '../api';
import { useAuth } from '../context/AuthContext';

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [creating, setCreating] = useState(false);

  const [passwordEdits, setPasswordEdits] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function refresh() {
    const list = await api.getUsers();
    setUsers(list);
  }

  useEffect(() => {
    refresh()
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setCreating(true);
    try {
      await api.createUser(newUsername, newPassword);
      setNewUsername('');
      setNewPassword('');
      setSuccess('Administrateur créé');
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function handleChangePassword(id: string) {
    const password = passwordEdits[id]?.trim();
    if (!password) {
      setError('Nouveau mot de passe requis');
      return;
    }

    setError('');
    setSuccess('');
    setBusyId(id);
    try {
      await api.updateUserPassword(id, password);
      setPasswordEdits(prev => ({ ...prev, [id]: '' }));
      setSuccess('Mot de passe mis à jour');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(user: AdminUser) {
    if (user.id === currentUser?.id) {
      setError('Vous ne pouvez pas supprimer votre propre compte');
      return;
    }
    if (!confirm(`Supprimer l'administrateur "${user.username}" ?`)) return;

    setError('');
    setSuccess('');
    setBusyId(user.id);
    try {
      await api.deleteUser(user.id);
      setSuccess('Administrateur supprimé');
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return <div className="p-8 text-surface-300">Chargement...</div>;
  }

  return (
    <div className="p-8 max-w-3xl">
      <div className="mb-8">
        <h2 className="text-2xl font-bold">Administrateurs</h2>
        <p className="text-surface-300 mt-1">
          Comptes autorisés à gérer le launcher depuis le panneau web
        </p>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-lg mb-6">
          {error}
        </div>
      )}
      {success && (
        <div className="bg-brand-600/10 border border-brand-600/30 text-brand-400 px-4 py-3 rounded-lg mb-6">
          {success}
        </div>
      )}

      <form onSubmit={handleCreate} className="bg-surface-900 border border-surface-800 rounded-xl p-6 mb-8 space-y-4">
        <h3 className="font-semibold text-brand-400">Nouvel administrateur</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-1.5">Nom d'utilisateur</label>
            <input
              type="text"
              value={newUsername}
              onChange={e => setNewUsername(e.target.value)}
              minLength={3}
              required
              className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-1.5">Mot de passe</label>
            <input
              type="password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              minLength={4}
              required
              className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={creating}
          className="bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          {creating ? 'Création...' : '+ Créer'}
        </button>
      </form>

      <div className="space-y-3">
        {users.map(user => {
          const isSelf = user.id === currentUser?.id;
          const isBusy = busyId === user.id;
          return (
            <div
              key={user.id || user.username}
              className="bg-surface-900 border border-surface-800 rounded-xl p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold">{user.username}</h3>
                    {isSelf && (
                      <span className="text-xs bg-brand-600/20 text-brand-400 px-2 py-0.5 rounded">
                        Vous
                      </span>
                    )}
                  </div>
                  {user.createdAt && (
                    <p className="text-xs text-surface-300 mt-1">
                      Créé le {new Date(user.createdAt).toLocaleString('fr-FR')}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isSelf || isBusy || users.length <= 1}
                  onClick={() => handleDelete(user)}
                  className="text-sm text-surface-300 hover:text-red-400 disabled:opacity-40 disabled:hover:text-surface-300 transition-colors"
                >
                  Supprimer
                </button>
              </div>

              <div className="flex flex-wrap gap-2 items-end">
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs text-surface-300 mb-1">Nouveau mot de passe</label>
                  <input
                    type="password"
                    value={passwordEdits[user.id] || ''}
                    onChange={e => setPasswordEdits(prev => ({ ...prev, [user.id]: e.target.value }))}
                    className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                    placeholder="••••••••"
                  />
                </div>
                <button
                  type="button"
                  disabled={isBusy || !(passwordEdits[user.id] || '').trim()}
                  onClick={() => handleChangePassword(user.id)}
                  className="bg-surface-800 hover:bg-surface-700 border border-surface-700 disabled:opacity-50 text-sm px-3 py-2 rounded-lg transition-colors"
                >
                  {isBusy ? '...' : 'Changer'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
