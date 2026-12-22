import type { ApiErrorShape, AuthUserProfile, CitizenPermission } from '../../api/contracts/types';
import {
  isSyntheticProviderEmailAlias,
  isValidBdPhone,
  isValidEmail,
  normalizeBangladeshPhone,
  normalizeBengaliDigits,
  normalizeSimulationLoginCode,
  sanitizeCitizenDisplayEmail,
  validateSimulationPasswordPolicy,
} from '../../utilities/validation';

export {
  isSyntheticProviderEmailAlias,
  normalizeBangladeshPhone,
  normalizeBengaliDigits,
  normalizeSimulationLoginCode,
  sanitizeCitizenDisplayEmail,
  validateSimulationPasswordPolicy,
};

const CLIENT_REFERENCE_REGEX = /^(OWBD-[A-Z]{2,5}-[A-Z0-9]{3,12}|RL-\d{4}-\d{3,8})$/i;
const CLAIM_OR_CLIENT_REFERENCE_REGEX =
  /^(OWBD-[A-Z]{2,5}-[A-Z0-9]{3,12}|RL-\d{4}-\d{3,8}|CLM-[A-Z0-9]{2,10}-[A-Z0-9]{3,12}|CIT-ROS-[A-Z0-9-]{3,24})$/i;

export function isValidClientReference(value: string): boolean {
  return CLIENT_REFERENCE_REGEX.test(value.trim());
}

export function isValidClaimOrClientReference(value: string): boolean {
  return CLAIM_OR_CLIENT_REFERENCE_REGEX.test(value.trim());
}

export function isValidLoginIdentifier(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return isValidEmail(trimmed) || isValidBdPhone(trimmed) || isValidClientReference(trimmed);
}

export function isValidSimulationLoginCode(value: string): boolean {
  return /^\d{6}$/.test(normalizeSimulationLoginCode(value));
}

export function isValidApplicationRouteId(value: string | undefined | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 128) return false;
  if (trimmed.toLowerCase() === 'new') return false;
  if (trimmed === '.' || trimmed === '..' || trimmed.includes('..')) return false;
  if (/[\\/\s\u0000-\u001f\u007f]/.test(trimmed)) return false;
  return true;
}

export function sanitizeInternalRedirect(
  candidate: string | null | undefined,
  fallback: string
): string {
  if (!candidate) return fallback;
  const trimmed = candidate.trim();
  // Reject empty, protocol-relative (//), external URLs, or backslashes
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export function isSessionExpired(expiresAt: string, nowMs = Date.now()): boolean {
  const expiryMs = Date.parse(expiresAt);
  if (Number.isNaN(expiryMs)) return true;
  return expiryMs <= nowMs;
}

const BLOCKED_ACCOUNT_STATUSES = new Set([
  'SUSPENDED',
  'INACTIVE',
  'REVOKED',
  'LOCKED',
]);

const RETIRED_CITIZEN_PATH_PATTERNS: readonly RegExp[] = [
  /^\/auth\/register(?:\/|$)/i,
  /^\/portal\/company(?:\/|$)/i,
  /^\/portal\/applications\/new(?:\/|$)/i,
  /^\/portal\/applications\/[^/]+\/edit(?:\/|$)/i,
  /^\/portal\/applications\/[^/]+\/payment(?:\/|$)/i,
];

function extractPathOnly(candidate: string): string {
  const trimmed = candidate.trim();
  const pathPart = trimmed.split('?')[0].split('#')[0];
  return pathPart.replace(/\/+$/, '') || '/';
}

export function isRetiredCitizenPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const pathOnly = extractPathOnly(pathname);
  return RETIRED_CITIZEN_PATH_PATTERNS.some((pattern) => pattern.test(pathOnly));
}

export function isEligibleIndividualClient(
  user:
    | (Pick<AuthUserProfile, 'accountType' | 'permissions' | 'companyId'> & {
        accountStatus?: AuthUserProfile['accountStatus'];
      })
    | null
    | undefined
): boolean {
  if (!user) return false;
  if (user.accountType !== 'INDIVIDUAL') return false;
  if (user.accountStatus && BLOCKED_ACCOUNT_STATUSES.has(user.accountStatus)) {
    return false;
  }
  return isAuthoritativeUserScopeConsistent(user);
}

export function getDefaultPortalHome(
  user:
    | (Pick<AuthUserProfile, 'accountType' | 'permissions' | 'companyId'> & {
        accountStatus?: AuthUserProfile['accountStatus'];
      })
    | null
    | undefined
): string {
  if (isEligibleIndividualClient(user)) {
    return '/portal/individual';
  }
  return '/portal/access-unavailable';
}

