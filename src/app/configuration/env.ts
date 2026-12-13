export interface AppRuntimeConfig {
  readonly apiBaseUrl: string;
  readonly isProduction: boolean;
  readonly useDevSandbox: boolean;
  readonly appVersion: string;
}

const metaEnv = (import.meta as { env?: Record<string, string | boolean | undefined> }).env ?? {};
const isProduction = Boolean(metaEnv.PROD);
const configuredApiBaseUrl = String(metaEnv.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const envSandboxFlag = metaEnv.VITE_ENABLE_DEV_SANDBOX !== 'false';

/**
 * Production safeguard:
 * - Production builds NEVER enable the development sandbox fallback.
 * - Development builds only use the isolated sandbox adapter when no external
 *   VITE_API_BASE_URL is configured and VITE_ENABLE_DEV_SANDBOX is not 'false'.
 */
export const appConfig: AppRuntimeConfig = {
  apiBaseUrl: configuredApiBaseUrl,
  isProduction,
  useDevSandbox: !isProduction && !configuredApiBaseUrl && envSandboxFlag,
  appVersion: 'R3.2.0',
};

export const BRAND_ASSETS = {
  heroCorridor: '/src/assets/images/hero_citizen_corridor_1797139517538.jpg',
  wellbeingBanner: '/src/assets/images/wellbeing_guidance_banner_1797139517618.jpg',
  officeCoordination: '/src/assets/images/office_coordination_editorial_1797139519540.jpg',
} as const;
