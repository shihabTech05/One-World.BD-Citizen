import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Dialog } from '@mui/material';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { resolvePostAuthDestination } from '../../app/configuration/sessionRules';
import {
  AuthModalShell,
  type AuthModalMode,
  type AuthModalOptions,
  type EmbeddedAuthProps,
} from './AuthModalShell';
import { LoginPage } from './LoginPage';
import { RegisterPage } from './RegisterPage';
import { ActivateClaimPage } from './ActivateClaimPage';
import { RecoveryPage } from './RecoveryPage';

export { AuthModalShell, type AuthModalMode, type AuthModalOptions, type EmbeddedAuthProps };

interface AuthModalContextValue {
  readonly isOpen: boolean;
  readonly mode: AuthModalMode | null;
  readonly options: AuthModalOptions;
  readonly openAuthModal: (mode: AuthModalMode, options?: AuthModalOptions) => void;
  readonly switchAuthMode: (mode: AuthModalMode, options?: AuthModalOptions) => void;
  readonly goBackInAuthModal: () => void;
  readonly closeAuthModal: () => void;
}

const AuthModalContext = createContext<AuthModalContextValue | null>(null);

const AUTH_ROUTE_MODE_MAP: Record<string, AuthModalMode> = {
  '/auth/login': 'login',
  '/auth/register': 'register',
  '/auth/activate': 'activate',
  '/auth/recovery': 'recovery',
};

export function resolveAuthModeFromPath(pathname: string): AuthModalMode | null {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return AUTH_ROUTE_MODE_MAP[normalized] ?? null;
}

export function AuthModalProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, isRestoringSession, user } = useAuth();

  const routeMode = resolveAuthModeFromPath(location.pathname);
  const [localMode, setLocalMode] = useState<AuthModalMode | null>(null);
  const [options, setOptions] = useState<AuthModalOptions>({});
  const [history, setHistory] = useState<AuthModalMode[]>([]);

  const activeMode = localMode ?? routeMode;

  useEffect(() => {
    if (
      !isRestoringSession &&
      isAuthenticated &&
      user &&
      (routeMode === 'login' || routeMode === 'register')
    ) {
      const requestedFrom = (location.state as { from?: string } | null)?.from;
      setLocalMode(null);
      setHistory([]);
      navigate(resolvePostAuthDestination(user, requestedFrom), { replace: true });
    }
  }, [isRestoringSession, isAuthenticated, user, routeMode, location.state, navigate]);

  useEffect(() => {
    if (!routeMode) return;
    const params = new URLSearchParams(location.search);
    const nextOptions: AuthModalOptions = {};
    if (routeMode === 'register') {
      const typeParam = params.get('type');
      if (typeParam === 'COMPANY' || typeParam === 'INDIVIDUAL') {
        Object.assign(nextOptions, { accountType: typeParam });
      }
      const emailParam = params.get('email')?.trim();
      if (emailParam) {
        Object.assign(nextOptions, {
          verifyEmail: emailParam,
          verifyStep: params.get('verify') === '1',
        });
      }
    }
    if (Object.keys(nextOptions).length > 0) {
      setOptions(nextOptions);
    }
    setLocalMode(routeMode);
  }, [routeMode, location.search]);

  const openAuthModal = useCallback(
    (nextMode: AuthModalMode, nextOptions: AuthModalOptions = {}) => {
      if (isAuthenticated && user && (nextMode === 'login' || nextMode === 'register')) {
        navigate(resolvePostAuthDestination(user, undefined), { replace: false });
        return;
      }
      setHistory([]);
      setOptions(nextOptions);
      setLocalMode(nextMode);
    },
    [isAuthenticated, user, navigate]
  );

  const switchAuthMode = useCallback(
    (nextMode: AuthModalMode, nextOptions: AuthModalOptions = {}) => {
      setHistory((prev) => (activeMode && activeMode !== nextMode ? [...prev, activeMode] : prev));
      setOptions(nextOptions);
      setLocalMode(nextMode);
    },
    [activeMode]
  );

  const closeAuthModal = useCallback(() => {
    setLocalMode(null);
    setHistory([]);
    setOptions({});
    if (location.pathname.startsWith('/auth/')) {
      navigate('/', { replace: true });
    }
  }, [location.pathname, navigate]);

  const goBackInAuthModal = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) {
        setLocalMode(null);
        setOptions({});
        if (location.pathname.startsWith('/auth/')) {
          navigate('/', { replace: true });
        }
        return [];
      }
      const next = [...prev];
      const previousMode = next.pop() ?? null;
      setLocalMode(previousMode);
      return next;
    });
  }, [location.pathname, navigate]);

  const value = useMemo<AuthModalContextValue>(
    () => ({
      isOpen: Boolean(activeMode),
      mode: activeMode,
      options,
      openAuthModal,
      switchAuthMode,
      goBackInAuthModal,
      closeAuthModal,
    }),
    [activeMode, options, openAuthModal, switchAuthMode, goBackInAuthModal, closeAuthModal]
  );

  return (
    <AuthModalContext.Provider value={value}>
      {children}
      <AuthModal />
    </AuthModalContext.Provider>
  );
}

export function useAuthModal(): AuthModalContextValue {
  const ctx = useContext(AuthModalContext);
  if (!ctx) {
    throw new Error('useAuthModal must be used within AuthModalProvider');
  }
  return ctx;
}

export function AuthModal() {
  const { isOpen, mode, options, switchAuthMode, goBackInAuthModal, closeAuthModal } =
    useAuthModal();

  const isWideMode = mode === 'register';

  return (
    <Dialog
      open={isOpen}
      onClose={closeAuthModal}
      fullWidth
      maxWidth={false}
      aria-labelledby="owbd-auth-modal-title"
      slotProps={{
        backdrop: {
          sx: {
            backgroundColor: 'rgba(15, 23, 42, 0.52)',
            backdropFilter: 'blur(3px)',
          },
        },
        paper: {
          elevation: 0,
          sx: {
            width: '100%',
            maxWidth: isWideMode ? 620 : 580,
            m: { xs: 1.5, sm: 2.5 },
            borderRadius: '20px',
            overflow: 'hidden',
            border: '1px solid',
            borderColor: 'rgba(15, 23, 42, 0.08)',
            boxShadow: '0 24px 64px rgba(15, 23, 42, 0.22)',
          },
        },
      }}
    >
      {mode === 'login' && (
        <LoginPage
          embeddedInModal
          onBack={goBackInAuthModal}
          onClose={closeAuthModal}
          onSwitchMode={switchAuthMode}
        />
      )}
      {mode === 'register' && (
        <RegisterPage
          embeddedInModal
          onBack={goBackInAuthModal}
          onClose={closeAuthModal}
          onSwitchMode={switchAuthMode}
          initialAccountType={options.accountType}
          initialVerifyEmail={options.verifyEmail}
          initialVerifyStep={options.verifyStep}
        />
      )}
      {mode === 'activate' && (
        <ActivateClaimPage
          embeddedInModal
          onBack={goBackInAuthModal}
          onClose={closeAuthModal}
          onSwitchMode={switchAuthMode}
        />
      )}
      {mode === 'recovery' && (
        <RecoveryPage
          embeddedInModal
          onBack={goBackInAuthModal}
          onClose={closeAuthModal}
          onSwitchMode={switchAuthMode}
        />
      )}
    </Dialog>
  );
}
