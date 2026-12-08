import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as api from './api';
import { unregisterPush } from './push';

type AuthState = {
  user: api.User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<api.User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.setSignedOutHandler(() => setUser(null));
    api.restoreSession().then((r) => setUser(r?.user ?? null)).finally(() => setLoading(false));
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const r = await api.signIn(email.trim(), password);
    setUser(r.user);
  }, []);

  const signOut = useCallback(async () => {
    await unregisterPush(); // while the session is still valid
    await api.signOut();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, signIn, signOut }), [user, loading, signIn, signOut]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth() {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
