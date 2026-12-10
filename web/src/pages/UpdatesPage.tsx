import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { api, type LauncherPlatform, type LauncherRelease } from '../api';

const PLATFORM_LABELS: Record<LauncherPlatform, string> = {
  win32: 'Windows',
  linux: 'Linux',
  darwin: 'macOS',
};

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}

function detectPlatform(filename: string): LauncherPlatform | '' {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.exe') || lower.endsWith('.msi')) return 'win32';
  if (lower.endsWith('.appimage') || lower.endsWith('.deb') || lower.endsWith('.rpm')) return 'linux';
  if (lower.endsWith('.dmg') || lower.endsWith('.pkg')) return 'darwin';
  return '';
}

function suggestNextVersion(releases: LauncherRelease[]): string {
  if (releases.length === 0) return '1.0.1';
  const parts = releases[0].version.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  return parts.join('.');
}

export default function UpdatesPage() {
  const [releases, setReleases] = useState<LauncherRelease[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [busyVersion, setBusyVersion] = useState<string | null>(null);

  const [version, setVersion] = useState('');
  const [notes, setNotes] = useState('');
  const [platform, setPlatform] = useState<LauncherPlatform | ''>('');
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    const list = await api.getLauncherReleases();
    setReleases(list);
    return list;
  }

  useEffect(() => {
    refresh()
      .then(list => {
        setVersion(v => v || suggestNextVersion(list));
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const latest = releases[0] || null;
  const platformsCovered = useMemo(() => {
    if (!latest) return [];
    return latest.files.map(f => f.platform);
  }, [latest]);

  function onFileChange(f: File | null) {
    setFile(f);
    if (f) {
      const detected = detectPlatform(f.name);
      if (detected) setPlatform(detected);
    }
  }

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!file) {
      setError('Choisissez l’installateur généré par npm run dist');
      return;
    }
    if (!version.trim()) {
      setError('Indiquez le numéro de version');
      return;
    }
    if (!platform) {
      setError('Choisissez la plateforme');
      return;
    }

    setPublishing(true);
    try {
      await api.publishLauncherUpdate({
        version: version.trim(),
        notes: notes.trim(),
        platform,
        file,
      });
      setSuccess(`Version ${version.trim()} publiée pour ${PLATFORM_LABELS[platform]}`);
      setNotes('');
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      const list = await refresh();
      setVersion(suggestNextVersion(list));
      setPlatform('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPublishing(false);
    }
  }

  async function handleDelete(ver: string) {
    if (!confirm(`Supprimer la version ${ver} et son installateur ?`)) return;
    setError('');
    setSuccess('');
    setBusyVersion(ver);
    try {
      await api.deleteLauncherRelease(ver);
      setSuccess(`Version ${ver} supprimée`);
      const list = await refresh();
      setVersion(suggestNextVersion(list));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyVersion(null);
    }
  }

  if (loading) {
    return (
      <div className="p-8 lg:p-10 flex items-center justify-center min-h-[50vh]">
        <div className="text-surface-300 animate-pulse">Chargement...</div>
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-10 max-w-3xl mx-auto">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-[0.14em] text-brand-400/90 mb-2">Launcher</p>
        <h2 className="text-3xl font-semibold tracking-tight">Mises à jour</h2>
        <p className="text-surface-300 mt-1.5 text-sm">
          Publiez un installateur — les joueurs seront notifiés au prochain lancement.
        </p>
      </header>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="bg-brand-600/10 border border-brand-600/30 text-brand-400 px-4 py-3 rounded-xl mb-6 text-sm">
          {success}
        </div>
      )}

      {/* État actuel */}
      <section className="rounded-2xl border border-surface-800 bg-surface-900/80 p-5 mb-8">
        <p className="text-[11px] uppercase tracking-[0.08em] text-surface-300 mb-2">Version actuelle</p>
        {latest ? (
          <div>
            <p className="text-3xl font-semibold tabular-nums text-brand-400">{latest.version}</p>
            <p className="text-sm text-surface-300 mt-1">
              Publiée le {new Date(latest.publishedAt).toLocaleString('fr-FR')}
              {' · '}
              {platformsCovered.map(p => PLATFORM_LABELS[p]).join(', ')}
            </p>
            {latest.notes && (
              <p className="text-sm text-surface-300 mt-3 whitespace-pre-wrap border-t border-surface-800 pt-3">
                {latest.notes}
              </p>
            )}
          </div>
        ) : (
          <p className="text-surface-300 text-sm">Aucune version publiée pour l’instant.</p>
        )}
      </section>

      {/* Publier */}
      <section className="rounded-2xl border border-surface-800 bg-surface-900/80 p-5 mb-8">
        <h3 className="text-sm font-semibold text-surface-100 mb-1">Publier une mise à jour</h3>
        <ol className="text-xs text-surface-300 mb-5 space-y-1 list-decimal list-inside">
          <li>
            Montez la version dans <code className="text-surface-200">client/package.json</code>
          </li>
          <li>
            Build : <code className="text-surface-200">npm run dist --prefix client</code>
          </li>
          <li>Uploadez l’installateur ci-dessous (même numéro de version)</li>
        </ol>

        <form onSubmit={handlePublish} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-surface-300 mb-1.5 block">Version</span>
              <input
                type="text"
                value={version}
                onChange={e => setVersion(e.target.value)}
                placeholder="1.0.1"
                className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-brand-600"
                required
              />
            </label>
            <label className="block">
              <span className="text-xs text-surface-300 mb-1.5 block">Plateforme</span>
              <select
                value={platform}
                onChange={e => setPlatform(e.target.value as LauncherPlatform | '')}
                className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-brand-600"
                required
              >
                <option value="">Auto / choisir…</option>
                <option value="win32">Windows (.exe)</option>
                <option value="linux">Linux (.AppImage)</option>
                <option value="darwin">macOS (.dmg)</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-xs text-surface-300 mb-1.5 block">Notes (optionnel)</span>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              placeholder="Corrections, nouveautés…"
              className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-brand-600 resize-y"
            />
          </label>

          <label className="block">
            <span className="text-xs text-surface-300 mb-1.5 block">Installateur</span>
            <input
              ref={fileRef}
              type="file"
              accept=".exe,.msi,.AppImage,.dmg,.pkg,.deb,.rpm,.zip"
              onChange={e => onFileChange(e.target.files?.[0] || null)}
              className="w-full text-sm text-surface-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-surface-800 file:text-surface-100 file:text-sm file:font-medium hover:file:bg-surface-700"
            />
            {file && (
              <p className="text-xs text-surface-300 mt-2">
                {file.name} · {formatSize(file.size)}
                {platform ? ` · ${PLATFORM_LABELS[platform]}` : ''}
              </p>
            )}
          </label>

          <button
            type="submit"
            disabled={publishing || !file}
            className="w-full sm:w-auto bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-medium transition-colors"
          >
            {publishing ? 'Publication…' : 'Publier la mise à jour'}
          </button>
        </form>
      </section>

      {/* Historique */}
      <section>
        <h3 className="text-sm font-semibold text-surface-100 mb-3">Historique</h3>
        {releases.length === 0 ? (
          <p className="text-sm text-surface-300">Aucune release.</p>
        ) : (
          <div className="space-y-2">
            {releases.map(rel => (
              <div
                key={rel.version}
                className="rounded-xl border border-surface-800 bg-surface-900/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold tabular-nums">{rel.version}</span>
                    {rel === latest && (
                      <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-brand-600/20 text-brand-400">
                        latest
                      </span>
                    )}
                    <span className="text-xs text-surface-300">
                      {rel.files.map(f => PLATFORM_LABELS[f.platform]).join(' · ')}
                    </span>
                  </div>
                  <p className="text-xs text-surface-300 mt-0.5">
                    {new Date(rel.publishedAt).toLocaleString('fr-FR')}
                    {' · '}
                    {rel.files.map(f => formatSize(f.size)).join(' / ')}
                  </p>
                  {rel.notes && (
                    <p className="text-xs text-surface-300/90 mt-1 line-clamp-2 whitespace-pre-wrap">
                      {rel.notes}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(rel.version)}
                  disabled={busyVersion === rel.version}
                  className="shrink-0 text-xs text-surface-300 hover:text-red-400 transition-colors disabled:opacity-50"
                >
                  {busyVersion === rel.version ? '…' : 'Supprimer'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
