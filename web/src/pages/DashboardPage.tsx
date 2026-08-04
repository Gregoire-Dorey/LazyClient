import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Instance } from '../api';

const LOADER_LABELS: Record<string, string> = {
  vanilla: 'Vanilla',
  fabric: 'Fabric',
  forge: 'Forge',
  neoforge: 'NeoForge',
  quilt: 'Quilt',
};

export default function DashboardPage() {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getInstances()
      .then(setInstances)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center">
        <div className="text-surface-300">Chargement des instances...</div>
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-2xl font-bold">Instances</h2>
          <p className="text-surface-300 mt-1">Gérez vos configurations Minecraft</p>
        </div>
        <Link
          to="/instance/new"
          className="bg-brand-600 hover:bg-brand-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
        >
          + Nouvelle instance
        </Link>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-lg mb-6">
          {error}
        </div>
      )}

      {instances.length === 0 ? (
        <div className="text-center py-16 bg-surface-900 border border-surface-800 rounded-xl">
          <div className="text-4xl mb-4">🎮</div>
          <h3 className="text-lg font-medium mb-2">Aucune instance</h3>
          <p className="text-surface-300 mb-6">Créez votre première instance Minecraft</p>
          <Link
            to="/instance/new"
            className="inline-block bg-brand-600 hover:bg-brand-500 text-white px-6 py-2.5 rounded-lg text-sm font-medium transition-colors"
          >
            Créer une instance
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {instances.map(instance => (
            <Link
              key={instance.id}
              to={`/instance/${instance.id}`}
              className="bg-surface-900 border border-surface-800 hover:border-brand-600/50 rounded-xl p-5 transition-colors group"
            >
              <div className="flex items-start gap-3">
                <img
                  src={instance.iconUrl || `/api/instances/${instance.id}/icon`}
                  alt=""
                  className="w-10 h-10 rounded-lg object-cover bg-surface-800"
                />
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold group-hover:text-brand-400 transition-colors truncate">
                    {instance.name}
                  </h3>
                  <p className="text-sm text-surface-300 mt-0.5">
                    Minecraft {instance.minecraftVersion}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-xs bg-surface-800 px-2 py-0.5 rounded">
                      {LOADER_LABELS[instance.modLoader] || instance.modLoader}
                    </span>
                    {instance.modLoaderVersion && (
                      <span className="text-xs text-surface-300">{instance.modLoaderVersion}</span>
                    )}
                  </div>
                  <p className="text-xs text-surface-300 mt-2">
                    {instance.mods.filter(m => m.enabled).length} mod(s) actif(s)
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
