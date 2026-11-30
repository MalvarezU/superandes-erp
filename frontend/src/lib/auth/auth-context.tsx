'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, clearToken, setToken, setRoleCookie, clearRoleCookie } from '@/lib/api/client';
import type { AuthUser, LoginResponse, MeResponse } from '@/lib/types/api';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string, redirectTo?: string) => Promise<void>;
  updateCurrentUser: (user: AuthUser) => void;
  logout: () => void;
  hasRole: (roles: AuthUser['role'] | AuthUser['role'][]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const TOKEN_KEY = 'sa_access_token';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [token, setTokenState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(TOKEN_KEY);
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !!window.localStorage.getItem(TOKEN_KEY);
  });

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    apiFetch<MeResponse>('/auth/me')
      .then((me) => {
        if (cancelled) return;
        setUser({
          id: me.id,
          name: me.name,
          email: me.email,
          role: me.role,
          branchId: me.branchId,
        });
        setRoleCookie(me.role);
      })
      .catch(() => {
        if (cancelled) return;
        clearToken();
        clearRoleCookie();
        setTokenState(null);
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const login = useCallback(
    async (email: string, password: string, redirectTo?: string) => {
      const response = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      setToken(response.accessToken);
      setTokenState(response.accessToken);
      setUser(response.user);
      setRoleCookie(response.user.role);
      router.replace(redirectTo || '/');
    },
    [router],
  );

  const updateCurrentUser = useCallback(
    (nextUser: AuthUser) => {
      if (!user || user.id !== nextUser.id) return;
      setUser({ ...user, ...nextUser });
      setRoleCookie(nextUser.role);
      router.refresh();
    },
    [router, user],
  );

  const logout = useCallback(() => {
    clearToken();
    clearRoleCookie();
    setTokenState(null);
    setUser(null);
    router.replace('/login');
  }, [router]);

  const hasRole = useCallback(
    (roles: AuthUser['role'] | AuthUser['role'][]) => {
      if (!user) return false;
      const list = Array.isArray(roles) ? roles : [roles];
      return list.includes(user.role);
    },
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, token, loading, login, updateCurrentUser, logout, hasRole }),
    [user, token, loading, login, updateCurrentUser, logout, hasRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
