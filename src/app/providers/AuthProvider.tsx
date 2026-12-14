import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  subscribeToSessionInvalidation,
  type SessionInvalidationReason,
} from '../../api/client/httpClient';
import { reportClientDiagnostic } from '../../api/contracts/runtimeValidators';
import {
  citizenApi,
  clearSessionAccountContext,
  registerSessionAccountContext,
} from '../../api/endpoints/citizenApi';
import type { AuthSession, AuthUserProfile } from '../../api/contracts/types';
import { appConfig } from '../configuration/env';
import {
  hasAccountPermission,
  isAuthoritativeUserScopeConsistent,
  isAuthFailureError,
  isRecoverableNetworkError,
  isSessionExpired,
} from '../configuration/sessionRules';

declare const __OWBD_DEV_SESSION_BRIDGE__: boolean | undefined;

export type AuthStatus =
  | 'RESTORING'
  | 'RESTORE_FAILED'
  | 'AUTHENTICATED'
  | 'UNAUTHENTICATED'
  | 'EXPIRED'
  | 'REVOKED';

export interface SignOutResult {
  readonly serverRevoked: boolean;
}

interface AuthContextValue {
  readonly session: AuthSession | null;
  readonly user: AuthUserProfile | null;
  readonly accessToken: string | null;
  readonly sessionGeneration: number;
  readonly authStatus: AuthStatus;
  readonly isRestoringSession: boolean;
  readonly isAuthenticated: boolean;
  readonly isPreEnrollmentAccount: boolean;
  readonly sessionInvalidationReason: SessionInvalidationReason | null;
  readonly sessionRestoreError: string | null;
  readonly logoutRevocationFailed: boolean;
  readonly explicitlySignedOut: boolean;
  readonly setAuthenticatedSession: (session: AuthSession) => void;
  readonly updateSessionUser: (user: AuthUserProfile) => void;
  readonly clearSessionInvalidationNotice: () => void;
  readonly clearLogoutWarning: () => void;
  readonly retrySessionRestore: () => void;
  readonly signOut: () => Promise<SignOutResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isValidAuthenticatedSession(candidate: AuthSession | null): candidate is AuthSession {
  if (!candidate || !candidate.accessToken || !candidate.user || !candidate.user.userId) return false;
  if (isSessionExpired(candidate.expiresAt)) return false;
  if (!isAuthoritativeUserScopeConsistent(candidate.user)) return false;
  if (!hasAccountPermission(candidate.user, 'CITIZEN_PORTAL_ACCESS')) return false;
  return true;
}

/**
 * Managed authentication session state kept strictly in memory (never stores raw
 * passwords or bearer tokens in localStorage/sessionStorage).
 * Uses monotonic auth epochs + AbortController to prevent stale auth responses,
 * validates backend-returned permissions and expiry strictly (fail-closed),
 * explicitly reports server-side logout/revocation failures, and clears all private
 * query caches on logout or invalidation.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [sessionGeneration, setSessionGeneration] = useState(0);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('RESTORING');
  const [sessionInvalidationReason, setSessionInvalidationReason] =
    useState<SessionInvalidationReason | null>(null);
  const [sessionRestoreError, setSessionRestoreError] = useState<string | null>(null);
  const [logoutRevocationFailed, setLogoutRevocationFailed] = useState(false);
  const [explicitlySignedOut, setExplicitlySignedOut] = useState(false);

  const authEpochRef = useRef(0);
  const restoreControllerRef = useRef<AbortController | null>(null);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);

  const broadcastAuthEvent = useCallback((type: 'SIGNED_OUT' | 'SESSION_REVOKED' | 'SESSION_EXPIRED') => {
    try {
      broadcastChannelRef.current?.postMessage({ type });
    } catch {
      // Ignore BroadcastChannel errors in unsupported contexts
    }
  }, []);

  const handleSessionInvalidated = useCallback(
    (reason: SessionInvalidationReason, fromCrossTab = false) => {
      authEpochRef.current += 1;
      restoreControllerRef.current?.abort();
      restoreControllerRef.current = null;

      clearSessionAccountContext();
      setSession(null);
      setSessionGeneration((g) => g + 1);
      setAuthStatus(reason);
      setSessionInvalidationReason(reason);
      setSessionRestoreError(null);
      void queryClient.cancelQueries();
      queryClient.clear();

      if (!fromCrossTab) {
        broadcastAuthEvent(reason === 'REVOKED' ? 'SESSION_REVOKED' : 'SESSION_EXPIRED');
      }

      if (
        typeof __OWBD_DEV_SESSION_BRIDGE__ !== 'undefined' &&
        __OWBD_DEV_SESSION_BRIDGE__ &&
        appConfig.useDevSandbox &&
        typeof window !== 'undefined'
      ) {
        void fetch('/__dev_sandbox/session', {
          method: 'DELETE',
          credentials: 'include',
        }).catch(() => undefined);
      }
    },
    [broadcastAuthEvent, queryClient]
  );

  // Cross-tab logout, expiry & revocation propagation (never transmits raw tokens)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
      return;
    }
    const channel = new BroadcastChannel('owbd_citizen_auth_sync');
    broadcastChannelRef.current = channel;
    channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
      if (event.data?.type === 'SIGNED_OUT') {
        authEpochRef.current += 1;
        restoreControllerRef.current?.abort();
        restoreControllerRef.current = null;
        clearSessionAccountContext();
        setSession(null);
        setSessionGeneration((g) => g + 1);
        setAuthStatus('UNAUTHENTICATED');
        setSessionInvalidationReason(null);
        setSessionRestoreError(null);
        void queryClient.cancelQueries();
        queryClient.clear();
      } else if (event.data?.type === 'SESSION_REVOKED') {
        handleSessionInvalidated('REVOKED', true);
      } else if (event.data?.type === 'SESSION_EXPIRED') {
        handleSessionInvalidated('EXPIRED', true);
      }
    };
    return () => {
      channel.close();
      broadcastChannelRef.current = null;
    };
  }, [handleSessionInvalidated, queryClient]);

  // Subscribe to 401 / revoked session invalidations from httpClient and sandbox
  useEffect(() => {
    return subscribeToSessionInvalidation((reason) => {
      handleSessionInvalidated(reason);
    });
  }, [handleSessionInvalidated]);

  const executeSessionRestore = useCallback(async () => {
    restoreControllerRef.current?.abort();
    const controller = new AbortController();
    restoreControllerRef.current = controller;
    const restoreEpoch = ++authEpochRef.current;

    setAuthStatus('RESTORING');
    setSessionRestoreError(null);

    try {
      const restored = await citizenApi.getSession(null, controller.signal);
      if (controller.signal.aborted || restoreEpoch !== authEpochRef.current) {
        return;
      }

      if (!restored) {
        setSession(null);
        setAuthStatus('UNAUTHENTICATED');
        setSessionRestoreError(null);
        return;
      }

      if (isValidAuthenticatedSession(restored)) {
        registerSessionAccountContext(restored);
        setSession(restored);
        setSessionGeneration((g) => g + 1);
        setAuthStatus('AUTHENTICATED');
        setSessionInvalidationReason(null);
        setSessionRestoreError(null);
        return;
      }

      const candidateSession: AuthSession = restored;

      if (isSessionExpired(candidateSession.expiresAt)) {
        if (!appConfig.useDevSandbox && appConfig.configurationStatus === 'CONFIGURED_REMOTE') {
          try {
            const refreshed = await citizenApi.refreshSession(
              candidateSession.accessToken,
              candidateSession.refreshToken
            );
            if (controller.signal.aborted || restoreEpoch !== authEpochRef.current) {
              return;
            }
            if (isValidAuthenticatedSession(refreshed)) {
              registerSessionAccountContext(refreshed);
              setSession(refreshed);
              setSessionGeneration((g) => g + 1);
              setAuthStatus('AUTHENTICATED');
              setSessionInvalidationReason(null);
              setSessionRestoreError(null);
              return;
            }
          } catch (refreshError) {
            reportClientDiagnostic('Session refresh during restore failed', refreshError);
          }
        }
        if (restoreEpoch !== authEpochRef.current) return;
        handleSessionInvalidated('EXPIRED');
        return;
      }

      // Reject malformed/unauthorized sessions cleanly without granting access
      if (!hasAccountPermission(candidateSession.user, 'CITIZEN_PORTAL_ACCESS')) {
        handleSessionInvalidated('REVOKED');
        return;
      }

      setSession(null);
      setAuthStatus('UNAUTHENTICATED');
      setSessionRestoreError(null);
    } catch (error) {
      if (
        controller.signal.aborted ||
        restoreEpoch !== authEpochRef.current ||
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

      if (isRecoverableNetworkError(error)) {
        reportClientDiagnostic('Recoverable session restore connectivity failure', error);
        setSession(null);
        setAuthStatus('RESTORE_FAILED');
        setSessionRestoreError('NETWORK_ERROR');
        return;
      }

      reportClientDiagnostic('Session restore rejected', error);
      setSession(null);
      setAuthStatus('UNAUTHENTICATED');
      setSessionRestoreError(null);
    }
  }, [handleSessionInvalidated]);

  // Restore managed session on boot / page refresh
  useEffect(() => {
    void executeSessionRestore();
    return () => {
      authEpochRef.current += 1;
      restoreControllerRef.current?.abort();
    };
  }, [executeSessionRestore]);

  // Monitor session expiry timer, proactive refresh (60s before expiry on remote sessions), & tab visibility
  useEffect(() => {
    if (!session) return;
    let refreshAttempted = false;

    const attemptRefreshOrExpire = async () => {
      if (
        !refreshAttempted &&
        !appConfig.useDevSandbox &&
        appConfig.configurationStatus === 'CONFIGURED_REMOTE'
      ) {
        refreshAttempted = true;
        const epochAtRefresh = authEpochRef.current;
        try {
          const refreshed = await citizenApi.refreshSession(
            session.accessToken,
            session.refreshToken
          );
          if (epochAtRefresh === authEpochRef.current && isValidAuthenticatedSession(refreshed)) {
            registerSessionAccountContext(refreshed);
            setSession(refreshed);
            setSessionGeneration((g) => g + 1);
            setAuthStatus('AUTHENTICATED');
            return;
          }
        } catch (refreshErr) {
          reportClientDiagnostic('Proactive session refresh failed', refreshErr);
        }
      }
      if (isSessionExpired(session.expiresAt)) {
        handleSessionInvalidated('EXPIRED');
      }
    };

    const checkExpiry = () => {
      if (isSessionExpired(session.expiresAt)) {
        void attemptRefreshOrExpire();
      }
    };

    const remainingMs = Date.parse(session.expiresAt) - Date.now();
    if (Number.isNaN(remainingMs) || remainingMs <= 0) {
      void attemptRefreshOrExpire();
      return;
    }

    const timeoutMs = Math.min(remainingMs, 2_147_483_647);
    const timer = window.setTimeout(checkExpiry, timeoutMs);
    const proactiveRefreshLeadMs = remainingMs - 60_000;
    const refreshTimer =
      !appConfig.useDevSandbox &&
      appConfig.configurationStatus === 'CONFIGURED_REMOTE' &&
      proactiveRefreshLeadMs > 5_000
        ? window.setTimeout(() => {
            void attemptRefreshOrExpire();
          }, Math.min(proactiveRefreshLeadMs, 2_147_483_647))
        : null;

    window.addEventListener('focus', checkExpiry);
    document.addEventListener('visibilitychange', checkExpiry);

    return () => {
      window.clearTimeout(timer);
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      window.removeEventListener('focus', checkExpiry);
      document.removeEventListener('visibilitychange', checkExpiry);
    };
  }, [session, handleSessionInvalidated]);

  const setAuthenticatedSession = useCallback(
    (nextSession: AuthSession) => {
      if (!isValidAuthenticatedSession(nextSession)) {
        handleSessionInvalidated('REVOKED');
        return;
      }
      authEpochRef.current += 1;
      restoreControllerRef.current?.abort();
      restoreControllerRef.current = null;

      // Clear private server caches whenever account identity changes
      void queryClient.cancelQueries();
      queryClient.clear();
      clearSessionAccountContext();
      registerSessionAccountContext(nextSession);
      setSession(nextSession);
      setSessionGeneration((g) => g + 1);
      setAuthStatus('AUTHENTICATED');
      setSessionInvalidationReason(null);
      setSessionRestoreError(null);
      setLogoutRevocationFailed(false);
      setExplicitlySignedOut(false);
    },
    [handleSessionInvalidated, queryClient]
  );

  const updateSessionUser = useCallback(
    (updatedUser: AuthUserProfile) => {
      setSession((prev) => {
        if (!prev) return prev;
        if (
          prev.user.userId !== updatedUser.userId ||
          prev.user.accountType !== updatedUser.accountType ||
          prev.user.companyId !== updatedUser.companyId ||
          !isAuthoritativeUserScopeConsistent(updatedUser)
        ) {
          return prev;
        }
        return { ...prev, user: updatedUser };
      });
    },
    []
  );

  const clearSessionInvalidationNotice = useCallback(() => {
    setSessionInvalidationReason(null);
  }, []);

  const clearLogoutWarning = useCallback(() => {
    setLogoutRevocationFailed(false);
  }, []);

  const retrySessionRestore = useCallback(() => {
    void executeSessionRestore();
  }, [executeSessionRestore]);

  const signOut = useCallback(async (): Promise<SignOutResult> => {
    const token = session?.accessToken ?? null;
    authEpochRef.current += 1;
    restoreControllerRef.current?.abort();
    restoreControllerRef.current = null;

    let serverRevoked = true;
    try {
      await queryClient.cancelQueries();
      await citizenApi.logout(token);
    } catch (error) {
      serverRevoked = false;
      reportClientDiagnostic('Server-side session revocation failed during sign-out', error);
    } finally {
      clearSessionAccountContext(token);
      setSession(null);
      setSessionGeneration((g) => g + 1);
      setAuthStatus('UNAUTHENTICATED');
      setSessionInvalidationReason(null);
      setSessionRestoreError(null);
      setLogoutRevocationFailed(!serverRevoked);
      setExplicitlySignedOut(true);
      queryClient.clear();
      broadcastAuthEvent('SIGNED_OUT');
    }

    return { serverRevoked };
  }, [broadcastAuthEvent, queryClient, session]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      accessToken: session?.accessToken ?? null,
      sessionGeneration,
      authStatus,
      isRestoringSession: authStatus === 'RESTORING',
      isAuthenticated: isValidAuthenticatedSession(session),
      isPreEnrollmentAccount: Boolean(
        session?.user &&
          (session.user.accessScope === 'PRE_ENROLLMENT' || !session.user.accountActivated)
      ),
      sessionInvalidationReason,
      sessionRestoreError,
      logoutRevocationFailed,
      explicitlySignedOut,
      setAuthenticatedSession,
      updateSessionUser,
      clearSessionInvalidationNotice,
      clearLogoutWarning,
      retrySessionRestore,
      signOut,
    }),
    [
      session,
      sessionGeneration,
      authStatus,
      sessionInvalidationReason,
      sessionRestoreError,
      logoutRevocationFailed,
      explicitlySignedOut,
      setAuthenticatedSession,
      updateSessionUser,
      clearSessionInvalidationNotice,
      clearLogoutWarning,
      retrySessionRestore,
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
