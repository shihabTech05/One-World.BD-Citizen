import { ApiClientError } from '../client/httpClient';
import { normalizeLanguageCode } from '../../localization/i18next';
import type { TranslationDictionary } from '../../localization/en';
import type {
  AccountType,
  AuthClaimRecoveryResponse,
  AuthRecoveryConfirmResponse,
  AuthRecoveryRequestResponse,
  AuthResendVerificationResponse,
  AuthSession,
  AuthUserProfile,
  CitizenPermission,
  DashboardSummary,
} from './types';

const VALID_PERMISSIONS = new Set<CitizenPermission>([
  'CITIZEN_PORTAL_ACCESS',
  'MANAGE_INDIVIDUAL_APPLICATIONS',
  'MANAGE_COMPANY_ROSTER',
  'SUBMIT_ROSTER_APPLICATIONS',
  'SIMULATE_PAYMENT',
  'VIEW_VERIFICATION_REPORTS',
  'RESPOND_EVIDENCE',
]);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function throwUnexpectedResponse(operationId: string, reason: string): never {
  throw new ApiClientError({
    code: 'UNEXPECTED_RESPONSE',
    message: reason,
    operationId,
    statusCode: 502,
    retryable: false,
  });
}

function decodeBase64UrlSegment(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLength);
    if (typeof atob === 'function') {
      return atob(padded);
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(padded, 'base64').toString('utf8');
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts the authoritative numeric `exp` claim from a JWT access token without
 * fabricating or estimating a local fallback lifetime.
 */
export function parseJwtExpiryIso(accessToken: string): string | null {
  const parts = accessToken.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  const decoded = decodeBase64UrlSegment(parts[1]);
  if (!decoded) return null;
  try {
    const payload = JSON.parse(decoded) as Record<string, unknown>;
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= 0) {
      return null;
    }
    return new Date(payload.exp * 1000).toISOString();
  } catch {
    return null;
  }
}

/**
 * Strictly validates backend-returned Citizen permissions. Never fabricates or defaults permissions.
 */
export function validateCitizenPermissions(raw: unknown): CitizenPermission[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const validated: CitizenPermission[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && VALID_PERMISSIONS.has(item as CitizenPermission)) {
      const perm = item as CitizenPermission;
      if (!validated.includes(perm)) {
        validated.push(perm);
      }
    }
  }
  return validated;
}

export function validateAuthUserProfile(raw: unknown, operationId: string): AuthUserProfile {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'User profile payload must be an object.');
  }
  if (typeof raw.userId !== 'string' || !raw.userId.trim()) {
    throwUnexpectedResponse(operationId, 'User profile is missing required userId.');
  }
  const rawAccountType = typeof raw.accountType === 'string' ? raw.accountType.toUpperCase() : '';
  if (rawAccountType !== 'INDIVIDUAL' && rawAccountType !== 'COMPANY') {
    throwUnexpectedResponse(operationId, 'User profile has invalid accountType.');
  }
  if (typeof raw.email !== 'string') {
    throwUnexpectedResponse(operationId, 'User profile is missing email.');
  }
  if (typeof raw.fullNameEn !== 'string' || !raw.fullNameEn.trim()) {
    throwUnexpectedResponse(operationId, 'User profile is missing fullNameEn.');
  }
  const permissions = validateCitizenPermissions(raw.permissions);
  if (!permissions.includes('CITIZEN_PORTAL_ACCESS')) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'Verified Citizen portal permissions were not granted by the backend.',
      operationId,
      statusCode: 403,
    });
  }

  return {
    userId: raw.userId.trim(),
    clientReference: typeof raw.clientReference === 'string' ? raw.clientReference : undefined,
    accountType: rawAccountType as AccountType,
    fullNameEn: raw.fullNameEn.trim(),
    fullNameBn:
      typeof raw.fullNameBn === 'string' && raw.fullNameBn.trim()
        ? raw.fullNameBn.trim()
        : raw.fullNameEn.trim(),
    email: raw.email.trim(),
    phone: typeof raw.phone === 'string' ? raw.phone.trim() : '',
    emailVerified: Boolean(raw.emailVerified),
    phoneVerified: Boolean(raw.phoneVerified),
    accountActivated: Boolean(raw.accountActivated),
    preferredLanguage: normalizeLanguageCode(
      typeof raw.preferredLanguage === 'string' ? raw.preferredLanguage : 'en'
    ),
    permissions,
    companyId: typeof raw.companyId === 'string' ? raw.companyId : undefined,
    companyName: typeof raw.companyName === 'string' ? raw.companyName : undefined,
    companyRegNumber: typeof raw.companyRegNumber === 'string' ? raw.companyRegNumber : undefined,
    representativeTitle:
      typeof raw.representativeTitle === 'string' ? raw.representativeTitle : undefined,
  };
}

