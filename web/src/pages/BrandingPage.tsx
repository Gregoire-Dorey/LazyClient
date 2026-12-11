import { FormEvent, useEffect, useRef, useState } from 'react';
import { api, type LauncherPublicConfig } from '../api';

export default function BrandingPage() {
  const [config, setConfig] = useState<LauncherPublicConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);
  const bgRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getLauncherConfig()
      .then(setConfig)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updated = await api.updateLauncherConfig({
        name: config.name,
        tagline: config.tagline,
        branding: {
          logo: config.branding.logo,
          background: config.branding.background,
          accentColor: config.branding.accentColor,
          accentHover: config.branding.accentHover,
        },
        links: {
          discord: config.links?.discord || '',
          website: config.links?.website || '',
        },
        banner: {
          text: config.banner?.text || '',
          enabled: Boolean(config.banner?.enabled),
        },
      });
      setConfig(updated);
      setSuccess('Apparence enregistrée');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function upload(kind: 'logo' | 'background', file: File | undefined) {
    if (!file) return;
    setError('');
    try {
      const updated = await api.uploadBrandingAsset(kind, file);
      setConfig(updated);
      setSuccess(`${kind === 'logo' ? 'Logo' : 'Fond'} mis à jour`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (loading || !config) return <div className="p-8 text-surface-300">Chargement...</div>;

  return (
    <div className="p-6 lg:p-10 max-w-3xl mx-auto">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-[0.14em] text-brand-400/90 mb-2">Apparence</p>
        <h2 className="text-3xl font-semibold tracking-tight">Branding</h2>
        <p className="text-surface-300 mt-1.5 text-sm">Logo, fond, couleur et liens du launcher</p>
      </header>

      {error && <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm">{error}</div>}
      {success && <div className="bg-brand-600/10 border border-brand-600/30 text-brand-400 px-4 py-3 rounded-xl mb-6 text-sm">{success}</div>}

      <form onSubmit={handleSave} className="space-y-6">
        <section className="rounded-2xl border border-surface-800 bg-surface-900/80 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-xs text-surface-300 mb-1.5 block">Nom</span>
              <input
                value={config.name}
                onChange={e => setConfig({ ...config, name: e.target.value })}
                className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-xs text-surface-300 mb-1.5 block">Accroche</span>
              <input
                value={config.tagline}
                onChange={e => setConfig({ ...config, tagline: e.target.value })}
                className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="text-xs text-surface-300 mb-1.5 block">Couleur d’accent</span>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={config.branding.accentColor || '#22c55e'}
                onChange={e => setConfig({
                  ...config,
                  branding: { ...config.branding, accentColor: e.target.value },
                })}
                className="w-12 h-10 rounded-lg bg-transparent border border-surface-700 cursor-pointer"
              />
              <input
                value={config.branding.accentColor || ''}
                onChange={e => setConfig({
                  ...config,
                  branding: { ...config.branding, accentColor: e.target.value },
                })}
                className="flex-1 bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm font-mono"
              />
            </div>
          </label>
        </section>

        <section className="rounded-2xl border border-surface-800 bg-surface-900/80 p-5 space-y-3">
          <h3 className="text-sm font-semibold">Bannière joueurs</h3>
          <p className="text-xs text-surface-300">Affichée en haut du launcher, sous les onglets. Visible tout de suite, sans ouvrir Annonces.</p>
          <textarea
            value={config.banner?.text || ''}
            onChange={e => setConfig({
              ...config,
              banner: { text: e.target.value, enabled: config.banner?.enabled ?? true },
            })}
            rows={2}
            maxLength={280}
            placeholder="Maintenance à 18 h, nouvel event, mod ajouté…"
            className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm resize-none"
          />
          <label className="flex items-center gap-2 text-sm text-surface-200">
            <input
              type="checkbox"
              checked={Boolean(config.banner?.enabled)}
              onChange={e => setConfig({
                ...config,
                banner: { text: config.banner?.text || '', enabled: e.target.checked },
              })}
            />
            Afficher la bannière
          </label>
        </section>

        <section className="rounded-2xl border border-surface-800 bg-surface-900/80 p-5 space-y-4">
          <h3 className="text-sm font-semibold">Images</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-surface-300 mb-2">Logo</p>
              <img src={`${config.branding.logo}${config.branding.logo.includes('?') ? '&' : '?'}t=${Date.now()}`} alt="" className="h-20 object-contain mb-2 bg-surface-950 rounded-lg p-2" />
              <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={e => upload('logo', e.target.files?.[0])} />
              <button type="button" onClick={() => logoRef.current?.click()} className="text-sm text-brand-400">Changer le logo</button>
            </div>
            <div>
              <p className="text-xs text-surface-300 mb-2">Fond</p>
              <img src={`${config.branding.background}${config.branding.background.includes('?') ? '&' : '?'}t=${Date.now()}`} alt="" className="h-20 w-full object-cover mb-2 bg-surface-950 rounded-lg" />
              <input ref={bgRef} type="file" accept="image/*" className="hidden" onChange={e => upload('background', e.target.files?.[0])} />
              <button type="button" onClick={() => bgRef.current?.click()} className="text-sm text-brand-400">Changer le fond</button>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-surface-800 bg-surface-900/80 p-5 space-y-4">
          <h3 className="text-sm font-semibold">Liens</h3>
          <label className="block text-sm">
            <span className="text-xs text-surface-300 mb-1.5 block">Discord</span>
            <input
              value={config.links?.discord || ''}
              onChange={e => setConfig({ ...config, links: { ...config.links, discord: e.target.value } })}
              placeholder="https://discord.gg/…"
              className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm"
            />
          </label>
          <label className="block text-sm">
            <span className="text-xs text-surface-300 mb-1.5 block">Site web</span>
            <input
              value={config.links?.website || ''}
              onChange={e => setConfig({ ...config, links: { ...config.links, website: e.target.value } })}
              placeholder="https://…"
              className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm"
            />
          </label>
        </section>

        <button
          type="submit"
          disabled={saving}
          className="bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-medium"
        >
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </form>
    </div>
  );
}
