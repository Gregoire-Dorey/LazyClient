import { useState, useEffect, useRef, FormEvent, ChangeEvent } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api, type ContentFile, type Instance, type ModFile, type MinecraftVersionInfo, type ModLoader, type ModLoaderVersion, type ModSearchHit, type ModVersionHit } from '../api';
import { useInstances } from '../context/InstancesContext';

const LOADER_LABELS: Record<string, string> = {
  vanilla: 'Vanilla', fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt',
};

const LOADERS: { value: ModLoader; label: string }[] = [
  { value: 'vanilla', label: 'Vanilla' },
  { value: 'fabric', label: 'Fabric' },
  { value: 'forge', label: 'Forge' },
  { value: 'neoforge', label: 'NeoForge' },
  { value: 'quilt', label: 'Quilt' },
];

type Tab = 'mods' | 'packs' | 'shaders' | 'settings';

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function ContentList({
  items,
  emptyTitle,
  emptyHint,
  uploading,
  onUploadClick,
  onToggle,
  onDelete,
  addLabel,
}: {
  items: ContentFile[];
  emptyTitle: string;
  emptyHint: string;
  uploading: boolean;
  onUploadClick: () => void;
  onToggle: (id: string, enabled: boolean) => void;
  onDelete: (id: string) => void;
  addLabel: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-surface-300">
          {items.filter(m => m.enabled).length} actif(s) sur {items.length}
        </p>
        <button
          type="button"
          onClick={onUploadClick}
          disabled={uploading}
          className="bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          {uploading ? 'Upload...' : addLabel}
        </button>
      </div>

      {items.length === 0 ? (
        <div className="text-center py-12 bg-surface-900 border border-surface-800 rounded-xl">
          <p className="text-surface-300">{emptyTitle}</p>
          <p className="text-xs text-surface-300 mt-1">{emptyHint}</p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map(item => (
            <div
              key={item.id}
              className={`flex items-center gap-4 bg-surface-900 border rounded-lg px-4 py-3 ${
                item.enabled ? 'border-surface-800' : 'border-surface-800/50 opacity-60'
              }`}
            >
              <button
                type="button"
                onClick={() => onToggle(item.id, !item.enabled)}
                className={`w-10 h-5 rounded-full transition-colors relative ${
                  item.enabled ? 'bg-brand-600' : 'bg-surface-700'
                }`}
              >
                <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                  item.enabled ? 'left-5' : 'left-0.5'
                }`} />
              </button>

              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{item.displayName}</p>
                <p className="text-xs text-surface-300">{item.filename} · {formatSize(item.size)}</p>
              </div>

              <button
                type="button"
                onClick={() => onDelete(item.id)}
                className="text-surface-300 hover:text-red-400 transition-colors text-sm"
              >
                Supprimer
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ModSection({
  title,
  hint,
  mods,
  required,
  onSetRequired,
  onToggleEnabled,
  onDelete,
}: {
  title: string;
  hint: string;
  mods: ModFile[];
  required: boolean;
  onSetRequired: (id: string, required: boolean) => void;
  onToggleEnabled: (id: string, enabled: boolean) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="bg-surface-900 border border-surface-800 rounded-xl p-5">
      <div className="mb-4">
        <h3 className="font-semibold text-brand-400">{title}</h3>
        <p className="text-xs text-surface-300 mt-1">{hint}</p>
      </div>

      {mods.length === 0 ? (
        <p className="text-sm text-surface-300 py-4 text-center">Aucun mod dans cette catégorie</p>
      ) : (
        <div className="space-y-2">
          {mods.map(mod => (
            <div
              key={mod.id}
              className={`flex items-center gap-4 border rounded-lg px-4 py-3 bg-surface-950/40 ${
                mod.enabled ? 'border-surface-800' : 'border-surface-800/50 opacity-60'
              }`}
            >
              {!required && (
                <button
                  type="button"
                  onClick={() => onToggleEnabled(mod.id, !mod.enabled)}
                  className={`w-10 h-5 rounded-full transition-colors relative shrink-0 ${
                    mod.enabled ? 'bg-brand-600' : 'bg-surface-700'
                  }`}
                  title="Activer / désactiver côté admin"
                >
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    mod.enabled ? 'left-5' : 'left-0.5'
                  }`} />
                </button>
              )}

              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{mod.displayName}</p>
                <p className="text-xs text-surface-300">{mod.filename} · {formatSize(mod.size)}</p>
              </div>

              <span className={`text-xs px-2 py-0.5 rounded shrink-0 ${
                required
                  ? 'bg-brand-600/20 text-brand-400'
                  : 'bg-surface-800 text-surface-300'
              }`}>
                {required ? 'Obligatoire' : 'Optionnel'}
              </span>

              <button
                type="button"
                onClick={() => onSetRequired(mod.id, !required)}
                className="text-xs text-surface-300 hover:text-brand-400 transition-colors shrink-0"
              >
                {required ? 'Rendre optionnel' : 'Rendre obligatoire'}
              </button>

              <button
                type="button"
                onClick={() => onDelete(mod.id)}
                className="text-surface-300 hover:text-red-400 transition-colors text-sm shrink-0"
              >
                Supprimer
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function InstancePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { refresh: refreshInstances } = useInstances();
  const modInputRef = useRef<HTMLInputElement>(null);
  const packInputRef = useRef<HTMLInputElement>(null);
  const shaderInputRef = useRef<HTMLInputElement>(null);
  const iconInputRef = useRef<HTMLInputElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const [uploadingBackground, setUploadingBackground] = useState(false);

  const [instance, setInstance] = useState<Instance | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('mods');
  const [uploading, setUploading] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadAsRequired, setUploadAsRequired] = useState(true);

  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editWhatsNew, setEditWhatsNew] = useState('');
  const [editMinRam, setEditMinRam] = useState(2048);
  const [editMaxRam, setEditMaxRam] = useState(4096);
  const [editJavaVersion, setEditJavaVersion] = useState('21');
  const [editJvmArgs, setEditJvmArgs] = useState('');
  const [editServerHost, setEditServerHost] = useState('');
  const [editServerPort, setEditServerPort] = useState(25565);
  const [editMinecraftVersion, setEditMinecraftVersion] = useState('');
  const [editModLoader, setEditModLoader] = useState<ModLoader>('neoforge');
  const [editModLoaderVersion, setEditModLoaderVersion] = useState('');

  const [mcVersions, setMcVersions] = useState<MinecraftVersionInfo[]>([]);
  const [loaderVersions, setLoaderVersions] = useState<ModLoaderVersion[]>([]);

  const [storeOpen, setStoreOpen] = useState(false);
  const [storeQuery, setStoreQuery] = useState('');
  const [storeHits, setStoreHits] = useState<ModSearchHit[]>([]);
  const [storeVersions, setStoreVersions] = useState<ModVersionHit[]>([]);
  const [storeSelected, setStoreSelected] = useState<ModSearchHit | null>(null);
  const [storeBusy, setStoreBusy] = useState(false);
  const [storeCurseforge, setStoreCurseforge] = useState(false);

  async function refresh() {
    if (!id) return;
    const updated = await api.getInstance(id);
    setInstance(updated);
  }

  useEffect(() => {
    if (!id) return;
    api.getInstance(id)
      .then(inst => {
        setInstance({
          ...inst,
          resourcePacks: inst.resourcePacks ?? [],
          shaders: inst.shaders ?? [],
        });
        setEditName(inst.name);
        setEditDescription(inst.description);
        setEditWhatsNew(inst.whatsNew || '');
        setEditMinRam(inst.minRam);
        setEditMaxRam(inst.maxRam);
        setEditJavaVersion(inst.javaVersion || '21');
        setEditJvmArgs(inst.jvmArgs);
        setEditServerHost(inst.serverHost || '');
        setEditServerPort(inst.serverPort || 25565);
        setEditMinecraftVersion(inst.minecraftVersion);
        setEditModLoader(inst.modLoader);
        setEditModLoaderVersion(inst.modLoaderVersion || '');
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    api.getMinecraftVersions().then(versions => {
      setMcVersions(versions.filter(v => v.type === 'release'));
    });
  }, []);

  useEffect(() => {
    if (editModLoader === 'vanilla' || !editMinecraftVersion) {
      setLoaderVersions([]);
      return;
    }
    api.getLoaderVersions(editModLoader, editMinecraftVersion).then(versions => {
      setLoaderVersions(versions);
      setEditModLoaderVersion(current => {
        if (current && versions.some(v => v.version === current)) return current;
        const stable = versions.find(v => v.stable);
        return stable?.version || versions[0]?.version || current || '';
      });
    });
  }, [editModLoader, editMinecraftVersion]);

  async function handleUpload(
    e: ChangeEvent<HTMLInputElement>,
    uploader: (instanceId: string, file: File) => Promise<unknown>,
    inputRef: React.RefObject<HTMLInputElement | null>
  ) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0 || !id) return;

    setUploading(true);
    setError('');
    try {
      for (const file of files) {
        await uploader(id, file);
      }
      await refresh();
    } catch (err) {
      setError((err as Error).message);
      await refresh();
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function handleUploadMod(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0 || !id) return;

    setUploading(true);
    setError('');
    try {
      for (const file of files) {
        await api.uploadMod(id, file, { required: uploadAsRequired });
      }
      await refresh();
    } catch (err) {
      setError((err as Error).message);
      await refresh();
    } finally {
      setUploading(false);
      if (modInputRef.current) modInputRef.current.value = '';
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

  async function handleRemoveIcon() {
    if (!id || !confirm('Supprimer l\'image personnalisée de cette instance ?')) return;

    setUploadingIcon(true);
    setError('');
    try {
      const updated = await api.deleteInstanceIcon(id);
      setInstance(updated);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploadingIcon(false);
    }
  }

  async function handleUploadBackground(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !id) return;
    setUploadingBackground(true);
    setError('');
    try {
      const updated = await api.uploadInstanceBackground(id, file);
      setInstance(updated);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploadingBackground(false);
      if (backgroundInputRef.current) backgroundInputRef.current.value = '';
    }
  }

  async function handleRemoveBackground() {
    if (!id || !confirm('Supprimer le fond launcher de cette instance ?')) return;
    setUploadingBackground(true);
    setError('');
    try {
      const updated = await api.deleteInstanceBackground(id);
      setInstance(updated);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploadingBackground(false);
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!id) return;

    if (editModLoader !== 'vanilla' && !editModLoaderVersion) {
      setError('Choisissez une version de mod loader');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const updated = await api.updateInstance(id, {
        name: editName,
        description: editDescription,
        whatsNew: editWhatsNew,
        minRam: editMinRam,
        maxRam: editMaxRam,
        jvmArgs: editJvmArgs,
        serverHost: editServerHost.trim(),
        serverPort: editServerPort || 25565,
        minecraftVersion: editMinecraftVersion,
        modLoader: editModLoader,
        modLoaderVersion: editModLoader === 'vanilla' ? '' : editModLoaderVersion,
        javaVersion: editJavaVersion,
      });
      setInstance(updated);
      setEditModLoaderVersion(updated.modLoaderVersion || '');
      await refreshInstances();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteInstance() {
    if (!id || !confirm('Supprimer cette instance et tous ses fichiers ?')) return;
    try {
      await api.deleteInstance(id);
      await refreshInstances();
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

  const packs = instance.resourcePacks ?? [];
  const shaders = instance.shaders ?? [];
  const mods = instance.mods ?? [];
  const requiredMods = mods.filter(m => m.required !== false);
  const optionalMods = mods.filter(m => m.required === false);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'mods', label: `Mods (${mods.length})` },
    { id: 'packs', label: `Packs (${packs.length})` },
    { id: 'shaders', label: `Shaders (${shaders.length})` },
    { id: 'settings', label: 'Paramètres' },
  ];

  return (
    <div className="p-8">
      <div className="mb-6">
        <Link to="/" className="text-sm text-surface-300 hover:text-brand-400 transition-colors">
          ← Retour aux instances
        </Link>
      </div>

      <div className="flex items-start justify-between mb-8">
        <div className="flex items-start gap-4">
          <button
            type="button"
            onClick={() => iconInputRef.current?.click()}
            disabled={uploadingIcon}
            className="relative group w-20 h-20 rounded-xl overflow-hidden bg-surface-800 border border-surface-700 shrink-0 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
            title="Changer l'image"
          >
            <img
              src={instance.iconUrl || `/api/instances/${instance.id}/icon`}
              alt=""
              className="w-full h-full object-cover"
            />
            <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-xs font-medium text-white">
              {uploadingIcon ? '...' : 'modifier'}
            </span>
          </button>
          <div>
            <h2 className="text-2xl font-bold">{instance.name}</h2>
            <p className="text-surface-300 mt-1">
              Minecraft {instance.minecraftVersion} · {LOADER_LABELS[instance.modLoader]}
              {instance.modLoaderVersion ? ` ${instance.modLoaderVersion}` : ' (version loader manquante)'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <input
                ref={iconInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleUploadIcon}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => iconInputRef.current?.click()}
                disabled={uploadingIcon}
                className="text-sm text-brand-400 hover:text-brand-300 disabled:opacity-50"
              >
                {uploadingIcon ? 'Upload...' : 'Changer l\'image'}
              </button>
              <button
                type="button"
                onClick={handleRemoveIcon}
                disabled={uploadingIcon}
                className="text-sm text-surface-300 hover:text-red-400 disabled:opacity-50"
              >
                Retirer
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
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
              tab === t.id
                ? 'border-brand-500 text-brand-400'
                : 'border-transparent text-surface-300 hover:text-surface-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <input ref={modInputRef} type="file" accept=".jar" multiple className="hidden" onChange={handleUploadMod} />
      <input ref={packInputRef} type="file" accept=".zip" multiple className="hidden"
        onChange={e => handleUpload(e, api.uploadResourcePack, packInputRef)} />
      <input ref={shaderInputRef} type="file" accept=".zip" multiple className="hidden"
        onChange={e => handleUpload(e, api.uploadShader, shaderInputRef)} />

      {tab === 'mods' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-surface-300">
              {requiredMods.length} obligatoire(s) · {optionalMods.length} optionnel(s)
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex rounded-lg border border-surface-700 overflow-hidden text-sm">
                <button
                  type="button"
                  onClick={() => setUploadAsRequired(true)}
                  className={`px-3 py-1.5 ${uploadAsRequired ? 'bg-brand-600 text-white' : 'bg-surface-800 text-surface-300'}`}
                >
                  Upload obligatoire
                </button>
                <button
                  type="button"
                  onClick={() => setUploadAsRequired(false)}
                  className={`px-3 py-1.5 ${!uploadAsRequired ? 'bg-brand-600 text-white' : 'bg-surface-800 text-surface-300'}`}
                >
                  Upload optionnel
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setStoreOpen(true);
                  setStoreSelected(null);
                  setStoreVersions([]);
                  setStoreHits([]);
                  try {
                    const providers = await api.getModProviders();
                    setStoreCurseforge(providers.curseforge);
                  } catch { /* ignore */ }
                }}
                className="bg-surface-800 hover:bg-surface-700 border border-surface-700 text-surface-100 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                Catalogue
              </button>
              <button
                type="button"
                onClick={() => modInputRef.current?.click()}
                disabled={uploading}
                className="bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                {uploading ? 'Upload...' : '+ Ajouter des mods'}
              </button>
            </div>
          </div>

          {storeOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
              <div className="w-full max-w-2xl max-h-[85vh] overflow-hidden rounded-2xl border border-surface-700 bg-surface-900 flex flex-col">
                <div className="flex items-center justify-between px-5 py-4 border-b border-surface-800">
                  <h3 className="font-semibold">Importer un mod</h3>
                  <button type="button" onClick={() => setStoreOpen(false)} className="text-surface-300 hover:text-white">Fermer</button>
                </div>
                <div className="p-4 border-b border-surface-800 space-y-2">
                  <form
                    className="flex gap-2"
                    onSubmit={async e => {
                      e.preventDefault();
                      if (!instance) return;
                      setStoreBusy(true);
                      setError('');
                      try {
                        const hits = await api.searchMods({
                          q: storeQuery,
                          minecraft: instance.minecraftVersion,
                          loader: instance.modLoader,
                          source: storeCurseforge ? 'all' : 'modrinth',
                        });
                        setStoreHits(hits);
                        setStoreSelected(null);
                        setStoreVersions([]);
                      } catch (err) {
                        setError((err as Error).message);
                      } finally {
                        setStoreBusy(false);
                      }
                    }}
                  >
                    <input
                      value={storeQuery}
                      onChange={e => setStoreQuery(e.target.value)}
                      placeholder="Rechercher sur Modrinth…"
                      className="flex-1 bg-surface-950 border border-surface-700 rounded-lg px-3 py-2 text-sm"
                    />
                    <button type="submit" disabled={storeBusy} className="bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm">
                      {storeBusy ? '…' : 'Chercher'}
                    </button>
                  </form>
                  <p className="text-[11px] text-surface-300">
                    Modrinth{storeCurseforge ? ' + CurseForge' : ' (CurseForge : définir CURSEFORGE_API_KEY)'}
                    {' · '}{instance.minecraftVersion} / {LOADER_LABELS[instance.modLoader]}
                  </p>
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                  {!storeSelected && storeHits.map(hit => (
                    <button
                      key={`${hit.source}-${hit.id}`}
                      type="button"
                      onClick={async () => {
                        if (!instance) return;
                        setStoreSelected(hit);
                        setStoreBusy(true);
                        try {
                          const versions = await api.getModVersions({
                            source: hit.source,
                            projectId: hit.id,
                            minecraft: instance.minecraftVersion,
                            loader: instance.modLoader,
                          });
                          setStoreVersions(versions);
                        } catch (err) {
                          setError((err as Error).message);
                        } finally {
                          setStoreBusy(false);
                        }
                      }}
                      className="w-full flex items-center gap-3 text-left rounded-xl border border-surface-800 hover:border-brand-600/40 px-3 py-2.5"
                    >
                      {hit.iconUrl ? <img src={hit.iconUrl} alt="" className="w-10 h-10 rounded-lg object-cover bg-surface-800" /> : <div className="w-10 h-10 rounded-lg bg-surface-800" />}
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm truncate">{hit.title}</p>
                        <p className="text-[11px] text-surface-300 truncate">{hit.source} · {hit.downloads.toLocaleString('fr-FR')} dl</p>
                      </div>
                    </button>
                  ))}
                  {storeSelected && (
                    <div className="space-y-2">
                      <button type="button" className="text-xs text-brand-400" onClick={() => { setStoreSelected(null); setStoreVersions([]); }}>← Retour</button>
                      <p className="font-medium">{storeSelected.title}</p>
                      {storeVersions.length === 0 && !storeBusy && <p className="text-sm text-surface-300">Aucune version compatible.</p>}
                      {storeVersions.map(v => (
                        <div key={v.id} className="flex items-center gap-3 rounded-xl border border-surface-800 px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm truncate">{v.name}</p>
                            <p className="text-[11px] text-surface-300">{v.versionNumber} · {v.releaseType} · {formatSize(v.fileSize)}</p>
                          </div>
                          <button
                            type="button"
                            disabled={storeBusy}
                            className="text-xs bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg"
                            onClick={async () => {
                              if (!instance) return;
                              setStoreBusy(true);
                              try {
                                await api.installModFromStore({
                                  instanceId: instance.id,
                                  downloadUrl: v.downloadUrl,
                                  filename: v.filename,
                                  displayName: storeSelected.title,
                                  required: uploadAsRequired,
                                });
                                await refresh();
                                setStoreOpen(false);
                              } catch (err) {
                                setError((err as Error).message);
                              } finally {
                                setStoreBusy(false);
                              }
                            }}
                          >
                            Installer
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <ModSection
            title="Mods obligatoires"
            hint="Toujours installés pour tous les joueurs. Ils ne peuvent pas les désactiver."
            mods={requiredMods}
            required
            onSetRequired={async (modId, required) => {
              try {
                await api.setModRequired(id!, modId, required);
                await refresh();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
            onToggleEnabled={async () => undefined}
            onDelete={async modId => {
              if (!confirm('Supprimer ce mod ?')) return;
              try {
                await api.deleteMod(id!, modId);
                await refresh();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          />

          <ModSection
            title="Mods optionnels"
            hint="Les joueurs peuvent les activer ou les désactiver dans le launcher."
            mods={optionalMods}
            required={false}
            onSetRequired={async (modId, required) => {
              try {
                await api.setModRequired(id!, modId, required);
                await refresh();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
            onToggleEnabled={async (modId, enabled) => {
              try {
                await api.toggleMod(id!, modId, enabled);
                await refresh();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
            onDelete={async modId => {
              if (!confirm('Supprimer ce mod ?')) return;
              try {
                await api.deleteMod(id!, modId);
                await refresh();
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          />
        </div>
      )}

      {tab === 'packs' && (
        <ContentList
          items={packs}
          emptyTitle="Aucun resource pack"
          emptyHint='Uploadez un fichier .zip de resource pack'
          uploading={uploading}
          onUploadClick={() => packInputRef.current?.click()}
          addLabel="+ Ajouter un pack"
          onToggle={async (packId, enabled) => {
            try {
              await api.toggleResourcePack(id!, packId, enabled);
              await refresh();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
          onDelete={async packId => {
            if (!confirm('Supprimer ce resource pack ?')) return;
            try {
              await api.deleteResourcePack(id!, packId);
              await refresh();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        />
      )}

      {tab === 'shaders' && (
        <ContentList
          items={shaders}
          emptyTitle="Aucun shader"
          emptyHint='Uploadez un fichier .zip de shader pack'
          uploading={uploading}
          onUploadClick={() => shaderInputRef.current?.click()}
          addLabel="+ Ajouter un shader"
          onToggle={async (shaderId, enabled) => {
            try {
              await api.toggleShader(id!, shaderId, enabled);
              await refresh();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
          onDelete={async shaderId => {
            if (!confirm('Supprimer ce shader ?')) return;
            try {
              await api.deleteShader(id!, shaderId);
              await refresh();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        />
      )}

      {tab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="max-w-xl space-y-6">
          <div className="bg-surface-900 border border-surface-800 rounded-xl p-6 space-y-4">
            <h3 className="font-semibold text-brand-400">Informations</h3>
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
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Quoi de neuf</label>
              <textarea
                value={editWhatsNew}
                onChange={e => setEditWhatsNew(e.target.value)}
                rows={3}
                maxLength={400}
                placeholder="Deux lignes que les joueurs voient sur la carte avant de jouer"
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50 resize-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Icône</label>
              <div className="flex items-center gap-4">
                <img
                  src={instance.iconUrl || `/api/instances/${instance.id}/icon`}
                  alt=""
                  className="w-16 h-16 rounded-lg object-cover bg-surface-800 border border-surface-700"
                />
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => iconInputRef.current?.click()}
                    disabled={uploadingIcon}
                    className="bg-surface-800 hover:bg-surface-700 border border-surface-700 text-sm px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {uploadingIcon ? 'Upload...' : 'Uploader une image'}
                  </button>
                  <p className="text-xs text-surface-300">PNG, JPG, WebP ou GIF — max 5 Mo</p>
                </div>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Fond du launcher</label>
              <p className="text-xs text-surface-300 mb-2">
                Affiché en arrière-plan quand le joueur sélectionne cette instance.
              </p>
              <div className="flex items-center gap-4">
                <div className="w-28 h-16 rounded-lg overflow-hidden bg-surface-800 border border-surface-700">
                  {instance.hasBackground && instance.backgroundUrl ? (
                    <img src={instance.backgroundUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] text-surface-300">Défaut</div>
                  )}
                </div>
                <div className="space-y-2">
                  <input
                    ref={backgroundInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleUploadBackground}
                    className="hidden"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => backgroundInputRef.current?.click()}
                      disabled={uploadingBackground}
                      className="bg-surface-800 hover:bg-surface-700 border border-surface-700 text-sm px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                    >
                      {uploadingBackground ? 'Upload...' : 'Uploader un fond'}
                    </button>
                    {instance.hasBackground && (
                      <button
                        type="button"
                        onClick={handleRemoveBackground}
                        disabled={uploadingBackground}
                        className="text-sm text-surface-300 hover:text-red-400 disabled:opacity-50"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-surface-300">Idéal 1920×1080 — PNG/JPG/WebP</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-surface-900 border border-surface-800 rounded-xl p-6 space-y-4">
            <h3 className="font-semibold text-brand-400">Version & Mod Loader</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-surface-300 mb-1.5">Version Minecraft</label>
                <select
                  value={editMinecraftVersion}
                  onChange={e => {
                    setEditMinecraftVersion(e.target.value);
                    setEditModLoaderVersion('');
                  }}
                  className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                >
                  {!mcVersions.some(v => v.id === editMinecraftVersion) && editMinecraftVersion && (
                    <option value={editMinecraftVersion}>{editMinecraftVersion}</option>
                  )}
                  {mcVersions.map(v => (
                    <option key={v.id} value={v.id}>{v.id}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-surface-300 mb-1.5">Mod Loader</label>
                <select
                  value={editModLoader}
                  onChange={e => {
                    setEditModLoader(e.target.value as ModLoader);
                    setEditModLoaderVersion('');
                  }}
                  className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                >
                  {LOADERS.map(l => (
                    <option key={l.value} value={l.value}>{l.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {editModLoader !== 'vanilla' && (
              <div>
                <label className="block text-sm font-medium text-surface-300 mb-1.5">Version du loader *</label>
                <select
                  value={editModLoaderVersion}
                  onChange={e => setEditModLoaderVersion(e.target.value)}
                  required
                  className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                >
                  <option value="">Sélectionner...</option>
                  {editModLoaderVersion && !loaderVersions.some(v => v.version === editModLoaderVersion) && (
                    <option value={editModLoaderVersion}>{editModLoaderVersion} (actuelle)</option>
                  )}
                  {loaderVersions.map(v => (
                    <option key={v.version} value={v.version}>
                      {v.version} {v.stable ? '(stable)' : ''}
                    </option>
                  ))}
                </select>
                {loaderVersions.length === 0 ? (
                  <p className="text-xs text-amber-400 mt-1.5">
                    Aucune version trouvée pour {LOADER_LABELS[editModLoader]} / Minecraft {editMinecraftVersion}.
                  </p>
                ) : (
                  <p className="text-xs text-surface-300 mt-1.5">
                    Obligatoire pour synchroniser et lancer le jeu côté client.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="bg-surface-900 border border-surface-800 rounded-xl p-6 space-y-4">
            <h3 className="font-semibold text-brand-400">Serveur Minecraft</h3>
            <p className="text-xs text-surface-300">
              Si renseigné, le launcher affiche l&apos;état en ligne/hors ligne et connecte automatiquement le joueur à ce serveur au lancement.
            </p>
            <div className="grid grid-cols-3 gap-4">
              <div className="col-span-2">
                <label className="block text-sm font-medium text-surface-300 mb-1.5">Adresse (IP ou domaine)</label>
                <input
                  type="text"
                  value={editServerHost}
                  onChange={e => setEditServerHost(e.target.value)}
                  placeholder="play.exemple.com"
                  className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-surface-300 mb-1.5">Port</label>
                <input
                  type="number"
                  value={editServerPort}
                  onChange={e => setEditServerPort(parseInt(e.target.value) || 25565)}
                  min={1}
                  max={65535}
                  className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                />
              </div>
            </div>
          </div>

          <div className="bg-surface-900 border border-surface-800 rounded-xl p-6 space-y-4">
            <h3 className="font-semibold text-brand-400">Java, mémoire & JVM</h3>
            <div>
              <label className="block text-sm font-medium text-surface-300 mb-1.5">Version Java</label>
              <select
                value={editJavaVersion}
                onChange={e => setEditJavaVersion(e.target.value)}
                className="w-full bg-surface-800 border border-surface-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              >
                <option value="8">Java 8</option>
                <option value="17">Java 17</option>
                <option value="21">Java 21</option>
                <option value="22">Java 22</option>
                <option value="23">Java 23</option>
              </select>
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
