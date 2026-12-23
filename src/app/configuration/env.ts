export type ApiConfigurationStatus =
  | 'DEV_SANDBOX'
  | 'CONFIGURED_REMOTE'
  | 'MISSING_PRODUCTION_API_URL'
  | 'INVALID_API_URL';

export type ApiCredentialsMode = 'omit' | 'same-origin' | 'include';

export interface AppRuntimeConfig {
  readonly apiBaseUrl: string;
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
  readonly managedAuthReady: boolean;
  readonly credentialsMode: ApiCredentialsMode;
  readonly isProduction: boolean;
  readonly useDevSandbox: boolean;
  /** Explicit simulation login integration; production requires its release flag and pinned API. */
  readonly simulationIntegrationMode: boolean;
  readonly configurationStatus: ApiConfigurationStatus;
  readonly configurationIssue: string | null;
  readonly appVersion: string;
}

export const APPROVED_PRODUCTION_SUPABASE_HOST = 'kxnwyeqyutuedowmrjll.supabase.co';
export const APPROVED_MANAGED_AUTH_ORIGIN = 'https://kxnwyeqyutuedowmrjll.supabase.co';
export const APPROVED_PRODUCTION_API_PATH = '/functions/v1/owbd-api';
export const APPROVED_PRODUCTION_API_URL = `https://${APPROVED_PRODUCTION_SUPABASE_HOST}${APPROVED_PRODUCTION_API_PATH}`;
export const APPROVED_CANDIDATE_API_PATH = '/functions/v1/owbd-api-candidate';
export const APPROVED_CANDIDATE_API_URL = `https://${APPROVED_PRODUCTION_SUPABASE_HOST}${APPROVED_CANDIDATE_API_PATH}`;

export function isApprovedCandidateApiUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim().replace(/\/+$/, ''));
    if (
      parsed.protocol !== 'https:' ||
      parsed.username ||
      parsed.password ||
      parsed.hostname.toLowerCase() !== APPROVED_PRODUCTION_SUPABASE_HOST
    ) {
      return false;
    }
    return (
      parsed.pathname === APPROVED_CANDIDATE_API_PATH ||
      parsed.pathname.startsWith(`${APPROVED_CANDIDATE_API_PATH}/`)
    );
  } catch {
    return false;
  }
}

export function isApprovedProductionHost(
  hostname: string,
  extraAllowedHosts: readonly string[] = []
): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  if (host === APPROVED_PRODUCTION_SUPABASE_HOST) {
    return true;
  }
  // Reject any other *.supabase.co project ref
  if (host.endsWith('.supabase.co')) {
    return false;
  }
  if (host === 'oneworldbd.com' || host.endsWith('.oneworldbd.com') || host.endsWith('.oneworldbd.example')) {
    return true;
  }
  return extraAllowedHosts.some((allowed) => allowed.trim().toLowerCase() === host);
}

export function validateConfiguredApiUrl(
  rawValue: string,
  isProduction: boolean,
  extraAllowedHosts: readonly string[] = [],
  options?: { readonly allowCandidateSimulation?: boolean }
): { validUrl: string; issue: string | null } {
  const trimmed = rawValue.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { validUrl: '', issue: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      validUrl: '',
      issue: 'Configured VITE_API_BASE_URL is not a valid absolute URL.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      validUrl: '',
      issue: 'VITE_API_BASE_URL must not contain embedded credentials.',
    };
  }

  if (parsed.search || parsed.hash) {
    return {
      validUrl: '',
      issue: 'VITE_API_BASE_URL must not include query strings or hash fragments.',
    };
  }

  const isLocalDevHttp =
    !isProduction &&
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

  if (parsed.protocol !== 'https:' && !isLocalDevHttp) {
    return {
      validUrl: '',
      issue: isProduction
        ? 'Production VITE_API_BASE_URL must use HTTPS.'
        : 'Configured VITE_API_BASE_URL must use HTTPS (or http://localhost in development).',
    };
  }

  const allowExactCandidate =
    !isProduction &&
    Boolean(options?.allowCandidateSimulation) &&
    parsed.protocol === 'https:' &&
    parsed.hostname.toLowerCase() === APPROVED_PRODUCTION_SUPABASE_HOST &&
    parsed.pathname === APPROVED_CANDIDATE_API_PATH;

  if (
    /\/functions\/v1\/owbd-api-(candidate|acceptance)(\/|$)/i.test(parsed.pathname) &&
    !allowExactCandidate
  ) {
    return {
      validUrl: '',
      issue: 'VITE_API_BASE_URL must not target candidate or acceptance Edge Functions.',
    };
  }

  if (/\.supabase\.co$/i.test(parsed.hostname)) {
    if (parsed.hostname.toLowerCase() !== APPROVED_PRODUCTION_SUPABASE_HOST) {
      return {
        validUrl: '',
        issue: 'VITE_API_BASE_URL targets an unapproved Supabase project ref.',
      };
    }
    const allowedSupabasePath =
      parsed.pathname === '' ||
      parsed.pathname === '/' ||
      parsed.pathname === APPROVED_PRODUCTION_API_PATH ||
      allowExactCandidate;
    if (!allowedSupabasePath) {
      return {
        validUrl: '',
        issue: 'Supabase VITE_API_BASE_URL must target the authoritative /functions/v1/owbd-api path.',
      };
    }
  } else if (isProduction && !isApprovedProductionHost(parsed.hostname, extraAllowedHosts)) {
    return {
      validUrl: '',
      issue: 'Production VITE_API_BASE_URL must target an approved One World.BD Citizen origin.',
    };
  }

  return {
    validUrl: parsed.toString().replace(/\/+$/, ''),
    issue: null,
  };
}

