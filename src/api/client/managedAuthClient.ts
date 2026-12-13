import { appConfig } from '../../app/configuration/env';
import { normalizeLanguageCode } from '../../localization/i18next';
import { CITIZEN_API_OPERATIONS, type ApiOperationContract } from '../contracts/operations';
import {
  isPlainObject,
  parseJwtExpiryIso,
  validateCitizenPermissions,
} from '../contracts/runtimeValidators';
import type {
  AccountType,
  AuthRecoveryConfirmResponse,
  AuthRecoveryRequestResponse,
  AuthResendVerificationResponse,
  AuthSession,
  AuthUserProfile,
} from '../contracts/types';
import { ApiClientError, normalizeApiErrorEnvelope, unwrapApiResponseEnvelope } from './httpClient';

interface SupabaseUserPayload {
  id: string;
  email?: string;
  phone?: string;
  email_confirmed_at?: string | null;
  phone_confirmed_at?: string | null;
  banned_until?: string | null;
  user_metadata?: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
}

interface SupabaseAuthTokenPayload {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
  user?: SupabaseUserPayload;
}

const STAFF_ROLES = new Set([
  'SUPER_ADMIN',
  'BD_OFFICE_ADMIN',
  'BD_OFFICER',
  'RS_OFFICE_ADMIN',
  'RS_OFFICER',
  'RS_RELEASER',
  'INSPECTOR',
  'ADMIN',
]);

function isStaffOnlyAccount(user: SupabaseUserPayload): boolean {
  const role = String(
    user.app_metadata?.role ?? user.app_metadata?.owbd_role ?? user.app_metadata?.staff_role ?? ''
  )
    .trim()
    .toUpperCase();
  return Boolean(role && STAFF_ROLES.has(role));
}

function validateSupabaseUserPayload(raw: unknown, operationId: string): SupabaseUserPayload {
  if (!isPlainObject(raw) || typeof raw.id !== 'string' || !raw.id.trim()) {
    throw new ApiClientError({
      code: 'UNEXPECTED_RESPONSE',
      message: 'Managed Auth user response is malformed or missing user id.',
      operationId,
      statusCode: 502,
    });
  }
  return {
    id: raw.id.trim(),
    email: typeof raw.email === 'string' ? raw.email : undefined,
    phone: typeof raw.phone === 'string' ? raw.phone : undefined,
    email_confirmed_at:
      typeof raw.email_confirmed_at === 'string' ? raw.email_confirmed_at : null,
    phone_confirmed_at:
      typeof raw.phone_confirmed_at === 'string' ? raw.phone_confirmed_at : null,
    banned_until: typeof raw.banned_until === 'string' ? raw.banned_until : null,
    user_metadata: isPlainObject(raw.user_metadata) ? raw.user_metadata : {},
    app_metadata: isPlainObject(raw.app_metadata) ? raw.app_metadata : {},
  };
}

function validateSupabaseTokenPayload(
  raw: unknown,
  operationId: string
): SupabaseAuthTokenPayload {
  if (!isPlainObject(raw)) {
    throw new ApiClientError({
      code: 'UNEXPECTED_RESPONSE',
      message: 'Managed Auth token response is not an object.',
      operationId,
      statusCode: 502,
    });
  }
  return {
    access_token: typeof raw.access_token === 'string' ? raw.access_token : undefined,
    refresh_token: typeof raw.refresh_token === 'string' ? raw.refresh_token : undefined,
    expires_in: typeof raw.expires_in === 'number' ? raw.expires_in : undefined,
    expires_at: typeof raw.expires_at === 'number' ? raw.expires_at : undefined,
    user: raw.user ? validateSupabaseUserPayload(raw.user, operationId) : undefined,
  };
}

