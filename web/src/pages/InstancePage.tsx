import { useState, useEffect, useRef, FormEvent, ChangeEvent } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api, type Instance } from '../api';

const LOADER_LABELS: Record<string, string> = {
  vanilla: 'Vanilla', fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt',
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export default function InstancePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const iconInputRef = useRef<HTMLInputElement>(null);

  const [instance, setInstance] = useState<Instance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'mods' | 'settings'>('mods');
  const [uploading, setUploading] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editMinRam, setEditMinRam] = useState(2048);
  const [editMaxRam, setEditMaxRam] = useState(4096);
  const [editJvmArgs, setEditJvmArgs] = useState('');

  useEffect(() => {
    if (!id) return;
    api.getInstance(id)
      .then(inst => {
        setInstance(inst);
        setEditName(inst.name);
        setEditDescription(inst.description);
        setEditMinRam(inst.minRam);
        setEditMaxRam(inst.maxRam);
        setEditJvmArgs(inst.jvmArgs);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !id) return;

    setUploading(true);
    setError('');
    try {
      await api.uploadMod(id, file);
      const updated = await api.getInstance(id);
      setInstance(updated);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleUploadIcon(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !id) return;

    setUploadingIcon(true);
    setError('');
    try {
      const updated = await api.uploadInstanceIcon(id, file);
      setInstance(updated);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploadingIcon(false);
      if (iconInputRef.current) iconInputRef.current.value = '';
    }
  }

  async function handleToggleMod(modId: string, enabled: boolean) {
    if (!id) return;
    try {
      await api.toggleMod(id, modId, enabled);
      const updated = await api.getInstance(id);
      setInstance(updated);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleDeleteMod(modId: string) {
    if (!id || !confirm('Supprimer ce mod ?')) return;
    try {
      await api.deleteMod(id, modId);
      const updated = await api.getInstance(id);
      setInstance(updated);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!id) return;

    setSaving(true);
    setError('');
    try {
      const updated = await api.updateInstance(id, {
        name: editName,
        description: editDescription,
        minRam: editMinRam,
        maxRam: editMaxRam,
        jvmArgs: editJvmArgs,
      });
      setInstance(updated);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteInstance() {
    if (!id || !confirm('Supprimer cette instance et tous ses mods ?')) return;
    try {
      await api.deleteInstance(id);
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (loading) {
    return <div className="p-8 text-surface-300">Chargement...</div>;
  }

  if (!instance) {
    return (
      <div className="p-8">
        <p className="text-red-400">Instance introuvable</p>
        <Link to="/" className="text-brand-400 mt-4 inline-block">Retour</Link>
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="mb-6">
        <Link to="/" className="text-sm text-surface-300 hover:text-brand-400 transition-colors">
          ← Retour aux instances
        </Link>
      </div>

      <div className="flex items-start justify-between mb-8">
        <div className="flex items-start gap-4">
          <img
            src={instance.iconUrl || `/api/instances/${instance.id}/icon`}
            alt=""
            className="w-16 h-16 rounded-lg object-cover bg-surface-800 border border-surface-700"
          />
          <div>
            <h2 className="text-2xl font-bold">{instance.name}</h2>
            <p className="text-surface-300 mt-1">
              Minecraft {instance.minecraftVersion} · {LOADER_LABELS[instance.modLoader]}
              {instance.modLoaderVersion && ` ${instance.modLoaderVersion}`}
            </p>
            <div className="mt-3">
              <input
                ref={iconInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadIcon}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => iconInputRef.current?.click()}
                disabled={uploadingIcon}
                className="text-sm text-brand-400 hover:text-brand-300 disabled:opacity-50"
              >
                {uploadingIcon ? 'Upload...' : 'Changer l\'icône'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-lg mb-6">
          {error}
        </div>
      )}

      <div className="flex gap-1 mb-6 border-b border-surface-800">
        {(['mods', 'settings'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
              tab === t
                ? 'border-brand-500 text-brand-400'
                : 'border-transparent text-surface-300 hover:text-surface-100'
            }`}
          >
            {t === 'mods' ? `Mods (${instance.mods.length})` : 'Paramètres'}
          </button>
        ))}
      </div>

      {tab === 'mods' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-surface-300">
              {instance.mods.filter(m => m.enabled).length} mod(s) actif(s) sur {instance.mods.length}
            </p>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".jar"
                onChange={handleUpload}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                {uploading ? 'Upload...' : '+ Ajouter un mod'}
              </button>
            </div>
          </div>

          {instance.mods.length === 0 ? (
            <div className="text-center py-12 bg-surface-900 border border-surface-800 rounded-xl">
              <p className="text-surface-300">Aucun mod installé</p>
              <p className="text-xs text-surface-300 mt-1">Glissez un fichier .jar ou cliquez sur "Ajouter un mod"</p>
            </div>
          ) : (
            <div className="space-y-2">
              {instance.mods.map(mod => (
                <div
                  key={mod.id}
                  className={`flex items-center gap-4 bg-surface-900 border rounded-lg px-4 py-3 ${
                    mod.enabled ? 'border-surface-800' : 'border-surface-800/50 opacity-60'
                  }`}
                >
                  <button
                    onClick={() => handleToggleMod(mod.id, !mod.enabled)}
                    className={`w-10 h-5 rounded-full transition-colors relative ${
                      mod.enabled ? 'bg-brand-600' : 'bg-surface-700'
                    }`}
                  >
                    <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      mod.enabled ? 'left-5' : 'left-0.5'
                    }`} />
                  </button>

                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{mod.displayName}</p>
                    <p className="text-xs text-surface-300">{mod.filename} · {formatSize(mod.size)}</p>
                  </div>

                  <button
                    onClick={() => handleDeleteMod(mod.id)}
                    className="text-surface-300 hover:text-red-400 transition-colors text-sm"
                  >
                    Supprimer
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="max-w-xl space-y-6">
          <div className="bg-surface-900 border border-surface-800 rounded-xl p-6 space-y-4">
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Nom</label>
              <input
                type="text"
                value={editName}
                onChange={e => setEditName(e.target.value)}
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Description</label>
              <textarea
                value={editDescription}
                onChange={e => setEditDescription(e.target.value)}
                rows={2}
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50 resize-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-surface-300 mb-1.5">RAM Min (Mo)</label>
                <input
                  type="number"
                  value={editMinRam}
                  onChange={e => setEditMinRam(parseInt(e.target.value))}
                  className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-surface-300 mb-1.5">RAM Max (Mo)</label>
                <input
                  type="number"
                  value={editMaxRam}
                  onChange={e => setEditMaxRam(parseInt(e.target.value))}
                  className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Arguments JVM</label>
              <textarea
                value={editJvmArgs}
                onChange={e => setEditJvmArgs(e.target.value)}
                rows={2}
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500/50 resize-none"
                placeholder="-XX:+UseG1GC ..."
              />
            </div>
          </div>

          <div className="flex gap-3">
            <button
              type="submit"
              disabled={saving}
              className="bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors"
            >
              {saving ? 'Sauvegarde...' : 'Sauvegarder'}
            </button>
          </div>

          <div className="border-t border-surface-800 pt-6">
            <h3 className="text-red-400 font-medium mb-2">Zone dangereuse</h3>
            <button
              type="button"
              onClick={handleDeleteInstance}
              className="bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-600/30 px-4 py-2 rounded-lg text-sm transition-colors"
            >
              Supprimer l'instance
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
