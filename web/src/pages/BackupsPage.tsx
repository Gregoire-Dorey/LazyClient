import { useEffect, useState } from 'react';
import { api, type BackupInfo } from '../api';

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}

export default function BackupsPage() {
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function refresh() {
    setBackups(await api.listBackups());
  }

  useEffect(() => {
    refresh().catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  async function handleCreate() {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.createBackup();
      setSuccess('Sauvegarde créée');
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload(b: BackupInfo) {
    try {
      const token = localStorage.getItem('lazycity_token');
      const res = await fetch(api.downloadBackupUrl(b.id), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Téléchargement échoué');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = b.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleRestore(b: BackupInfo) {
    if (!confirm(`Restaurer ${b.filename} ? Une sauvegarde de sécurité sera tentée avant.`)) return;
    setBusy(true);
    setError('');
    try {
      await api.restoreBackup(b.id);
      setSuccess('Restauration terminée — redémarre le serveur si besoin');
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="p-8 text-surface-300">Chargement...</div>;

  return (
    <div className="p-6 lg:p-10 max-w-3xl mx-auto">
      <header className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.14em] text-brand-400/90 mb-2">Ops</p>
          <h2 className="text-3xl font-semibold tracking-tight">Sauvegardes</h2>
          <p className="text-surface-300 mt-1.5 text-sm">Snapshot de data/ (DB, mods, branding, updates…)</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={handleCreate}
          className="bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-sm font-medium"
        >
          {busy ? '…' : 'Créer une sauvegarde'}
        </button>
      </header>

      {error && <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm">{error}</div>}
      {success && <div className="bg-brand-600/10 border border-brand-600/30 text-brand-400 px-4 py-3 rounded-xl mb-6 text-sm">{success}</div>}

      <div className="space-y-2">
        {backups.length === 0 && <p className="text-sm text-surface-300">Aucune sauvegarde.</p>}
        {backups.map(b => (
          <div key={b.id} className="rounded-xl border border-surface-800 bg-surface-900/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-sm truncate">{b.filename}</p>
              <p className="text-xs text-surface-300">
                {new Date(b.createdAt).toLocaleString('fr-FR')} · {formatSize(b.size)}
              </p>
            </div>
            <div className="flex gap-2 text-xs">
              <button type="button" onClick={() => handleDownload(b)} className="text-brand-400 hover:text-brand-300">Télécharger</button>
              <button type="button" disabled={busy} onClick={() => handleRestore(b)} className="text-surface-300 hover:text-brand-400 disabled:opacity-50">Restaurer</button>
              <button
                type="button"
                onClick={async () => {
                  if (!confirm('Supprimer cette sauvegarde ?')) return;
                  await api.deleteBackup(b.id);
                  await refresh();
                }}
                className="text-surface-300 hover:text-red-400"
              >
                Supprimer
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