/**
 * Maps a Supabase Managed Auth user payload into an AuthUserProfile.
 * SECURITY (Fix 02):
 * - Authorization-sensitive attributes (`accountType`, `companyId`, `clientReference`, `permissions`)
 *   MUST come exclusively from backend-signed `app_metadata`. Never falls back to user-writable `user_metadata`.
 * - Never defaults a missing or invalid `app_metadata.account_type` to `INDIVIDUAL` (fail-closed).
 * - Requires authoritative `app_metadata.company_id` for `COMPANY` accounts and forbids `company_id`
 *   or cross-account permissions on `INDIVIDUAL` accounts (and vice versa).
 * - `user_metadata` is strictly limited to non-authorization display attributes.
 */
export function mapSupabaseUserToCitizenProfile(
  user: SupabaseUserPayload,
  operationId: string = CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId
): AuthUserProfile {
  const meta = user.user_metadata ?? {};
  const appMeta = user.app_metadata ?? {};

  const rawType =
    typeof appMeta.account_type === 'string' ? appMeta.account_type.trim().toUpperCase() : '';
  if (rawType !== 'INDIVIDUAL' && rawType !== 'COMPANY') {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message:
        'Backend did not return an authoritative app_metadata.account_type (INDIVIDUAL or COMPANY).',
      operationId,
      statusCode: 403,
    });
  }
  const accountType: AccountType = rawType;

  // Strictly extract backend-signed permissions from app_metadata only (fail-closed if absent)
  const verifiedPermissions = validateCitizenPermissions(appMeta.permissions);

  const authoritativeCompanyId =
    typeof appMeta.company_id === 'string' && appMeta.company_id.trim()
      ? appMeta.company_id.trim()
      : undefined;

  if (accountType === 'COMPANY' && !authoritativeCompanyId) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'Company account is missing authoritative app_metadata.company_id.',
      operationId,
      statusCode: 403,
    });
  }

  if (accountType === 'INDIVIDUAL' && authoritativeCompanyId) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'Individual account must not carry an authoritative company_id scope.',
      operationId,
      statusCode: 403,
    });
  }

  const authoritativeClientRef =
    typeof appMeta.client_reference === 'string' && appMeta.client_reference.trim()
      ? appMeta.client_reference.trim()
      : undefined;

  const preferredLanguage = normalizeLanguageCode(
    typeof meta.preferredLanguage === 'string' ? meta.preferredLanguage : 'en'
  );

  return {
    userId: user.id,
    clientReference: authoritativeClientRef,
    accountType,
    fullNameEn:
      typeof meta.fullNameEn === 'string' && meta.fullNameEn.trim()
        ? meta.fullNameEn.trim()
        : user.email?.split('@')[0] ?? 'Citizen User',
    fullNameBn:
      typeof meta.fullNameBn === 'string' && meta.fullNameBn.trim()
        ? meta.fullNameBn.trim()
        : typeof meta.fullNameEn === 'string' && meta.fullNameEn.trim()
          ? meta.fullNameEn.trim()
          : 'সিটিজেন ব্যবহারকারী',
    email: user.email ?? '',
    phone:
      typeof user.phone === 'string' && user.phone
        ? user.phone
        : typeof meta.phone === 'string'
          ? meta.phone
          : '',
    emailVerified: Boolean(user.email_confirmed_at),
    phoneVerified: Boolean(user.phone_confirmed_at),
    accountActivated: Boolean(user.email_confirmed_at || user.phone_confirmed_at),
    preferredLanguage,
    permissions: verifiedPermissions,
    companyId: authoritativeCompanyId,
    companyName:
      accountType === 'COMPANY' && typeof meta.companyName === 'string'
        ? meta.companyName
        : undefined,
    companyRegNumber:
      accountType === 'COMPANY' && typeof meta.companyRegNumber === 'string'
        ? meta.companyRegNumber
        : undefined,
    representativeTitle:
      accountType === 'COMPANY' && typeof meta.representativeTitle === 'string'
        ? meta.representativeTitle
        : undefined,
  };
}

