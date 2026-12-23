export type AuthModalMode = 'login' | 'activate' | 'recovery';

export interface AuthModalOptions {
  /**
   * Transient, in-memory handoff identifier (e.g., pre-filling Sign In after recovery completion).
   * Must never hold passwords or secret tokens and must never be persisted to browser storage.
   */
  readonly initialIdentifier?: string;
}

export interface LocalAuthModalState {
  readonly mode: AuthModalMode;
  readonly history: readonly AuthModalMode[];
  readonly options: AuthModalOptions;
}

const AUTH_ROUTE_MODE_MAP: Record<string, AuthModalMode> = {
  '/auth/login': 'login',
  '/auth/activate': 'activate',
  '/auth/recovery': 'recovery',
};

export function resolveAuthModeFromPath(pathname: string): AuthModalMode | null {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return AUTH_ROUTE_MODE_MAP[normalized] ?? null;
}

export function buildAuthRoutePath(mode: AuthModalMode): string {
  return `/auth/${mode}`;
}

export function openLocalAuthModalState(
  nextMode: AuthModalMode,
  nextOptions: AuthModalOptions = {}
): LocalAuthModalState {
  return {
    mode: nextMode,
    history: [],
    options: nextOptions,
  };
}

export function switchLocalAuthModalState(
  current: LocalAuthModalState | null,
  nextMode: AuthModalMode,
  nextOptions: AuthModalOptions = {}
): LocalAuthModalState {
  const nextHistory =
    current && current.mode !== nextMode ? [...current.history, current.mode] : current?.history ?? [];
  return {
    mode: nextMode,
    history: nextHistory,
    options: nextOptions,
  };
}

export function goBackLocalAuthModalState(
  current: LocalAuthModalState | null
): LocalAuthModalState | null {
  if (!current || current.history.length === 0) {
    return null;
  }
  const nextHistory = current.history.slice(0, -1);
  const previousMode = current.history[current.history.length - 1];
  return {
    mode: previousMode,
    history: nextHistory,
    options: {},
  };
}

export interface ActivateDeepLinkParams {
  readonly claimCode: string;
  readonly passport: string;
  readonly email: string;
  readonly expired: boolean;
  readonly invalid: boolean;
}

export function parseActivateDeepLinkParams(
  search: string,
  useDevSandbox: boolean
): ActivateDeepLinkParams {
  const params = new URLSearchParams(search);
  const rawToken = (params.get('token') ?? '').trim();
  const rawClaimCode = (params.get('claimCode') ?? '').trim();
  const claimCode = useDevSandbox
    ? (rawClaimCode || rawToken).toUpperCase()
    : rawToken || rawClaimCode;
  const passport = useDevSandbox ? (params.get('passport') ?? '').trim().toUpperCase() : '';
  const email = useDevSandbox ? (params.get('email') ?? '').trim() : '';
  const errorStatus = (params.get('error') ?? params.get('status') ?? '').toLowerCase();
  return {
    claimCode,
    passport,
    email,
    expired: params.get('expired') === '1' || errorStatus === 'expired',
    invalid: errorStatus === 'invalid',
  };
}

export interface RecoveryDeepLinkParams {
  readonly token: string;
  readonly identifier: string;
  readonly expiresAt: string;
  readonly expired: boolean;
  readonly invalid: boolean;
  readonly initialStep: 'REQUEST' | 'CONFIRM';
  readonly initialSecondsLeft: number;
}

export function parseRecoveryDeepLinkParams(
  search: string,
  nowMs: number = Date.now()
): RecoveryDeepLinkParams {
  const params = new URLSearchParams(search);
  const errorStatus = (params.get('error') ?? params.get('status') ?? '').toLowerCase();
  const expiredFlag = params.get('expired') === '1' || errorStatus === 'expired';
  const invalidFlag = errorStatus === 'invalid';
  const token = (params.get('token') ?? '').trim();
  const identifier = (params.get('identifier') ?? '').trim();
  const rawExpiresAt = (params.get('expiresAt') ?? '').trim();
  const expiresMs = rawExpiresAt ? Date.parse(rawExpiresAt) : Number.NaN;
  const tokenAlreadyExpired = Boolean(token && !Number.isNaN(expiresMs) && expiresMs <= nowMs);
  const expired = expiredFlag || tokenAlreadyExpired;

  const initialStep: 'REQUEST' | 'CONFIRM' =
    token && !expired && !invalidFlag ? 'CONFIRM' : 'REQUEST';

  const resolvedExpiresAt =
    initialStep === 'CONFIRM'
      ? rawExpiresAt || new Date(nowMs + 10 * 60 * 1000).toISOString()
      : '';
  const initialSecondsLeft =
    initialStep === 'CONFIRM' && resolvedExpiresAt
      ? Math.max(0, Math.floor((Date.parse(resolvedExpiresAt) - nowMs) / 1000))
      : 0;

  return {
    token: initialStep === 'CONFIRM' ? token : '',
    identifier,
    expiresAt: resolvedExpiresAt,
    expired,
    invalid: invalidFlag,
    initialStep,
    initialSecondsLeft,
  };
}

export function formatRecoveryCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export type SimulationAuthStep =
  | 'login'
  | 'activateFirstTime'
  | 'setPassword'
  | 'recoveryUnavailable';

export function resolveInitialSimulationStep(): SimulationAuthStep {
  return 'login';
}

export function resolveSimulationBackStep(current: SimulationAuthStep): SimulationAuthStep | null {
  switch (current) {
    case 'setPassword':
      return 'activateFirstTime';
    case 'activateFirstTime':
    case 'recoveryUnavailable':
      return 'login';
    case 'login':
    default:
      return null;
  }
}

export function resolveFirstTimeNextStep(next: 'CREATE_PASSWORD' | 'LOGIN'): SimulationAuthStep {
  return next === 'CREATE_PASSWORD' ? 'setPassword' : 'login';
}

export function isProductionLoginRouteUnavailable(config: {
  readonly useDevSandbox: boolean;
  readonly simulationIntegrationMode: boolean;
  readonly configurationStatus: string;
}): boolean {
  return (
    !config.useDevSandbox &&
    !config.simulationIntegrationMode &&
    config.configurationStatus === 'CONFIGURED_REMOTE'
  );
}
