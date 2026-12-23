import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Dialog } from '@mui/material';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { resolvePostAuthDestination } from '../../app/configuration/sessionRules';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import {
  AuthModalShell,
  type AuthModalMode,
  type AuthModalOptions,
  type EmbeddedAuthProps,
} from './AuthModalShell';
import {
  buildAuthRoutePath,
  goBackLocalAuthModalState,
  openLocalAuthModalState,
  resolveAuthModeFromPath,
  switchLocalAuthModalState,
  type LocalAuthModalState,
} from './authModalState';
import { LoginPage } from './LoginPage';
import { ActivateClaimPage } from './ActivateClaimPage';
import { RecoveryPage } from './RecoveryPage';

export {
  AuthModalShell,
  resolveAuthModeFromPath,
  type AuthModalMode,
  type AuthModalOptions,
  type EmbeddedAuthProps,
};

interface AuthModalContextValue {
  readonly isOpen: boolean;
  readonly mode: AuthModalMode | null;
  readonly options: AuthModalOptions;
  readonly canGoBack: boolean;
  readonly openAuthModal: (mode: AuthModalMode, options?: AuthModalOptions) => void;
  readonly switchAuthMode: (mode: AuthModalMode, options?: AuthModalOptions) => void;
  readonly goBackInAuthModal: () => void;
  readonly closeAuthModal: () => void;
  readonly dismissAuthModalForPortal: () => void;
}

const AuthModalContext = createContext<AuthModalContextValue | null>(null);