function assertAuthorizedCitizenAccount(
  user: SupabaseUserPayload,
  profile: AuthUserProfile,
  operationId: string
): void {
  if (user.banned_until && Date.parse(user.banned_until) > Date.now()) {
    throw new ApiClientError({
      code: 'SESSION_REVOKED',
      message: 'This account is suspended or revoked.',
      operationId,
      statusCode: 403,
    });
  }

  if (isStaffOnlyAccount(user)) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'Staff accounts cannot access the Citizen portal.',
      operationId,
      statusCode: 403,
    });
  }

  if (!profile.permissions || !profile.permissions.includes('CITIZEN_PORTAL_ACCESS')) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message:
        'Backend did not return verified CITIZEN_PORTAL_ACCESS permissions in app_metadata.',
      operationId,
      statusCode: 403,
    });
  }

  if (profile.accountType === 'COMPANY') {
    if (!profile.companyId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Company account is missing authoritative company_id ownership.',
        operationId,
        statusCode: 403,
      });
    }
    if (profile.permissions.includes('MANAGE_INDIVIDUAL_APPLICATIONS')) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Company account received incompatible individual application permission.',
        operationId,
        statusCode: 403,
      });
    }
  } else {
    if (profile.companyId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Individual account received incompatible company ownership scope.',
        operationId,
        statusCode: 403,
      });
    }
    if (
      profile.permissions.includes('MANAGE_COMPANY_ROSTER') ||
      profile.permissions.includes('SUBMIT_ROSTER_APPLICATIONS')
    ) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Individual account received incompatible company roster permissions.',
        operationId,
        statusCode: 403,
      });
    }
  }
}

export function buildSessionFromSupabasePayload(
  payload: SupabaseAuthTokenPayload,
  operationId: string
): AuthSession {
  if (!payload.access_token || !payload.user) {
    throw new ApiClientError({
      code: 'UNAUTHORIZED',
      message: 'Managed authentication response did not include an active session.',
      operationId,
      statusCode: 401,
    });
  }

  const profile = mapSupabaseUserToCitizenProfile(payload.user, operationId);
  assertAuthorizedCitizenAccount(payload.user, profile, operationId);

  // Strictly derive expiry from server-issued `expires_at` or signed JWT `exp` claim; never estimate locally
  const jwtExpiryIso = parseJwtExpiryIso(payload.access_token);
  const expiresAt =
    typeof payload.expires_at === 'number' && Number.isFinite(payload.expires_at) && payload.expires_at > 0
      ? new Date(payload.expires_at * 1000).toISOString()
      : jwtExpiryIso;

  if (!expiresAt || Date.parse(expiresAt) <= Date.now()) {
    throw new ApiClientError({
      code: 'SESSION_EXPIRED',
      message: 'Managed authentication token is missing a valid future expiry timestamp.',
      operationId,
      statusCode: 401,
    });
  }

  return {
    sessionId: `sb_${payload.user.id.slice(0, 12)}_${Date.now().toString(36)}`,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    expiresAt,
    authTransport: 'MANAGED_SUPABASE',
    user: profile,
  };
}

async function callSupabaseAuth(options: {
  contract: ApiOperationContract;
  path: string;
  method: 'GET' | 'POST' | 'PUT';
  body?: unknown;
  accessToken?: string | null;
  signal?: AbortSignal;
}): Promise<unknown> {
  if (!appConfig.managedAuthReady) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message:
        appConfig.configurationIssue ??
        'Supabase Managed Auth (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY) is not configured.',
      operationId: options.contract.operationId,
      statusCode: 503,
    });
  }

  const url = `${appConfig.supabaseUrl}${options.path}`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    apikey: appConfig.supabaseAnonKey,
    'x-client-info': `owbd-citizen/${appConfig.appVersion}`,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  try {
    const response = await fetch(url, {
      method: options.method,
      headers,
      credentials: 'omit',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });

    const rawText = await response.text();
    let parsed: unknown = {};
    if (rawText.trim()) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        if (response.ok) {
          throw new ApiClientError({
            code: 'UNEXPECTED_RESPONSE',
            message: 'Managed Auth service returned invalid JSON.',
            operationId: options.contract.operationId,
            statusCode: response.status,
          });
        }
        parsed = {};
      }
    }

    if (!response.ok) {
      throw new ApiClientError(
        normalizeApiErrorEnvelope(parsed, response.status, options.contract.operationId)
      );
    }

    return parsed;
  } catch (error) {
    if (
      (error instanceof DOMException && error.name === 'AbortError') ||
      (error instanceof Error && error.name === 'AbortError')
    ) {
      throw error;
    }
    if (error instanceof ApiClientError) {
      throw error;
    }
    throw new ApiClientError({
      code: 'NETWORK_ERROR',
      message: error instanceof Error ? error.message : 'Unable to reach Managed Auth service.',
      operationId: options.contract.operationId,
      statusCode: 0,
      retryable: true,
    });
  }
}

