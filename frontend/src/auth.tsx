import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, refreshSession, setAccessToken, type AuthResponse, type User } from './api';

type AuthState = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: Record<string, string>) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

// Refresh tokens rotate on use, so the initial session restore must run exactly once
// (React StrictMode runs effects twice in development).
let initialSession: Promise<AuthResponse | null> | null = null;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    initialSession ??= refreshSession();
    initialSession
      .then((r) => setUser(r?.user ?? null))
      .finally(() => setLoading(false));
    const onExpired = () => {
      setAccessToken(null);
      setUser(null);
    };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const accept = (r: AuthResponse) => {
    setAccessToken(r.accessToken);
    setUser(r.user);
  };

  const login = useCallback(async (email: string, password: string) => {
    accept(await api<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } }));
  }, []);

  const register = useCallback(async (data: Record<string, string>) => {
    accept(await api<AuthResponse>('/auth/register', { method: 'POST', body: data }));
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAccessToken(null);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
