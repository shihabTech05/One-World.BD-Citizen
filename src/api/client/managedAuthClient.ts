import { appConfig } from '../../app/configuration/env';
import { CITIZEN_API_OPERATIONS, type ApiOperationContract } from '../contracts/operations';
import type {
  AccountType,
  AuthRecoveryConfirmResponse,
  AuthRecoveryRequestResponse,
  AuthResendVerificationResponse,
  AuthSession,
  AuthUserProfile,
  CitizenPermission,
  LanguageCode,
} from '../contracts/types';
import { ApiClientError, normalizeApiErrorEnvelope } from './httpClient';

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

const DEFAULT_INDIVIDUAL_PERMISSIONS: readonly CitizenPermission[] = [
  'CITIZEN_PORTAL_ACCESS',
  'MANAGE_INDIVIDUAL_APPLICATIONS',
  'SIMULATE_PAYMENT',
  'VIEW_VERIFICATION_REPORTS',
  'RESPOND_EVIDENCE',
];

const DEFAULT_COMPANY_PERMISSIONS: readonly CitizenPermission[] = [
  'CITIZEN_PORTAL_ACCESS',
  'MANAGE_COMPANY_ROSTER',
  'SUBMIT_ROSTER_APPLICATIONS',
  'SIMULATE_PAYMENT',
  'VIEW_VERIFICATION_REPORTS',
  'RESPOND_EVIDENCE',
];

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
    user.app_metadata?.role ?? user.app_metadata?.owbd_role ?? user.user_metadata?.staffRole ?? ''
  )
    .trim()
    .toUpperCase();
  return Boolean(role && STAFF_ROLES.has(role));
}

export function mapSupabaseUserToCitizenProfile(user: SupabaseUserPayload): AuthUserProfile {
  const meta = user.user_metadata ?? {};
  const appMeta = user.app_metadata ?? {};

  const rawType = String(appMeta.account_type ?? meta.accountType ?? 'INDIVIDUAL')
    .trim()
    .toUpperCase();
  const accountType: AccountType = rawType === 'COMPANY' ? 'COMPANY' : 'INDIVIDUAL';

  const rawPermissions = Array.isArray(appMeta.permissions)
    ? (appMeta.permissions.filter((p): p is CitizenPermission => typeof p === 'string') as CitizenPermission[])
    : accountType === 'COMPANY'
      ? DEFAULT_COMPANY_PERMISSIONS
      : DEFAULT_INDIVIDUAL_PERMISSIONS;

  const preferredLanguage: LanguageCode =
    String(meta.preferredLanguage ?? 'en').toLowerCase() === 'bn' ? 'bn' : 'en';

  return {
    userId: user.id,
    clientReference:
      typeof appMeta.client_reference === 'string'
        ? appMeta.client_reference
        : typeof meta.clientReference === 'string'
          ? meta.clientReference
          : undefined,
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
    permissions: rawPermissions,
    companyId:
      typeof appMeta.company_id === 'string'
        ? appMeta.company_id
        : typeof meta.companyId === 'string'
          ? meta.companyId
          : undefined,
    companyName: typeof meta.companyName === 'string' ? meta.companyName : undefined,
    companyRegNumber: typeof meta.companyRegNumber === 'string' ? meta.companyRegNumber : undefined,
    representativeTitle:
      typeof meta.representativeTitle === 'string' ? meta.representativeTitle : undefined,
  };
}

function buildSessionFromSupabasePayload(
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

  if (payload.user.banned_until && Date.parse(payload.user.banned_until) > Date.now()) {
    throw new ApiClientError({
      code: 'SESSION_REVOKED',
      message: 'This account is suspended or revoked.',
      operationId,
      statusCode: 403,
    });
  }

  if (isStaffOnlyAccount(payload.user)) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'Staff accounts cannot access the Citizen portal.',
      operationId,
      statusCode: 403,
    });
  }

  const expiresAt =
    typeof payload.expires_at === 'number'
      ? new Date(payload.expires_at * 1000).toISOString()
      : new Date(Date.now() + (payload.expires_in ?? 3600) * 1000).toISOString();

  return {
    sessionId: `sb_${payload.user.id.slice(0, 12)}_${Date.now().toString(36)}`,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    expiresAt,
    authTransport: 'MANAGED_SUPABASE',
    user: mapSupabaseUserToCitizenProfile(payload.user),
  };
}

