import { useState, useEffect, useRef, FormEvent, ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type MinecraftVersionInfo, type ModLoader, type ModLoaderVersion } from '../api';
import { useInstances } from '../context/InstancesContext';

const LOADERS: { value: ModLoader; label: string }[] = [
  { value: 'vanilla', label: 'Vanilla' },
  { value: 'fabric', label: 'Fabric' },
  { value: 'forge', label: 'Forge' },
  { value: 'neoforge', label: 'NeoForge' },
  { value: 'quilt', label: 'Quilt' },
];

const ICONS = [
  { key: 'grass', label: '🌿' },
  { key: 'diamond', label: '💎' },
  { key: 'nether', label: '🔥' },
  { key: 'end', label: '🌌' },
  { key: 'redstone', label: '⚡' },
];

export default function CreateInstancePage() {
  const navigate = useNavigate();
  const { refresh } = useInstances();
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [minecraftVersion, setMinecraftVersion] = useState('');
  const [modLoader, setModLoader] = useState<ModLoader>('neoforge');
  const [modLoaderVersion, setModLoaderVersion] = useState('');
  const [minRam, setMinRam] = useState(2048);
  const [maxRam, setMaxRam] = useState(4096);
  const [javaVersion, setJavaVersion] = useState('21');
  const [serverHost, setServerHost] = useState('');
  const [serverPort, setServerPort] = useState(25565);
  const [icon, setIcon] = useState('grass');
  const [customImage, setCustomImage] = useState<File | null>(null);
  const [customPreview, setCustomPreview] = useState<string | null>(null);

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
    api.getLoaderVersions(modLoader, minecraftVersion).then(versions => {
      setLoaderVersions(versions);
      const stable = versions.find(v => v.stable);
      setModLoaderVersion(stable?.version || versions[0]?.version || '');
    });
  }, [modLoader, minecraftVersion]);

  useEffect(() => {
    return () => {
      if (customPreview) URL.revokeObjectURL(customPreview);
    };
  }, [customPreview]);

  function handleImageChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (customPreview) URL.revokeObjectURL(customPreview);
    setCustomImage(file);
    setCustomPreview(URL.createObjectURL(file));
  }

  function clearCustomImage() {
    if (customPreview) URL.revokeObjectURL(customPreview);
    setCustomImage(null);
    setCustomPreview(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
  }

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
        javaVersion,
        minRam,
        maxRam,
        serverHost: serverHost.trim(),
        serverPort: serverPort || 25565,
        icon,
      });

      if (customImage) {
        await api.uploadInstanceIcon(instance.id, customImage);
      }

      await refresh();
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
            <label className="block text-sm font-medium text-surface-300 mb-1.5">Image de l'instance</label>
            <div className="flex items-start gap-4">
              <div className="w-20 h-20 rounded-xl bg-surface-800 border border-surface-700 overflow-hidden flex items-center justify-center shrink-0">
                {customPreview ? (
                  <img src={customPreview} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-3xl">{ICONS.find(i => i.key === icon)?.label ?? '🌿'}</span>
                )}
              </div>

              <div className="flex-1 space-y-3">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleImageChange}
                  className="hidden"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="bg-surface-800 hover:bg-surface-700 border border-surface-700 text-sm px-3 py-1.5 rounded-lg transition-colors"
                  >
                    {customImage ? 'Changer l\'image' : 'Uploader une image'}
                  </button>
                  {customImage && (
                    <button
                      type="button"
                      onClick={clearCustomImage}
                      className="text-sm text-surface-300 hover:text-red-400 px-3 py-1.5 transition-colors"
                    >
                      Retirer
                    </button>
                  )}
                </div>

                {!customImage && (
                  <div className="flex gap-2">
                    {ICONS.map(i => (
                      <button
                        key={i.key}
                        type="button"
                        onClick={() => setIcon(i.key)}
                        className={`w-10 h-10 rounded-lg border text-lg transition-colors ${
                          icon === i.key ? 'border-brand-500 bg-brand-600/20' : 'border-surface-700 hover:border-surface-500'
                        }`}
                      >
                        {i.label}
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-xs text-surface-300">
                  PNG, JPG, WebP ou GIF — max 5 Mo. Sans image, une icône par défaut est utilisée.
                </p>
              </div>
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

          {modLoader !== 'vanilla' && (
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Version du loader *</label>
              <select
                value={modLoaderVersion}
                onChange={e => setModLoaderVersion(e.target.value)}
                required
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              >
                <option value="">Sélectionner...</option>
                {loaderVersions.map(v => (
                  <option key={v.version} value={v.version}>
                    {v.version} {v.stable ? '(stable)' : ''}
                  </option>
                ))}
              </select>
              {loaderVersions.length === 0 && (
                <p className="text-xs text-amber-400 mt-1.5">
                  Aucune version trouvée pour ce loader / cette version Minecraft.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="bg-surface-900 border border-surface-800 rounded-xl p-6 space-y-4">
          <h3 className="font-semibold text-brand-400">Serveur Minecraft</h3>
          <p className="text-xs text-surface-300">
            Optionnel. Le launcher affichera l&apos;état du serveur et s&apos;y connectera automatiquement au lancement.
          </p>
          <div className="grid grid-cols-3 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Adresse (IP ou domaine)</label>
              <input
                type="text"
                value={serverHost}
                onChange={e => setServerHost(e.target.value)}
                placeholder="play.exemple.com"
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Port</label>
              <input
                type="number"
                value={serverPort}
                onChange={e => setServerPort(parseInt(e.target.value) || 25565)}
                min={1}
                max={65535}
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              />
            </div>
          </div>
        </div>

        <div className="bg-surface-900 border border-surface-800 rounded-xl p-6 space-y-4">
          <h3 className="font-semibold text-brand-400">Java & Mémoire</h3>
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-1.5">Version Java</label>
            <select
              value={javaVersion}
              onChange={e => setJavaVersion(e.target.value)}
              className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
            >
              <option value="8">Java 8</option>
              <option value="17">Java 17</option>
              <option value="21">Java 21</option>
              <option value="22">Java 22</option>
              <option value="23">Java 23</option>
            </select>
            <p className="text-xs text-surface-300 mt-1.5">MC 1.17–1.20.4 → 17 · 1.20.5+ → 21</p>
          </div>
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