export function validateAuthSession(raw: unknown, operationId: string): AuthSession {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Authentication session payload must be an object.');
  }
  if (typeof raw.accessToken !== 'string' || !raw.accessToken.trim()) {
    throwUnexpectedResponse(operationId, 'Authentication session is missing accessToken.');
  }
  if (typeof raw.expiresAt !== 'string' || Number.isNaN(Date.parse(raw.expiresAt))) {
    throwUnexpectedResponse(operationId, 'Authentication session is missing a valid ISO expiresAt timestamp.');
  }
  if (typeof raw.sessionId !== 'string' || !raw.sessionId.trim()) {
    throwUnexpectedResponse(operationId, 'Authentication session is missing sessionId.');
  }

  const user = validateAuthUserProfile(raw.user, operationId);
  const transport =
    raw.authTransport === 'MANAGED_SUPABASE' ||
    raw.authTransport === 'REMOTE_GATEWAY' ||
    raw.authTransport === 'DEV_SANDBOX'
      ? raw.authTransport
      : 'REMOTE_GATEWAY';

  return {
    sessionId: raw.sessionId.trim(),
    accessToken: raw.accessToken.trim(),
    refreshToken: typeof raw.refreshToken === 'string' ? raw.refreshToken : undefined,
    expiresAt: raw.expiresAt,
    restoredFromCookie: typeof raw.restoredFromCookie === 'boolean' ? raw.restoredFromCookie : undefined,
    authTransport: transport,
    user,
  };
}

export function validateAuthRegisterResponse(
  raw: unknown,
  operationId: string
): { userId: string; verificationRequired: boolean; devOtpHint?: string } {
  if (!isPlainObject(raw) || typeof raw.userId !== 'string' || !raw.userId.trim()) {
    throwUnexpectedResponse(operationId, 'Registration response is missing userId.');
  }
  return {
    userId: raw.userId.trim(),
    verificationRequired:
      typeof raw.verificationRequired === 'boolean' ? raw.verificationRequired : true,
    devOtpHint: typeof raw.devOtpHint === 'string' ? raw.devOtpHint : undefined,
  };
}

export function validateAuthResendVerificationResponse(
  raw: unknown,
  operationId: string
): AuthResendVerificationResponse {
  if (!isPlainObject(raw) || typeof raw.sent !== 'boolean') {
    throwUnexpectedResponse(operationId, 'Verification resend response is malformed.');
  }
  return {
    sent: raw.sent,
    cooldownSeconds:
      typeof raw.cooldownSeconds === 'number' && Number.isFinite(raw.cooldownSeconds)
        ? Math.max(0, raw.cooldownSeconds)
        : 60,
    devOtpHint: typeof raw.devOtpHint === 'string' ? raw.devOtpHint : undefined,
  };
}

export function validateAuthRecoveryRequestResponse(
  raw: unknown,
  operationId: string
): AuthRecoveryRequestResponse {
  if (
    !isPlainObject(raw) ||
    typeof raw.accepted !== 'boolean' ||
    typeof raw.recoveryToken !== 'string' ||
    typeof raw.expiresAt !== 'string' ||
    Number.isNaN(Date.parse(raw.expiresAt))
  ) {
    throwUnexpectedResponse(operationId, 'Account recovery response is missing required fields.');
  }
  return {
    accepted: raw.accepted,
    recoveryToken: raw.recoveryToken,
    expiresAt: raw.expiresAt,
    cooldownSeconds:
      typeof raw.cooldownSeconds === 'number' && Number.isFinite(raw.cooldownSeconds)
        ? Math.max(0, raw.cooldownSeconds)
        : 60,
    devRecoveryOtpHint:
      typeof raw.devRecoveryOtpHint === 'string' ? raw.devRecoveryOtpHint : undefined,
  };
}

export function validateAuthRecoveryConfirmResponse(
  raw: unknown,
  operationId: string
): AuthRecoveryConfirmResponse {
  if (!isPlainObject(raw) || typeof raw.recovered !== 'boolean') {
    throwUnexpectedResponse(operationId, 'Account recovery confirmation response is malformed.');
  }
  return { recovered: raw.recovered };
}

export function validateAuthClaimRecoveryResponse(
  raw: unknown,
  operationId: string
): AuthClaimRecoveryResponse {
  if (!isPlainObject(raw) || typeof raw.accepted !== 'boolean') {
    throwUnexpectedResponse(operationId, 'Claim recovery response is malformed.');
  }
  return {
    accepted: raw.accepted,
    cooldownSeconds:
      typeof raw.cooldownSeconds === 'number' && Number.isFinite(raw.cooldownSeconds)
        ? Math.max(0, raw.cooldownSeconds)
        : 60,
  };
}

export function validateClaimActivationResponse(
  raw: unknown,
  operationId: string
): { session: AuthSession; claimedApplicationId?: string } {
  if (!isPlainObject(raw) || !('session' in raw)) {
    throwUnexpectedResponse(operationId, 'Claim activation response is missing session.');
  }
  return {
    session: validateAuthSession(raw.session, operationId),
    claimedApplicationId:
      typeof raw.claimedApplicationId === 'string' ? raw.claimedApplicationId : undefined,
  };
}

