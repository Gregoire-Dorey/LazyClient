import { FormEvent, useEffect, useRef, useState } from 'react';
import { api, type NewsPost } from '../api';

export default function NewsPage() {
  const [posts, setPosts] = useState<NewsPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    setPosts(await api.getNewsAdmin());
  }

  useEffect(() => {
    refresh().catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function onPickImage(file: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setImage(file);
    setPreview(file ? URL.createObjectURL(file) : null);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.createNews({ title, body, published: true, image });
      setTitle('');
      setBody('');
      onPickImage(null);
      if (fileRef.current) fileRef.current.value = '';
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="p-8 text-surface-300">Chargement...</div>;

  return (
    <div className="p-6 lg:p-10 max-w-3xl mx-auto">
      <header className="mb-8">
        <p className="text-xs uppercase tracking-[0.14em] text-brand-400/90 mb-2">Communication</p>
        <h2 className="text-3xl font-semibold tracking-tight">Annonces</h2>
        <p className="text-surface-300 mt-1.5 text-sm">Publiées dans le launcher joueur — texte + image optionnelle</p>
      </header>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm">{error}</div>
      )}

      <form onSubmit={handleCreate} className="rounded-2xl border border-surface-800 bg-surface-900/80 p-5 mb-8 space-y-3">
        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="Titre"
          required
          className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm"
        />
        <textarea
          value={body}
          onChange={e => setBody(e.target.value)}
          placeholder="Contenu de l'annonce…"
          rows={4}
          className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm resize-y"
        />

        <div className="flex items-start gap-4">
          <div className="w-36 h-24 rounded-xl overflow-hidden bg-surface-950 border border-surface-700 flex items-center justify-center shrink-0">
            {preview ? (
              <img src={preview} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-[11px] text-surface-300">Pas d’image</span>
            )}
          </div>
          <div className="space-y-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={e => onPickImage(e.target.files?.[0] || null)}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="bg-surface-800 hover:bg-surface-700 border border-surface-700 text-sm px-3 py-1.5 rounded-lg"
            >
              {image ? 'Changer l’image' : 'Ajouter une image'}
            </button>
            {image && (
              <button
                type="button"
                onClick={() => {
                  onPickImage(null);
                  if (fileRef.current) fileRef.current.value = '';
                }}
                className="block text-xs text-surface-300 hover:text-red-400"
              >
                Retirer
              </button>
            )}
            <p className="text-[11px] text-surface-300">PNG, JPG, WebP ou GIF — max 12 Mo</p>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-sm font-medium"
        >
          {saving ? 'Publication…' : 'Publier'}
        </button>
      </form>

      <div className="space-y-3">
        {posts.length === 0 && <p className="text-sm text-surface-300">Aucune annonce.</p>}
        {posts.map(post => (
          <div key={post.id} className="rounded-xl border border-surface-800 bg-surface-900/70 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-medium">{post.title}</h3>
                  <span className={`text-[10px] uppercase px-1.5 py-0.5 rounded ${post.published ? 'bg-brand-600/20 text-brand-400' : 'bg-surface-800 text-surface-300'}`}>
                    {post.published ? 'publiée' : 'brouillon'}
                  </span>
                </div>
                <p className="text-xs text-surface-300 mt-1">{new Date(post.createdAt).toLocaleString('fr-FR')}</p>
                {post.imageUrl && (
                  <img
                    src={post.imageUrl}
                    alt=""
                    className="mt-3 w-full max-h-56 object-cover rounded-xl border border-surface-800"
                  />
                )}
                <p className="text-sm text-surface-300 mt-2 whitespace-pre-wrap">{post.body}</p>
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                <button
                  type="button"
                  className="text-xs text-surface-300 hover:text-brand-400"
                  onClick={async () => {
                    await api.updateNews(post.id, { published: !post.published });
                    await refresh();
                  }}
                >
                  {post.published ? 'Dépublier' : 'Publier'}
                </button>
                {post.imageUrl && (
                  <button
                    type="button"
                    className="text-xs text-surface-300 hover:text-amber-400"
                    onClick={async () => {
                      await api.updateNews(post.id, { clearImage: true });
                      await refresh();
                    }}
                  >
                    Retirer image
                  </button>
                )}
                <button
                  type="button"
                  className="text-xs text-surface-300 hover:text-red-400"
                  onClick={async () => {
                    if (!confirm('Supprimer cette annonce ?')) return;
                    await api.deleteNews(post.id);
                    await refresh();
                  }}
                >
                  Supprimer
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
