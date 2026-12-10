import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type Instance } from '../api';
import { useAuth } from './AuthContext';

interface InstancesContextValue {
  instances: Instance[];
  loading: boolean;
  refresh: () => Promise<void>;
}

const InstancesContext = createContext<InstancesContextValue>({
  instances: [],
  loading: true,
  refresh: async () => undefined,
});

export function InstancesProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [instances, setInstances] = useState<Instance[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!isAuthenticated) {
      setInstances([]);
      setLoading(false);
      return;
    }
    try {
      setInstances(await api.getInstances());
    } catch {
      setInstances([]);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    setLoading(true);
    refresh();
  }, [refresh]);

  return (
    <InstancesContext.Provider value={{ instances, loading, refresh }}>
      {children}
    </InstancesContext.Provider>
  );
}

export function useInstances() {
  return useContext(InstancesContext);
}