export function AuthModalProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, isRestoringSession, user, session } = useAuth();

  const routeMode = resolveAuthModeFromPath(location.pathname);
  const [localState, setLocalState] = useState<LocalAuthModalState | null>(null);
  const [routeHistory, setRouteHistory] = useState<readonly AuthModalMode[]>([]);
  const [routeOptions, setRouteOptions] = useState<AuthModalOptions>({});

  const prevPathnameRef = useRef(location.pathname);
  const activeMode = routeMode ?? localState?.mode ?? null;
  const activeOptions = routeMode ? routeOptions : localState?.options ?? {};
  const canGoBack = routeMode
    ? routeHistory.length > 0
    : Boolean(localState && localState.history.length > 0);

  // Redirect already-authenticated users away from /auth/login without creating a navigation loop
  useEffect(() => {
    if (!isRestoringSession && isAuthenticated && user && routeMode === 'login') {
      const requestedFrom = (location.state as { from?: string } | null)?.from;
      const fallbackDestination =
        session?.authMode === 'SIMULATION_CODE' ? '/portal/profile' : undefined;
      setLocalState(null);
      setRouteHistory([]);
      setRouteOptions({});
      navigate(resolvePostAuthDestination(user, requestedFrom ?? fallbackDestination), {
        replace: true,
      });
    }
  }, [isRestoringSession, isAuthenticated, user, session?.authMode, routeMode, location.state, navigate]);

  // Synchronize with browser Back/Forward or external route navigation
  useEffect(() => {
    const prevPathname = prevPathnameRef.current;
    if (prevPathname !== location.pathname) {
      prevPathnameRef.current = location.pathname;
      if (routeMode === null) {
        setLocalState(null);
        setRouteHistory([]);
        setRouteOptions({});
      } else {
        // Leaving or moving across /auth/* via browser controls: clear transient local modal overlay
        setLocalState(null);
      }
    }
  }, [location.pathname, routeMode]);

  const openAuthModal = useCallback(
    (nextMode: AuthModalMode, nextOptions: AuthModalOptions = {}) => {
      if (isAuthenticated && user && nextMode === 'login') {
        navigate(resolvePostAuthDestination(user, undefined), { replace: false });
        return;
      }
      if (routeMode !== null) {
        setRouteHistory([]);
        setRouteOptions(nextOptions);
        navigate(buildAuthRoutePath(nextMode), { replace: false, state: location.state });
        return;
      }
      setLocalState(openLocalAuthModalState(nextMode, nextOptions));
    },
    [isAuthenticated, user, routeMode, location.state, navigate]
  );

  const switchAuthMode = useCallback(
    (nextMode: AuthModalMode, nextOptions: AuthModalOptions = {}) => {
      if (routeMode !== null) {
        setRouteHistory((prev) => (routeMode !== nextMode ? [...prev, routeMode] : prev));
        setRouteOptions(nextOptions);
        navigate(buildAuthRoutePath(nextMode), { replace: false, state: location.state });
        return;
      }
      setLocalState((prev) => switchLocalAuthModalState(prev, nextMode, nextOptions));
    },
    [routeMode, location.state, navigate]
  );

  const dismissAuthModalForPortal = useCallback(() => {
    setLocalState(null);
    setRouteHistory([]);
    setRouteOptions({});
  }, []);

  const closeAuthModal = useCallback(() => {
    dismissAuthModalForPortal();
    if (routeMode !== null || location.pathname.startsWith('/auth/')) {
      navigate('/', { replace: true, state: null });
    }
  }, [dismissAuthModalForPortal, routeMode, location.pathname, navigate]);

  const goBackInAuthModal = useCallback(() => {
    if (routeMode !== null) {
      if (routeHistory.length === 0) {
        closeAuthModal();
        return;
      }
      const nextHistory = routeHistory.slice(0, -1);
      const previousMode = routeHistory[routeHistory.length - 1];
      setRouteHistory(nextHistory);
      setRouteOptions({});
      navigate(buildAuthRoutePath(previousMode), { replace: true, state: location.state });
      return;
    }

    setLocalState((prev) => goBackLocalAuthModalState(prev));
  }, [routeMode, routeHistory, closeAuthModal, location.state, navigate]);

  const value = useMemo<AuthModalContextValue>(
    () => ({
      isOpen: Boolean(activeMode),
      mode: activeMode,
      options: activeOptions,
      canGoBack,
      openAuthModal,
      switchAuthMode,
      goBackInAuthModal,
      closeAuthModal,
      dismissAuthModalForPortal,
    }),
    [
      activeMode,
      activeOptions,
      canGoBack,
      openAuthModal,
      switchAuthMode,
      goBackInAuthModal,
      closeAuthModal,
      dismissAuthModalForPortal,
    ]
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
  const {
    isOpen,
    mode,
    options,
    canGoBack,
    switchAuthMode,
    goBackInAuthModal,
    closeAuthModal,
    dismissAuthModalForPortal,
  } = useAuthModal();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevModeRef = useRef<AuthModalMode | null>(null);

  useEffect(() => {
    const prevMode = prevModeRef.current;
    prevModeRef.current = mode;
    if (isOpen && mode && prevMode && prevMode !== mode) {
      const container = containerRef.current;
      if (container && !container.contains(document.activeElement)) {
        container.focus();
      }
    }
  }, [isOpen, mode]);

  return (
    <Dialog
      open={isOpen}
      onClose={closeAuthModal}
      fullWidth
      maxWidth={false}
      aria-labelledby="owbd-auth-modal-title"
      sx={(theme) => ({
        [theme.breakpoints.down('sm')]: {
          '& .MuiDialog-container': {
            alignItems: 'flex-end',
          },
        },
      })}
      slotProps={{
        backdrop: {
          sx: {
            backgroundColor: 'rgba(23, 43, 54, 0.52)',
            backdropFilter: 'blur(3px)',
          },
        },
        paper: {
          elevation: 0,
          ref: containerRef,
          tabIndex: -1,
          sx: (theme) => ({
            width: '100%',
            maxWidth: 560,
            m: 2.5,
            height: 'auto',
            maxHeight: 'calc(100dvh - 40px)',
            borderRadius: `${DESIGN_TOKENS.radius.lg}px`,
            overflow: 'hidden',
            border: `1px solid ${DESIGN_TOKENS.colors.border}`,
            boxShadow: '0 20px 56px rgba(23, 43, 54, 0.2)',
            outline: 'none',
            [theme.breakpoints.down('sm')]: {
              width: '100%',
              maxWidth: '100%',
              m: 0,
              maxHeight: 'calc(100dvh - 16px)',
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              borderBottom: 'none',
              borderLeft: 'none',
              borderRight: 'none',
            },
          }),
        },
      }}
    >
      {mode === 'login' && (
        <LoginPage
          embeddedInModal
          initialIdentifier={options.initialIdentifier}
          onBack={canGoBack ? goBackInAuthModal : undefined}
          onClose={closeAuthModal}
          onAuthSuccessClose={dismissAuthModalForPortal}
          onSwitchMode={switchAuthMode}
        />
      )}
      {mode === 'activate' && (
        <ActivateClaimPage
          embeddedInModal
          initialIdentifier={options.initialIdentifier}
          onBack={canGoBack ? goBackInAuthModal : undefined}
          onClose={closeAuthModal}
          onAuthSuccessClose={dismissAuthModalForPortal}
          onSwitchMode={switchAuthMode}
        />
      )}
      {mode === 'recovery' && (
        <RecoveryPage
          embeddedInModal
          initialIdentifier={options.initialIdentifier}
          onBack={canGoBack ? goBackInAuthModal : undefined}
          onClose={closeAuthModal}
          onAuthSuccessClose={dismissAuthModalForPortal}
          onSwitchMode={switchAuthMode}
        />
      )}
    </Dialog>
  );
}
