export type ApiConfigurationStatus =
  | 'DEV_SANDBOX'
  | 'CONFIGURED_REMOTE'
  | 'MISSING_PRODUCTION_API_URL'
  | 'INVALID_API_URL';

export interface AppRuntimeConfig {
  readonly apiBaseUrl: string;
  readonly isProduction: boolean;
  readonly useDevSandbox: boolean;
  readonly configurationStatus: ApiConfigurationStatus;
  readonly configurationIssue: string | null;
  readonly appVersion: string;
}

export function validateConfiguredApiUrl(
  rawValue: string,
  isProduction: boolean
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

  return {
    validUrl: parsed.toString().replace(/\/+$/, ''),
    issue: null,
  };
}

export function evaluateApiConfiguration(
  env: Record<string, string | boolean | undefined>
): AppRuntimeConfig {
  const isProduction = Boolean(env.PROD);
  const rawApiBaseUrl = String(env.VITE_API_BASE_URL ?? '');
  const envSandboxFlag = env.VITE_ENABLE_DEV_SANDBOX !== 'false';
  const { validUrl, issue } = validateConfiguredApiUrl(rawApiBaseUrl, isProduction);

  if (issue) {
    return {
      apiBaseUrl: '',
      isProduction,
      useDevSandbox: false,
      configurationStatus: 'INVALID_API_URL',
      configurationIssue: issue,
      appVersion: 'R3.2.0',
    };
  }

  if (validUrl) {
    return {
      apiBaseUrl: validUrl,
      isProduction,
      useDevSandbox: false,
      configurationStatus: 'CONFIGURED_REMOTE',
      configurationIssue: null,
      appVersion: 'R3.2.0',
    };
  }

  // Production builds NEVER enable development sandbox fallback and NEVER guess a candidate URL.
  if (isProduction) {
    return {
      apiBaseUrl: '',
      isProduction: true,
      useDevSandbox: false,
      configurationStatus: 'MISSING_PRODUCTION_API_URL',
      configurationIssue:
        'Authoritative Citizen API URL (VITE_API_BASE_URL) is not configured for production.',
      appVersion: 'R3.2.0',
    };
  }

  if (!envSandboxFlag) {
    return {
      apiBaseUrl: '',
      isProduction: false,
      useDevSandbox: false,
      configurationStatus: 'MISSING_PRODUCTION_API_URL',
      configurationIssue:
        'Development sandbox is disabled and VITE_API_BASE_URL is not configured.',
      appVersion: 'R3.2.0',
    };
  }

  return {
    apiBaseUrl: '',
    isProduction: false,
    useDevSandbox: true,
    configurationStatus: 'DEV_SANDBOX',
    configurationIssue: null,
    appVersion: 'R3.2.0',
  };
}

const metaEnv = (import.meta as { env?: Record<string, string | boolean | undefined> }).env ?? {};

export const appConfig: AppRuntimeConfig = evaluateApiConfiguration(metaEnv);

export const BRAND_ASSETS = {
  heroCorridor: `${String(metaEnv.BASE_URL ?? '/')}src/assets/images/hero_citizen_corridor_1797139517538.jpg`,
  wellbeingBanner: `${String(metaEnv.BASE_URL ?? '/')}src/assets/images/wellbeing_guidance_banner_1797139517618.jpg`,
  officeCoordination: `${String(metaEnv.BASE_URL ?? '/')}src/assets/images/office_coordination_editorial_1797139519540.jpg`,
} as const;
