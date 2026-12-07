'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, tokenStore } from './api';
import type { Me, Surface } from './types';

type AuthCtx = {
  me: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<Me>;
  logout: () => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export const homeOf = (s: Surface) => `/${s}`;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) {
      setMe(null);
      setLoading(false);
      return;
    }
    try {
      setMe(await api.get<Me>('/auth/me'));
    } catch {
      tokenStore.clear();
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.post<{ token: string; user: Me }>('/auth/login', { email, password });
    tokenStore.set(res.token);
    setMe(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    setMe(null);
    window.location.href = '/';
  }, []);

  return <Ctx.Provider value={{ me, loading, login, logout, refresh }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}

/** Signed-in user (only call inside a guarded layout, where `me` is always set). */
export function useMe(): Me {
  const { me } = useAuth();
  if (!me) throw new Error('useMe without user');
  return me;
}

/** Redirects to login if signed out, or to the user's own surface if they open another one. */
export function useSurfaceGuard(surface: Surface) {
  const { me, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (loading) return;
    if (!me) router.replace('/');
    else if (me.surface !== surface) router.replace(homeOf(me.surface));
  }, [me, loading, router, surface]);
  return { ready: !loading && !!me && me.surface === surface, me };
}
