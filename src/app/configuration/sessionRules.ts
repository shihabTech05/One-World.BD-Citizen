import type { ApiErrorShape, AuthUserProfile, CitizenPermission } from '../../api/contracts/types';
import { isValidBdPhone, isValidEmail } from '../../utilities/validation';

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

export function getDefaultPortalHome(user: Pick<AuthUserProfile, 'accountType'>): string {
  return user.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual';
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
  user: Pick<AuthUserProfile, 'accountType' | 'permissions' | 'companyId'>,
  pathname: string
): boolean {
  if (!pathname.startsWith('/portal')) {
    return false;
  }
  if (!isAuthoritativeUserScopeConsistent(user)) {
    return false;
  }
  if (user.accountType === 'INDIVIDUAL' && pathname.startsWith('/portal/company')) {
    return false;
  }
  if (user.accountType === 'COMPANY' && pathname.startsWith('/portal/individual')) {
    return false;
  }
  if (pathname.startsWith('/portal/company/roster') && !hasAccountPermission(user, 'MANAGE_COMPANY_ROSTER')) {
    return false;
  }
  if (pathname.startsWith('/portal/reports') && !hasAccountPermission(user, 'VIEW_VERIFICATION_REPORTS')) {
    return false;
  }
  return true;
}

export function resolvePostAuthDestination(
  user: Pick<AuthUserProfile, 'accountType' | 'permissions' | 'companyId'>,
  requestedPath: string | null | undefined
): string {
  const defaultHome = getDefaultPortalHome(user);
  const sanitized = sanitizeInternalRedirect(requestedPath, defaultHome);
  const pathOnly = sanitized.split('?')[0].split('#')[0];
  return isPortalPathAllowedForUser(user, pathOnly) ? sanitized : defaultHome;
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