async function callSupabaseAuth<T>(options: {
  contract: ApiOperationContract;
  path: string;
  method: 'GET' | 'POST' | 'PUT';
  body?: unknown;
  accessToken?: string | null;
  signal?: AbortSignal;
}): Promise<T> {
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
    try {
      parsed = rawText ? JSON.parse(rawText) : {};
    } catch {
      parsed = {};
    }

    if (!response.ok) {
      throw new ApiClientError(
        normalizeApiErrorEnvelope(parsed, response.status, options.contract.operationId)
      );
    }

    return parsed as T;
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
 * Centralized Supabase Managed Auth adapter for B01 operations A73, A74, A75, and A77.
 * Strictly uses public publishable/anon key + user JWT Bearer headers (never service-role keys)
 * and keeps tokens strictly in memory (never localStorage/sessionStorage).
 */
export const managedAuthClient = {
  async signInWithPassword(identifier: string, password: string): Promise<AuthSession> {
    const trimmed = identifier.trim();
    const body = trimmed.includes('@')
      ? { email: trimmed.toLowerCase(), password }
      : /^\+8801[3-9]\d{8}$/.test(trimmed)
        ? { phone: trimmed, password }
        : (() => {
            throw new ApiClientError({
              code: 'VALIDATION_ERROR',
              message:
                'Direct Supabase Managed Auth sign-in requires a verified email or +8801XXXXXXXXX phone number; client-reference lookup requires the production owbd-api gateway.',
              operationId: CITIZEN_API_OPERATIONS.AUTH_LOGIN.operationId,
              statusCode: 400,
            });
          })();

    const payload = await callSupabaseAuth<SupabaseAuthTokenPayload>({
      contract: CITIZEN_API_OPERATIONS.AUTH_LOGIN,
      path: '/auth/v1/token?grant_type=password',
      method: 'POST',
      body,
    });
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
    const res = await callSupabaseAuth<{ id?: string; user?: SupabaseUserPayload; access_token?: string }>({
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
    return {
      userId: res.user?.id ?? res.id ?? '',
      verificationRequired: !res.access_token,
    };
  },

  async verifyContactOtp(email: string, otpCode: string): Promise<AuthSession> {
    const payload = await callSupabaseAuth<SupabaseAuthTokenPayload>({
      contract: CITIZEN_API_OPERATIONS.AUTH_VERIFY_CONTACT,
      path: '/auth/v1/verify',
      method: 'POST',
      body: {
        type: 'signup',
        email: email.trim().toLowerCase(),
        token: otpCode.trim(),
      },
    });
    return buildSessionFromSupabasePayload(
      payload,
      CITIZEN_API_OPERATIONS.AUTH_VERIFY_CONTACT.operationId
    );
  },

  async resendVerification(email: string): Promise<AuthResendVerificationResponse> {
    await callSupabaseAuth<unknown>({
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
        await callSupabaseAuth<unknown>({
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
    const verified = await callSupabaseAuth<SupabaseAuthTokenPayload>({
      contract: CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY,
      path: '/auth/v1/verify',
      method: 'POST',
      body: {
        type: 'recovery',
        email: payload.identifier.trim().toLowerCase(),
        token: payload.recoveryCode.trim(),
      },
    });

    if (!verified.access_token) {
      throw new ApiClientError({
        code: 'RECOVERY_INVALID_OR_EXPIRED',
        message: 'Recovery code is invalid or expired.',
        operationId: CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY.operationId,
        statusCode: 400,
      });
    }

    await callSupabaseAuth<unknown>({
      contract: CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY,
      path: '/auth/v1/user',
      method: 'PUT',
      accessToken: verified.access_token,
      body: { password: payload.newPassword },
    });

    // Revoke recovery session globally so user signs in cleanly with new password
    await this.logout(verified.access_token).catch(() => undefined);
    return { recovered: true };
  },

  async getSession(
    accessToken: string | null | undefined,
    signal?: AbortSignal
  ): Promise<AuthSession | null> {
    if (!accessToken) {
      return null;
    }
    const user = await callSupabaseAuth<SupabaseUserPayload>({
      contract: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION,
      path: '/auth/v1/user',
      method: 'GET',
      accessToken,
      signal,
    });
    if (user.banned_until && Date.parse(user.banned_until) > Date.now()) {
      throw new ApiClientError({
        code: 'SESSION_REVOKED',
        message: 'Your session access has been revoked.',
        operationId: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId,
        statusCode: 403,
      });
    }
    if (isStaffOnlyAccount(user)) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Staff accounts cannot access the Citizen portal.',
        operationId: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId,
        statusCode: 403,
      });
    }
    return {
      sessionId: `sb_${user.id.slice(0, 12)}`,
      accessToken,
      expiresAt: new Date(Date.now() + 55 * 60 * 1000).toISOString(),
      authTransport: 'MANAGED_SUPABASE',
      user: mapSupabaseUserToCitizenProfile(user),
    };
  },

  async refreshSession(refreshToken: string): Promise<AuthSession> {
    const payload = await callSupabaseAuth<SupabaseAuthTokenPayload>({
      contract: CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION,
      path: '/auth/v1/token?grant_type=refresh_token',
      method: 'POST',
      body: { refresh_token: refreshToken },
    });
    return buildSessionFromSupabasePayload(
      payload,
      CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION.operationId
    );
  },

  async logout(accessToken: string | null): Promise<void> {
    if (!accessToken) return;
    await callSupabaseAuth<unknown>({
      contract: CITIZEN_API_OPERATIONS.AUTH_LOGOUT,
      path: '/auth/v1/logout?scope=local',
      method: 'POST',
      accessToken,
    });
  },
};