export function isAuthoritativeUserScopeConsistent(
  user: Pick<AuthUserProfile, 'accountType' | 'permissions' | 'companyId'> | null | undefined
): boolean {
  if (!user || !Array.isArray(user.permissions) || user.permissions.length === 0) {
    return false;
  }
  if (!user.permissions.includes('CITIZEN_PORTAL_ACCESS')) {
    return false;
  }
  const hasCompanyId = typeof user.companyId === 'string' && user.companyId.trim().length > 0;
  if (user.accountType === 'COMPANY') {
    if (!hasCompanyId) return false;
    if (user.permissions.includes('MANAGE_INDIVIDUAL_APPLICATIONS')) return false;
    return true;
  }
  if (user.accountType === 'INDIVIDUAL') {
    if (hasCompanyId) return false;
    if (
      user.permissions.includes('MANAGE_COMPANY_ROSTER') ||
      user.permissions.includes('SUBMIT_ROSTER_APPLICATIONS')
    ) {
      return false;
    }
    return true;
  }
  return false;
}

export function hasAccountPermission(
  user: Pick<AuthUserProfile, 'accountType' | 'permissions' | 'companyId'> | null | undefined,
  permission: CitizenPermission
): boolean {
  if (!isAuthoritativeUserScopeConsistent(user)) {
    return false;
  }
  return user!.permissions!.includes(permission);
}

export function isPortalPathAllowedForUser(
  user: Pick<AuthUserProfile, 'accountType' | 'permissions' | 'companyId'> & {
    accountStatus?: AuthUserProfile['accountStatus'];
  },
  pathname: string
): boolean {
  const pathOnly = extractPathOnly(pathname);
  if (!pathOnly.startsWith('/portal')) {
    return false;
  }
  if (isRetiredCitizenPath(pathOnly)) {
    return false;
  }
  if (!isEligibleIndividualClient(user)) {
    return false;
  }
  if (pathOnly === '/portal/access-unavailable') {
    return false;
  }
  if (pathOnly.startsWith('/portal/reports') && !hasAccountPermission(user, 'VIEW_VERIFICATION_REPORTS')) {
    return false;
  }
  if (
    pathOnly === '/portal' ||
    pathOnly === '/portal/individual' ||
    pathOnly === '/portal/applications' ||
    /^\/portal\/applications\/[^/]+(?:\/evidence)?$/.test(pathOnly) ||
    pathOnly === '/portal/reports' ||
    pathOnly === '/portal/notifications' ||
    pathOnly === '/portal/profile'
  ) {
    return true;
  }
  return false;
}

export function resolvePostAuthDestination(
  user: Pick<AuthUserProfile, 'accountType' | 'permissions' | 'companyId'> & {
    accountStatus?: AuthUserProfile['accountStatus'];
  },
  requestedPath: string | null | undefined
): string {
  const defaultHome = getDefaultPortalHome(user);
  if (defaultHome === '/portal/access-unavailable') {
    return defaultHome;
  }
  const sanitized = sanitizeInternalRedirect(requestedPath, defaultHome);
  const pathOnly = extractPathOnly(sanitized);
  return isPortalPathAllowedForUser(user, pathOnly) ? sanitized : defaultHome;
}

export function sanitizeNotificationActionPath(
  actionPath: string | null | undefined,
  user:
    | (Pick<AuthUserProfile, 'accountType' | 'permissions' | 'companyId'> & {
        accountStatus?: AuthUserProfile['accountStatus'];
      })
    | null
    | undefined
): string | null {
  if (!actionPath || !user) return null;
  const sanitized = sanitizeInternalRedirect(actionPath, '');
  if (!sanitized) return null;
  const pathOnly = extractPathOnly(sanitized);
  if (isRetiredCitizenPath(pathOnly)) return null;
  if (!isPortalPathAllowedForUser(user, pathOnly)) return null;
  return sanitized;
}

export function isAuthFailureError(
  err: unknown
): { invalidated: boolean; reason: 'EXPIRED' | 'REVOKED' | null } {
  if (!err || typeof err !== 'object' || !('shape' in err)) {
    return { invalidated: false, reason: null };
  }
  const shape = (err as { shape?: Partial<ApiErrorShape> }).shape;
  if (!shape) return { invalidated: false, reason: null };
  if (shape.code === 'SESSION_REVOKED') {
    return { invalidated: true, reason: 'REVOKED' };
  }
  if (
    shape.code === 'SESSION_EXPIRED' ||
    shape.code === 'UNAUTHORIZED' ||
    shape.code === 'UNAUTHENTICATED' ||
    shape.statusCode === 401
  ) {
    return { invalidated: true, reason: 'EXPIRED' };
  }
  return { invalidated: false, reason: null };
}

export function isRecoverableNetworkError(err: unknown): boolean {
  if (!err || typeof err !== 'object' || !('shape' in err)) {
    return false;
  }
  const shape = (err as { shape?: Partial<ApiErrorShape> }).shape;
  if (!shape) return false;
  return shape.code === 'NETWORK_ERROR' || (typeof shape.statusCode === 'number' && shape.statusCode >= 502);
}
