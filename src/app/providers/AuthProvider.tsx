import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import type { AuthSession, AuthUserProfile } from '../../api/contracts/types';

interface AuthContextValue {
  readonly session: AuthSession | null;
  readonly user: AuthUserProfile | null;
  readonly accessToken: string | null;
  readonly isAuthenticated: boolean;
  readonly setAuthenticatedSession: (session: AuthSession) => void;
  readonly updateSessionUser: (user: AuthUserProfile) => void;
  readonly signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Managed authentication session state kept strictly in memory (never stores raw
 * passwords or privileged tokens in persistent browser storage).
 * Clears all private TanStack Query caches immediately on identity change or logout.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<AuthSession | null>(null);

  const setAuthenticatedSession = useCallback(
    (nextSession: AuthSession) => {
      // Clear private server caches whenever account identity changes
      queryClient.clear();
      setSession(nextSession);
    },
    [queryClient]
  );

  const updateSessionUser = useCallback((updatedUser: AuthUserProfile) => {
    setSession((prev) => (prev ? { ...prev, user: updatedUser } : prev));
  }, []);

  const signOut = useCallback(async () => {
    const token = session?.accessToken ?? null;
    try {
      if (token) {
        await citizenApi.logout(token);
      }
    } finally {
      setSession(null);
      queryClient.clear();
    }
  }, [queryClient, session]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      accessToken: session?.accessToken ?? null,
      isAuthenticated: Boolean(session?.accessToken && session.user),
      setAuthenticatedSession,
      updateSessionUser,
      signOut,
    }),
    [session, setAuthenticatedSession, updateSessionUser, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
