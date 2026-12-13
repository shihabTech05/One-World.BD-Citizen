import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  subscribeToSessionInvalidation,
  type SessionInvalidationReason,
} from '../../api/client/httpClient';
import { citizenApi } from '../../api/endpoints/citizenApi';
import type { AuthSession, AuthUserProfile } from '../../api/contracts/types';
import { appConfig } from '../configuration/env';
import { isAuthFailureError, isSessionExpired } from '../configuration/sessionRules';

export type AuthStatus =
  | 'RESTORING'
  | 'AUTHENTICATED'
  | 'UNAUTHENTICATED'
  | 'EXPIRED'
  | 'REVOKED';

interface AuthContextValue {
  readonly session: AuthSession | null;
  readonly user: AuthUserProfile | null;
  readonly accessToken: string | null;
  readonly authStatus: AuthStatus;
  readonly isRestoringSession: boolean;
  readonly isAuthenticated: boolean;
  readonly sessionInvalidationReason: SessionInvalidationReason | null;
  readonly setAuthenticatedSession: (session: AuthSession) => void;
  readonly updateSessionUser: (user: AuthUserProfile) => void;
  readonly clearSessionInvalidationNotice: () => void;
  readonly signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Managed authentication session state kept strictly in memory (never stores raw
 * passwords or bearer tokens in localStorage/sessionStorage).
 * Supports managed HttpOnly cookie session restoration on page refresh, scheduled
 * expiry checks, HTTP 401/revoked access interception, and full private query-cache clearance.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('RESTORING');
  const [sessionInvalidationReason, setSessionInvalidationReason] =
    useState<SessionInvalidationReason | null>(null);

  const handleSessionInvalidated = useCallback(
    (reason: SessionInvalidationReason) => {
      setSession(null);
      setAuthStatus(reason);
      setSessionInvalidationReason(reason);
      queryClient.clear();
      if (appConfig.useDevSandbox && typeof window !== 'undefined') {
        void fetch('/__dev_sandbox/session', {
          method: 'DELETE',
          credentials: 'include',
        }).catch(() => undefined);
      }
    },
    [queryClient]
  );

  // Subscribe to 401 / revoked session invalidations from httpClient and sandbox
  useEffect(() => {
    return subscribeToSessionInvalidation((reason) => {
      handleSessionInvalidated(reason);
    });
  }, [handleSessionInvalidated]);

  // Restore managed session on boot / page refresh
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function restoreManagedSession() {
      try {
        const restored = await citizenApi.getSession(null, controller.signal);
        if (!active) return;

        if (restored && !isSessionExpired(restored.expiresAt)) {
          setSession(restored);
          setAuthStatus('AUTHENTICATED');
          setSessionInvalidationReason(null);
          return;
        }

        if (restored && isSessionExpired(restored.expiresAt)) {
          if (!appConfig.useDevSandbox && appConfig.configurationStatus === 'CONFIGURED_REMOTE') {
            try {
              const refreshed = await citizenApi.refreshSession(restored.accessToken);
              if (!active) return;
              setSession(refreshed);
              setAuthStatus('AUTHENTICATED');
              setSessionInvalidationReason(null);
              return;
            } catch {
              // Fall through to expired handling
            }
          }
          handleSessionInvalidated('EXPIRED');
          return;
        }

        setSession(null);
        setAuthStatus('UNAUTHENTICATED');
      } catch (error) {
        if (!active) return;
        if (
          (error instanceof DOMException && error.name === 'AbortError') ||
          (error instanceof Error && error.name === 'AbortError')
        ) {
          return;
        }
        const authFailure = isAuthFailureError(error);
        if (authFailure.invalidated && authFailure.reason) {
          handleSessionInvalidated(authFailure.reason);
          return;
        }
        setSession(null);
        setAuthStatus('UNAUTHENTICATED');
      }
    }

    void restoreManagedSession();

    return () => {
      active = false;
      controller.abort();
    };
  }, [handleSessionInvalidated]);

  // Monitor session expiry timer & tab visibility
  useEffect(() => {
    if (!session) return;

    const checkExpiry = () => {
      if (isSessionExpired(session.expiresAt)) {
        handleSessionInvalidated('EXPIRED');
      }
    };

    const remainingMs = Date.parse(session.expiresAt) - Date.now();
    if (Number.isNaN(remainingMs) || remainingMs <= 0) {
      checkExpiry();
      return;
    }

    const timeoutMs = Math.min(remainingMs, 2_147_483_647);
    const timer = window.setTimeout(checkExpiry, timeoutMs);
    window.addEventListener('focus', checkExpiry);
    document.addEventListener('visibilitychange', checkExpiry);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', checkExpiry);
      document.removeEventListener('visibilitychange', checkExpiry);
    };
  }, [session, handleSessionInvalidated]);

  const setAuthenticatedSession = useCallback(
    (nextSession: AuthSession) => {
      // Clear private server caches whenever account identity changes
      queryClient.clear();
      setSession(nextSession);
      setAuthStatus('AUTHENTICATED');
      setSessionInvalidationReason(null);
    },
    [queryClient]
  );

  const updateSessionUser = useCallback((updatedUser: AuthUserProfile) => {
    setSession((prev) => (prev ? { ...prev, user: updatedUser } : prev));
  }, []);

  const clearSessionInvalidationNotice = useCallback(() => {
    setSessionInvalidationReason(null);
  }, []);

  const signOut = useCallback(async () => {
    const token = session?.accessToken ?? null;
    try {
      await citizenApi.logout(token);
    } finally {
      setSession(null);
      setAuthStatus('UNAUTHENTICATED');
      setSessionInvalidationReason(null);
      queryClient.clear();
    }
  }, [queryClient, session]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      accessToken: session?.accessToken ?? null,
      authStatus,
      isRestoringSession: authStatus === 'RESTORING',
      isAuthenticated: Boolean(session?.accessToken && session.user && !isSessionExpired(session.expiresAt)),
      sessionInvalidationReason,
      setAuthenticatedSession,
      updateSessionUser,
      clearSessionInvalidationNotice,
      signOut,
    }),
    [
      session,
      authStatus,
      sessionInvalidationReason,
      setAuthenticatedSession,
      updateSessionUser,
      clearSessionInvalidationNotice,
      signOut,
    ]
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