/**
 * A77: revoke the current session's private file grants before managed logout.
 * Always attempt provider logout; an unconfirmed grant revocation is not success.
 */
export async function completeManagedLogout(
  revokeGrants: () => Promise<void>,
  providerLogout: () => Promise<void>
): Promise<void> {
  let grantsConfirmed = false;
  try {
    await revokeGrants();
    grantsConfirmed = true;
  } catch {
    // Provider logout must still execute even if grant revocation fails.
  }
  await providerLogout();
  if (!grantsConfirmed) {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Server-side file grant revocation was not confirmed.',
      operationId: CITIZEN_API_OPERATIONS.AUTH_LOGOUT.operationId,
      statusCode: 503,
    });
  }
}

export async function revokeManagedSessionGrants(
  accessToken: string,
  config: Pick<typeof appConfig, 'apiBaseUrl' | 'supabaseAnonKey'>,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  // Never send a user's access token to an acceptance-only endpoint or unapproved host.
  const productionBase = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
  const operationId = CITIZEN_API_OPERATIONS.AUTH_LOGOUT.operationId;
  if (config.apiBaseUrl !== productionBase || !config.supabaseAnonKey) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED', message: 'Authoritative grant revocation API is unavailable.',
      operationId, statusCode: 503,
    });
  }
  const response = await fetchImpl(`${productionBase}/session/revoke-file-grants`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json',
      apikey: config.supabaseAnonKey, Authorization: `Bearer ${accessToken}` },
    body: '{}', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(6000),
  });
  if (response.status !== 200) {
    throw new ApiClientError({code:'UNAVAILABLE', message:'File grant revocation was not confirmed.',
      operationId, statusCode: response.status});
  }
  const raw: unknown = await response.json();
  if (!isPlainObject(raw) || !('data' in raw) || !isPlainObject(raw.meta)) {
    throw new ApiClientError({code:'UNEXPECTED_RESPONSE', message:'Invalid grant revocation envelope.',
      operationId, statusCode: 502});
  }
  const data = unwrapApiResponseEnvelope<unknown>(raw, operationId);
  if (!isPlainObject(data) || data.accepted !== true) {
    throw new ApiClientError({code:'UNEXPECTED_RESPONSE', message:'Grant revocation was not confirmed.',
      operationId, statusCode: 502});
  }
}

/**
 * Centralized Supabase Managed Auth adapter for B01 operations A73, A74, A75, and A77.
 * Strictly uses public publishable/anon key + user JWT Bearer headers (never service-role keys),
 * never fabricates local permissions or estimated expiry timestamps, and keeps tokens strictly in memory.
 */
