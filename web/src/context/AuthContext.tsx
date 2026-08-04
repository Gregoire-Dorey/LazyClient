import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { api } from '../api';

interface AuthContextType {
  username: string | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (api.hasToken()) {
      api.getMe()
        .then(me => setUsername(me.username))
        .catch(() => api.clearToken())
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (user: string, pass: string) => {
    const auth = await api.login(user, pass);
    api.setToken(auth.token);
    setUsername(user);
  }, []);

  const logout = useCallback(() => {
    api.clearToken();
    setUsername(null);
  }, []);

  return (
    <AuthContext.Provider value={{ username, loading, login, logout, isAuthenticated: !!username }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