export function validateConfiguredSupabaseUrl(
  rawValue: string,
  isProduction: boolean,
  extraAllowedHosts: readonly string[] = []
): { validUrl: string; issue: string | null } {
  const baseCheck = validateConfiguredApiUrl(rawValue, isProduction, extraAllowedHosts);
  if (baseCheck.issue || !baseCheck.validUrl) {
    return {
      validUrl: baseCheck.validUrl,
      issue: baseCheck.issue
        ? baseCheck.issue.replace(/VITE_API_BASE_URL/g, 'VITE_SUPABASE_URL')
        : null,
    };
  }

  const parsed = new URL(baseCheck.validUrl);
  if (parsed.pathname && parsed.pathname !== '/') {
    return {
      validUrl: '',
      issue: 'VITE_SUPABASE_URL must be a root project origin without a subpath.',
    };
  }

  return baseCheck;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
    const decoded =
      typeof atob === 'function'
        ? atob(normalized + pad)
        : Buffer.from(normalized + pad, 'base64').toString('utf8');
    const parsed = JSON.parse(decoded);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Ensures only a public publishable/anon key is ever accepted in frontend configuration.
 * Strictly rejects Supabase service_role JWTs or secret keys so private credentials can never leak.
 */
export function validateSupabaseAnonKey(rawKey: string): { validKey: string; issue: string | null } {
  const trimmed = rawKey.trim();
  if (!trimmed) {
    return { validKey: '', issue: null };
  }
  if (/^sb_secret_/i.test(trimmed) || /service_role/i.test(trimmed)) {
    return {
      validKey: '',
      issue: 'Service-role or secret keys are strictly forbidden in frontend configuration.',
    };
  }
  const parts = trimmed.split('.');
  if (parts.length === 3) {
    const payload = decodeBase64UrlJson(parts[1]);
    if (payload && typeof payload.role === 'string' && payload.role.toLowerCase() === 'service_role') {
      return {
        validKey: '',
        issue: 'Service-role JWT credentials are strictly forbidden in frontend configuration.',
      };
    }
  }
  return { validKey: trimmed, issue: null };
}

function resolveCredentialsMode(
  rawMode: string | undefined,
  apiBaseUrl: string
): ApiCredentialsMode {
  const normalized = (rawMode ?? '').trim().toLowerCase();
  if (normalized === 'include' || normalized === 'same-origin' || normalized === 'omit') {
    return normalized;
  }
  // Supabase Edge Functions respond with Access-Control-Allow-Origin: * and use Bearer JWT + apikey;
  // sending credentials: 'include' fails browser CORS preflight against wildcard ACAO.
  if (apiBaseUrl && /\.supabase\.co(\/|$)/i.test(apiBaseUrl)) {
    return 'omit';
  }
  return 'include';
}

export const APP_VERSION = 'R3.2.2';
export const APP_REVISION = 'B01-V1.6';

export function evaluateApiConfiguration(
  env: Record<string, string | boolean | undefined>
): AppRuntimeConfig {
  const isProduction = Boolean(env.PROD);
  const releaseChannel = String(env.VITE_RELEASE_CHANNEL ?? '').trim().toLowerCase();
  const candidateSimulationOptIn =
    !isProduction &&
    releaseChannel !== 'certified-production' &&
    String(env.VITE_ENABLE_CANDIDATE_SIMULATION_MODE ?? '').trim().toLowerCase() === 'true';
  const productionSimulationLoginOptIn =
    isProduction &&
    String(env.VITE_ENABLE_PRODUCTION_SIMULATION_LOGIN ?? '').trim().toLowerCase() === 'true';

  const rawApiBaseUrl = String(env.VITE_API_BASE_URL ?? '');
  const rawSupabaseUrl = String(env.VITE_SUPABASE_URL ?? '');
  const rawSupabaseAnonKey = String(env.VITE_SUPABASE_ANON_KEY ?? '');
  const rawCredentialsMode =
    typeof env.VITE_API_CREDENTIALS_MODE === 'string' ? env.VITE_API_CREDENTIALS_MODE : undefined;
  const envSandboxFlag = env.VITE_ENABLE_DEV_SANDBOX !== 'false';
  const extraAllowedHosts = String(env.VITE_ALLOWED_API_ORIGINS ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);

  const { validUrl, issue } = validateConfiguredApiUrl(
    rawApiBaseUrl,
    isProduction,
    extraAllowedHosts,
    { allowCandidateSimulation: candidateSimulationOptIn }
  );
  const supabaseUrlCheck = validateConfiguredSupabaseUrl(
    rawSupabaseUrl,
    isProduction,
    extraAllowedHosts
  );
  const supabaseKeyCheck = validateSupabaseAnonKey(rawSupabaseAnonKey);

  if (issue) {
    return {
      apiBaseUrl: '',
      supabaseUrl: '',
      supabaseAnonKey: '',
      managedAuthReady: false,
      credentialsMode: 'omit',
      isProduction,
      useDevSandbox: false,
      simulationIntegrationMode: false,
      configurationStatus: 'INVALID_API_URL',
      configurationIssue: issue,
      appVersion: APP_VERSION,
    };
  }

  if (supabaseUrlCheck.issue) {
    return {
      apiBaseUrl: '',
      supabaseUrl: '',
      supabaseAnonKey: '',
      managedAuthReady: false,
      credentialsMode: 'omit',
      isProduction,
      useDevSandbox: false,
      simulationIntegrationMode: false,
      configurationStatus: 'INVALID_API_URL',
      configurationIssue: supabaseUrlCheck.issue.replace('VITE_API_BASE_URL', 'VITE_SUPABASE_URL'),
      appVersion: APP_VERSION,
    };
  }

  if (supabaseKeyCheck.issue) {
    return {
      apiBaseUrl: '',
      supabaseUrl: '',
      supabaseAnonKey: '',
      managedAuthReady: false,
      credentialsMode: 'omit',
      isProduction,
      useDevSandbox: false,
      simulationIntegrationMode: false,
      configurationStatus: 'INVALID_API_URL',
      configurationIssue: supabaseKeyCheck.issue,
      appVersion: APP_VERSION,
    };
  }

  const managedAuthReady = Boolean(supabaseUrlCheck.validUrl && supabaseKeyCheck.validKey);
  const simulationIntegrationMode =
    (candidateSimulationOptIn && validUrl === APPROVED_CANDIDATE_API_URL) ||
    (productionSimulationLoginOptIn && validUrl === APPROVED_PRODUCTION_API_URL);

  if (validUrl || managedAuthReady) {
    return {
      apiBaseUrl: validUrl,
      supabaseUrl: supabaseUrlCheck.validUrl,
      supabaseAnonKey: supabaseKeyCheck.validKey,
      managedAuthReady,
      credentialsMode: resolveCredentialsMode(rawCredentialsMode, validUrl),
      isProduction,
      useDevSandbox: false,
      simulationIntegrationMode,
      configurationStatus: 'CONFIGURED_REMOTE',
      configurationIssue: null,
      appVersion: APP_VERSION,
    };
  }

  // Production builds NEVER enable development sandbox fallback and NEVER guess a candidate URL.
  if (isProduction) {
    return {
      apiBaseUrl: '',
      supabaseUrl: '',
      supabaseAnonKey: '',
      managedAuthReady: false,
      credentialsMode: 'omit',
      isProduction: true,
      useDevSandbox: false,
      simulationIntegrationMode: false,
      configurationStatus: 'MISSING_PRODUCTION_API_URL',
      configurationIssue:
        'Authoritative Citizen API URL (VITE_API_BASE_URL) is not configured for production.',
      appVersion: APP_VERSION,
    };
  }

  if (!envSandboxFlag) {
    return {
      apiBaseUrl: '',
      supabaseUrl: '',
      supabaseAnonKey: '',
      managedAuthReady: false,
      credentialsMode: 'omit',
      isProduction: false,
      useDevSandbox: false,
      simulationIntegrationMode: false,
      configurationStatus: 'MISSING_PRODUCTION_API_URL',
      configurationIssue:
        'Development sandbox is disabled and VITE_API_BASE_URL is not configured.',
      appVersion: APP_VERSION,
    };
  }

  return {
    apiBaseUrl: '',
    supabaseUrl: '',
    supabaseAnonKey: '',
    managedAuthReady: false,
    credentialsMode: 'include',
    isProduction: false,
    useDevSandbox: true,
    simulationIntegrationMode: false,
    configurationStatus: 'DEV_SANDBOX',
    configurationIssue: null,
    appVersion: APP_VERSION,
  };
}

const metaEnv = (import.meta as { env?: Record<string, string | boolean | undefined> }).env ?? {};

export const appConfig: AppRuntimeConfig = evaluateApiConfiguration(metaEnv);

export const BRAND_ASSETS = {
  heroCorridor: `${String(metaEnv.BASE_URL ?? '/')}src/assets/images/hero_citizen_corridor_1797139517538.jpg`,
  heroCorridorArch: `${String(metaEnv.BASE_URL ?? '/')}src/assets/images/hero_dhaka_belgrade_arch_1798007013208.jpg`,
  dossierOfficeDesk: `${String(metaEnv.BASE_URL ?? '/')}src/assets/images/dossier_office_desk_arch_1798007013254.jpg`,
  wellbeingBanner: `${String(metaEnv.BASE_URL ?? '/')}src/assets/images/wellbeing_guidance_banner_1797139517618.jpg`,
  officeCoordination: `${String(metaEnv.BASE_URL ?? '/')}src/assets/images/office_coordination_editorial_1797139519540.jpg`,
} as const;