export const managedAuthClient = {
  async signInWithPassword(identifier: string, password: string): Promise<AuthSession> {
    const trimmed = identifier.trim();
    const normalizedPhone = /^01[3-9]\d{8}$/.test(trimmed) ? `+88${trimmed}` : trimmed;
    const body = trimmed.includes('@')
      ? { email: trimmed.toLowerCase(), password }
      : /^\+8801[3-9]\d{8}$/.test(normalizedPhone)
        ? { phone: normalizedPhone, password }
        : (() => {
            throw new ApiClientError({
              code: 'VALIDATION_ERROR',
              message:
                'Direct Supabase Managed Auth sign-in requires a verified email or +8801XXXXXXXXX phone number; client-reference lookup requires the production owbd-api gateway.',
              operationId: CITIZEN_API_OPERATIONS.AUTH_LOGIN.operationId,
              statusCode: 400,
            });
          })();

    const raw = await callSupabaseAuth({
      contract: CITIZEN_API_OPERATIONS.AUTH_LOGIN,
      path: '/auth/v1/token?grant_type=password',
      method: 'POST',
      body,
    });
    const payload = validateSupabaseTokenPayload(raw, CITIZEN_API_OPERATIONS.AUTH_LOGIN.operationId);
    return buildSessionFromSupabasePayload(payload, CITIZEN_API_OPERATIONS.AUTH_LOGIN.operationId);
  },

  async signUp(payload: {
    accountType: AccountType;
    fullNameEn: string;
    fullNameBn: string;
    email: string;
    phone: string;
    password: string;
    companyName?: string;
    companyRegNumber?: string;
    representativeTitle?: string;
  }): Promise<{ userId: string; verificationRequired: boolean }> {
    const raw = await callSupabaseAuth({
      contract: CITIZEN_API_OPERATIONS.AUTH_REGISTER,
      path: '/auth/v1/signup',
      method: 'POST',
      body: {
        email: payload.email.trim().toLowerCase(),
        password: payload.password,
        data: {
          accountType: payload.accountType,
          fullNameEn: payload.fullNameEn.trim(),
          fullNameBn: payload.fullNameBn.trim(),
          phone: payload.phone.trim(),
          ...(payload.companyName ? { companyName: payload.companyName.trim() } : {}),
          ...(payload.companyRegNumber ? { companyRegNumber: payload.companyRegNumber.trim() } : {}),
          ...(payload.representativeTitle
            ? { representativeTitle: payload.representativeTitle.trim() }
            : {}),
        },
      },
    });
    if (!isPlainObject(raw)) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'Managed Auth signup returned an invalid payload.',
        operationId: CITIZEN_API_OPERATIONS.AUTH_REGISTER.operationId,
        statusCode: 502,
      });
    }
    const nestedUser = isPlainObject(raw.user) ? raw.user : null;
    const userId =
      (nestedUser && typeof nestedUser.id === 'string' && nestedUser.id) ||
      (typeof raw.id === 'string' && raw.id) ||
      '';
    if (!userId) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'Managed Auth signup response did not include a user identifier.',
        operationId: CITIZEN_API_OPERATIONS.AUTH_REGISTER.operationId,
        statusCode: 502,
      });
    }
    return {
      userId,
      verificationRequired: typeof raw.access_token !== 'string' || !raw.access_token,
    };
  },

  async verifyContactOtp(email: string, otpCode: string): Promise<AuthSession> {
    const raw = await callSupabaseAuth({
      contract: CITIZEN_API_OPERATIONS.AUTH_VERIFY_CONTACT,
      path: '/auth/v1/verify',
      method: 'POST',
      body: {
        type: 'signup',
        email: email.trim().toLowerCase(),
        token: otpCode.trim(),
      },
    });
    const payload = validateSupabaseTokenPayload(
      raw,
      CITIZEN_API_OPERATIONS.AUTH_VERIFY_CONTACT.operationId
    );
    return buildSessionFromSupabasePayload(
      payload,
      CITIZEN_API_OPERATIONS.AUTH_VERIFY_CONTACT.operationId
    );
  },

  async resendVerification(email: string): Promise<AuthResendVerificationResponse> {
    await callSupabaseAuth({
      contract: CITIZEN_API_OPERATIONS.AUTH_RESEND_VERIFICATION,
      path: '/auth/v1/resend',
      method: 'POST',
      body: {
        type: 'signup',
        email: email.trim().toLowerCase(),
      },
    });
    return { sent: true, cooldownSeconds: 60 };
  },

  async requestRecovery(identifier: string): Promise<AuthRecoveryRequestResponse> {
    const email = identifier.trim().toLowerCase();
    // Always return neutral anti-enumeration response even if identifier is not an active email
    if (email.includes('@')) {
      try {
        await callSupabaseAuth({
          contract: CITIZEN_API_OPERATIONS.AUTH_REQUEST_RECOVERY,
          path: '/auth/v1/recover',
          method: 'POST',
          body: { email },
        });
      } catch (error) {
        if (error instanceof ApiClientError && error.shape.code === 'RATE_LIMITED') {
          throw error;
        }
        // Neutral anti-enumeration: swallow account-not-found style responses
      }
    }
    return {
      accepted: true,
      recoveryToken: 'managed_otp',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      cooldownSeconds: 60,
    };
  },

  async confirmRecovery(payload: {
    identifier: string;
    recoveryCode: string;
    newPassword: string;
  }): Promise<AuthRecoveryConfirmResponse> {
    const rawVerified = await callSupabaseAuth({
      contract: CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY,
      path: '/auth/v1/verify',
      method: 'POST',
      body: {
        type: 'recovery',
        email: payload.identifier.trim().toLowerCase(),
        token: payload.recoveryCode.trim(),
      },
    });
    const verified = validateSupabaseTokenPayload(
      rawVerified,
      CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY.operationId
    );

    if (!verified.access_token) {
      throw new ApiClientError({
        code: 'RECOVERY_INVALID_OR_EXPIRED',
        message: 'Recovery code is invalid or expired.',
        operationId: CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY.operationId,
        statusCode: 400,
      });
    }

    await callSupabaseAuth({
      contract: CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY,
      path: '/auth/v1/user',
      method: 'PUT',
      accessToken: verified.access_token,
      body: { password: payload.newPassword },
    });

    // Revoke recovery session globally so user signs in cleanly with new password
    await this.logout(verified.access_token);
    return { recovered: true };
  },

  async getSession(
    accessToken: string | null | undefined,
    signal?: AbortSignal
  ): Promise<AuthSession | null> {
    if (!accessToken) {
      return null;
    }

    // Strictly derive session expiry from verified JWT `exp` claim — never estimate locally
    const jwtExpiryIso = parseJwtExpiryIso(accessToken);
    if (!jwtExpiryIso || Date.parse(jwtExpiryIso) <= Date.now()) {
      throw new ApiClientError({
        code: 'SESSION_EXPIRED',
        message: 'Access token is missing a valid future expiry claim.',
        operationId: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId,
        statusCode: 401,
      });
    }

    const rawUser = await callSupabaseAuth({
      contract: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION,
      path: '/auth/v1/user',
      method: 'GET',
      accessToken,
      signal,
    });
    const user = validateSupabaseUserPayload(
      rawUser,
      CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId
    );
    const profile = mapSupabaseUserToCitizenProfile(
      user,
      CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId
    );
    assertAuthorizedCitizenAccount(
      user,
      profile,
      CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId
    );

    return {
      sessionId: `sb_${user.id.slice(0, 12)}`,
      accessToken,
      expiresAt: jwtExpiryIso,
      authTransport: 'MANAGED_SUPABASE',
      user: profile,
    };
  },

  async refreshSession(refreshToken: string): Promise<AuthSession> {
    const raw = await callSupabaseAuth({
      contract: CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION,
      path: '/auth/v1/token?grant_type=refresh_token',
      method: 'POST',
      body: { refresh_token: refreshToken },
    });
    const payload = validateSupabaseTokenPayload(
      raw,
      CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION.operationId
    );
    return buildSessionFromSupabasePayload(
      payload,
      CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION.operationId
    );
  },

  async logout(accessToken: string | null): Promise<void> {
    if (!accessToken) return;
    await completeManagedLogout(
      () => revokeManagedSessionGrants(accessToken, appConfig),
      async () => {
        await callSupabaseAuth({
          contract: CITIZEN_API_OPERATIONS.AUTH_LOGOUT,
          path: '/auth/v1/logout?scope=global',
          method: 'POST',
          accessToken,
        });
      }
    );
  },
};