export function validateDashboardSummary(raw: unknown, operationId: string): DashboardSummary {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Dashboard summary payload must be an object.');
  }
  const numericFields = [
    'totalApplications',
    'activeCount',
    'draftCount',
    'pendingPaymentCount',
    'evidenceRequiredCount',
    'releasedReportCount',
  ] as const;
  for (const field of numericFields) {
    if (typeof raw[field] !== 'number' || !Number.isFinite(raw[field] as number)) {
      throwUnexpectedResponse(operationId, `Dashboard summary is missing numeric field "${field}".`);
    }
  }
  return {
    totalApplications: raw.totalApplications as number,
    activeCount: raw.activeCount as number,
    draftCount: raw.draftCount as number,
    pendingPaymentCount: raw.pendingPaymentCount as number,
    evidenceRequiredCount: raw.evidenceRequiredCount as number,
    releasedReportCount: raw.releasedReportCount as number,
    rosterCitizenCount:
      typeof raw.rosterCitizenCount === 'number' ? raw.rosterCitizenCount : undefined,
    claimedCitizenCount:
      typeof raw.claimedCitizenCount === 'number' ? raw.claimedCitizenCount : undefined,
  };
}

export interface HostedHelpNoticeItem {
  readonly contentId: string;
  readonly title: string;
  readonly locale: string;
  readonly status: string;
  readonly summary?: string;
}

export function validateHostedHelpResponse(
  raw: unknown,
  operationId: string
): { items: HostedHelpNoticeItem[]; total: number } {
  if (!isPlainObject(raw) || !Array.isArray(raw.items) || typeof raw.total !== 'number') {
    throwUnexpectedResponse(operationId, 'Public help response is missing items array or total.');
  }
  const items: HostedHelpNoticeItem[] = [];
  for (const item of raw.items) {
    if (
      !isPlainObject(item) ||
      typeof item.contentId !== 'string' ||
      typeof item.title !== 'string' ||
      typeof item.locale !== 'string' ||
      typeof item.status !== 'string'
    ) {
      throwUnexpectedResponse(operationId, 'Public help notice item failed schema validation.');
    }
    items.push({
      contentId: item.contentId,
      title: item.title,
      locale: item.locale,
      status: item.status,
      summary: typeof item.summary === 'string' ? item.summary : undefined,
    });
  }
  return { items, total: raw.total };
}

/**
 * Logs structured diagnostics in development/monitoring channels without exposing
 * raw technical stack traces or internal details to end users.
 */
export function reportClientDiagnostic(context: string, error: unknown): void {
  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
    console.error(`[OWBD Citizen Diagnostic] ${context}`, error);
  }
}

/**
 * Converts any caught API or runtime error into a localized, actionable user-facing message.
 * Guarantees raw technical stack traces, JSON errors, or internal exceptions never render in UI.
 */
export function formatUserFacingApiError(error: unknown, dict: TranslationDictionary): string {
  if (error instanceof ApiClientError) {
    switch (error.shape.code) {
      case 'NETWORK_ERROR':
        return dict.errors.networkUnavailable;
      case 'UNEXPECTED_RESPONSE':
        return dict.errors.unexpectedResponse;
      case 'UNAUTHORIZED':
      case 'UNAUTHENTICATED':
        return dict.errors.unauthorizedAction;
      case 'SESSION_EXPIRED':
        return dict.auth.sessionExpiredNotice;
      case 'SESSION_REVOKED':
        return dict.auth.sessionRevokedNotice;
      case 'FORBIDDEN':
        return dict.errors.forbiddenAction;
      case 'CONTACT_VERIFICATION_REQUIRED':
        return dict.auth.verificationRequiredNotice;
      case 'RECOVERY_INVALID_OR_EXPIRED':
        return dict.auth.recoveryNeutralError;
      case 'RATE_LIMITED':
        return dict.errors.rateLimited;
      case 'CONFLICT_REVISION':
        return dict.errors.conflictRevision;
      case 'UNAVAILABLE':
        return dict.errors.serverUnavailable;
      case 'BACKEND_UNCONFIGURED':
        return dict.auth.apiConfigMissingBody;
      case 'VALIDATION_ERROR': {
        // Resolve known localized validation keys from fieldErrors if present
        const firstField = error.shape.fieldErrors
          ? Object.values(error.shape.fieldErrors)[0]
          : undefined;
        if (firstField && firstField.startsWith('validation.')) {
          const key = firstField.slice('validation.'.length) as keyof TranslationDictionary['validation'];
          if (key in dict.validation) {
            return dict.validation[key];
          }
        }
        return dict.common.somethingWentWrong;
      }
      default:
        return dict.common.somethingWentWrong;
    }
  }
  return dict.common.somethingWentWrong;
}
