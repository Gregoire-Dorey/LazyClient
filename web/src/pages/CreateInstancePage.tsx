import { useState, useEffect, FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type MinecraftVersionInfo, type ModLoader, type ModLoaderVersion } from '../api';

const LOADERS: { value: ModLoader; label: string }[] = [
  { value: 'vanilla', label: 'Vanilla' },
  { value: 'fabric', label: 'Fabric' },
  { value: 'forge', label: 'Forge' },
  { value: 'neoforge', label: 'NeoForge' },
  { value: 'quilt', label: 'Quilt' },
];

const ICONS = ['grass', 'diamond', 'nether', 'end', 'redstone'];

export default function CreateInstancePage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [minecraftVersion, setMinecraftVersion] = useState('');
  const [modLoader, setModLoader] = useState<ModLoader>('neoforge');
  const [modLoaderVersion, setModLoaderVersion] = useState('');
  const [minRam, setMinRam] = useState(2048);
  const [maxRam, setMaxRam] = useState(4096);
  const [icon, setIcon] = useState('grass');

  const [mcVersions, setMcVersions] = useState<MinecraftVersionInfo[]>([]);
  const [loaderVersions, setLoaderVersions] = useState<ModLoaderVersion[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getMinecraftVersions().then(versions => {
      const releases = versions.filter(v => v.type === 'release');
      setMcVersions(releases);
      if (releases.length > 0) setMinecraftVersion(releases[0].id);
    });
  }, []);

  useEffect(() => {
    if (modLoader === 'vanilla' || !minecraftVersion) {
      setLoaderVersions([]);
      return;
    }
    api.getLoaderVersions(modLoader, minecraftVersion).then(setLoaderVersions);
  }, [modLoader, minecraftVersion]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const instance = await api.createInstance({
        name,
        description,
        minecraftVersion,
        modLoader,
        modLoaderVersion: modLoader === 'vanilla' ? '' : modLoaderVersion,
        minRam,
        maxRam,
        icon,
      });
      navigate(`/instance/${instance.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="p-8 max-w-2xl">
      <h2 className="text-2xl font-bold mb-1">Nouvelle instance</h2>
      <p className="text-surface-300 mb-8">Configurez une nouvelle instance Minecraft</p>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-lg mb-6">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-surface-900 border border-surface-800 rounded-xl p-6 space-y-4">
          <h3 className="font-semibold text-brand-400">Informations générales</h3>

          <div>
            <label className="block text-sm font-medium text-surface-300 mb-1.5">Nom *</label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              placeholder="Mon serveur LazyCity"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-surface-300 mb-1.5">Description</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={2}
              className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50 resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-surface-300 mb-1.5">Icône</label>
            <div className="flex gap-2">
              {ICONS.map(i => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setIcon(i)}
                  className={`w-10 h-10 rounded-lg border text-lg transition-colors ${
                    icon === i ? 'border-brand-500 bg-brand-600/20' : 'border-surface-700 hover:border-surface-500'
                  }`}
                >
                  {i === 'grass' ? '🌿' : i === 'diamond' ? '💎' : i === 'nether' ? '🔥' : i === 'end' ? '🌌' : '⚡'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-surface-900 border border-surface-800 rounded-xl p-6 space-y-4">
          <h3 className="font-semibold text-brand-400">Version & Mod Loader</h3>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Version Minecraft *</label>
              <select
                value={minecraftVersion}
                onChange={e => setMinecraftVersion(e.target.value)}
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              >
                {mcVersions.map(v => (
                  <option key={v.id} value={v.id}>{v.id}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Mod Loader *</label>
              <select
                value={modLoader}
                onChange={e => setModLoader(e.target.value as ModLoader)}
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              >
                {LOADERS.map(l => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </div>
          </div>

          {modLoader !== 'vanilla' && loaderVersions.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Version du loader</label>
              <select
                value={modLoaderVersion}
                onChange={e => setModLoaderVersion(e.target.value)}
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              >
                <option value="">Sélectionner...</option>
                {loaderVersions.map(v => (
                  <option key={v.version} value={v.version}>
                    {v.version} {v.stable ? '(stable)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="bg-surface-900 border border-surface-800 rounded-xl p-6 space-y-4">
          <h3 className="font-semibold text-brand-400">Mémoire (RAM)</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Min (Mo)</label>
              <input
                type="number"
                value={minRam}
                onChange={e => setMinRam(parseInt(e.target.value))}
                min={512}
                step={256}
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Max (Mo)</label>
              <input
                type="number"
                value={maxRam}
                onChange={e => setMaxRam(parseInt(e.target.value))}
                min={1024}
                step={256}
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              />
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={submitting || !name}
            className="bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors"
          >
            {submitting ? 'Création...' : 'Créer l\'instance'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-6 py-2.5 rounded-lg text-sm font-medium text-surface-300 hover:text-surface-100 transition-colors"
          >
            Annuler
          </button>
        </div>
      </form>
    </div>
  );
}
