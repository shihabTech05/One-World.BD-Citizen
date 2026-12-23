import {
  APPROVED_PRODUCTION_SUPABASE_HOST,
  appConfig,
  isApprovedCandidateApiUrl,
  isApprovedProductionHost,
} from '../../app/configuration/env';
import { normalizeLanguageCode } from '../../localization/i18next';
import { sanitizeCitizenDisplayEmail } from '../../utilities/validation';
import { CITIZEN_API_OPERATIONS, type ApiOperationContract } from '../contracts/operations';
import {
  isPlainObject,
  parseJwtExpiryIso,
  parseJwtSessionId,
  parseJwtSubjectId,
  validateCitizenPermissions,
  validateSessionAccessProjection,
  validateHostedAccountPreferences,
} from '../contracts/runtimeValidators';
import type {
  AccountType,
  AuthRecoveryConfirmResponse,
  AuthRecoveryRequestResponse,
  AuthResendVerificationResponse,
  AuthSession,
  AuthUserProfile,
  CitizenPermission,
  CompanyAccessRecord,
  SessionAccessProjection,
  SimulationManagedSessionPayload,
} from '../contracts/types';
import {
  ApiClientError,
  normalizeApiErrorEnvelope,
  unwrapApiResponseEnvelope,
} from './httpClient';

export interface SupabaseUserPayload {
  id: string;
  email?: string;
  phone?: string;
  email_confirmed_at?: string | null;
  phone_confirmed_at?: string | null;
  banned_until?: string | null;
  user_metadata?: Record<string, unknown>;
  app_metadata?: Record<string, unknown>;
}

export interface SupabaseAuthTokenPayload {
  access_token?: string;
  refresh_token?: string;
  session_id?: string;
  expires_in?: number;
  expires_at?: number;
  user?: SupabaseUserPayload;
}

export interface ManagedApiEndpointConfig {
  readonly apiBaseUrl?: string;
  readonly supabaseAnonKey?: string;
  readonly allowCandidateSimulation?: boolean;
}

const STAFF_ROLES = new Set([
  'SUPER_ADMIN',
  'BD_INTAKE',
  'BD_REVIEWER',
  'BD_LEAD',
  'RS_INTAKE',
  'RS_LEAD',
  'RS_INSPECTOR',
  'RS_DECIDER',
  'BD_OFFICE_ADMIN',
  'BD_OFFICER',
  'RS_OFFICE_ADMIN',
  'RS_OFFICER',
  'RS_RELEASER',
  'INSPECTOR',
  'ADMIN',
  'OFFICE_ADMIN',
  'OFFICE_STAFF',
  'STAFF',
  'INTERNAL_STAFF',
]);

const STAFF_WORKSPACES = new Set([
  'BD',
  'RS',
  'ADMIN',
  'SUPER_ADMIN',
  'BD_OFFICE',
  'RS_OFFICE',
  'SERBIA_OFFICE',
  'OFFICE',
  'STAFF',
  'INTERNAL',
  'BACKOFFICE',
]);

const CITIZEN_WORKSPACES = new Set([
  'CITIZEN',
  'INDIVIDUAL',
  'COMPANY',
  'CITIZEN_INDIVIDUAL',
  'CITIZEN_COMPANY',
]);

const COMPANY_ROLES = new Set([
  'COMPANY',
  'COMPANY_REP',
  'COMPANY_REPRESENTATIVE',
  'COMPANY_ADMIN',
  'CITIZEN_COMPANY',
]);

const INDIVIDUAL_ROLES = new Set(['CITIZEN', 'INDIVIDUAL', 'CITIZEN_INDIVIDUAL']);

function isStaffRoleName(role: string): boolean {
  const upper = role.trim().toUpperCase();
  return (
    Boolean(upper) &&
    (STAFF_ROLES.has(upper) ||
      upper.startsWith('STAFF_') ||
      upper.startsWith('BD_OFFICE_') ||
      upper.startsWith('RS_OFFICE_') ||
      upper.startsWith('SERBIA_OFFICE_') ||
      upper.startsWith('SUPER_ADMIN'))
  );
}

function isStaffOnlyAccount(user: SupabaseUserPayload): boolean {
  const role = String(
    user.app_metadata?.role ?? user.app_metadata?.owbd_role ?? user.app_metadata?.staff_role ?? ''
  )
    .trim()
    .toUpperCase();
  return isStaffRoleName(role);
}

let localSessionGenerationCounter = 0;

function resolveAuthoritativeSessionIdentity(
  accessToken: string,
  userId: string,
  payloadSessionId?: string | null
): {
  sessionId: string;
  managedSessionId: string | null;
  subjectId: string;
  sessionGenerationId: string;
} {
  const fromPayload =
    typeof payloadSessionId === 'string' && payloadSessionId.trim()
      ? payloadSessionId.trim()
      : null;
  const fromJwt = parseJwtSessionId(accessToken);
  const managedSessionId = fromPayload ?? fromJwt ?? null;
  const subjectId = parseJwtSubjectId(accessToken) ?? userId;
  localSessionGenerationCounter += 1;
  const sessionGenerationId = `gen-${localSessionGenerationCounter}`;
  return {
    // Prefer real authoritative managed session_id when issued; fall back to an explicit local generation id (never a fake `sb_*` provider id).
    sessionId: managedSessionId ?? sessionGenerationId,
    managedSessionId,
    subjectId,
    sessionGenerationId,
  };
}

/**
 * Validates that authenticated bearer tokens are only ever sent to an approved
 * HTTPS production API origin (never to foreign Supabase refs or non-production `-candidate`/`-acceptance` functions).
 */
export function assertAllowedProductionApiBaseUrl(
  baseUrl: string | undefined,
  operationId: string,
  allowCandidateSimulation?: boolean
): string {
  const normalized = (baseUrl ?? '').trim().replace(/\/+$/, '');
  if (!normalized) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message: 'Authoritative Citizen API base URL (VITE_API_BASE_URL) is not configured.',
      operationId,
      statusCode: 503,
    });
  }
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Authoritative Citizen API base URL is malformed.',
      operationId,
      statusCode: 503,
    });
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Authoritative Citizen API base URL must be a clean HTTPS origin.',
      operationId,
      statusCode: 503,
    });
  }
  const canUseApprovedCandidate =
    !appConfig.isProduction &&
    (allowCandidateSimulation ?? appConfig.simulationIntegrationMode) &&
    isApprovedCandidateApiUrl(normalized);
  if (canUseApprovedCandidate) {
    return normalized;
  }
  if (/\.supabase\.co$/i.test(parsed.hostname)) {
    if (parsed.hostname.toLowerCase() !== APPROVED_PRODUCTION_SUPABASE_HOST) {
      throw new ApiClientError({
        code: 'UNAVAILABLE',
        message: 'Unapproved Supabase project ref cannot receive Citizen bearer tokens.',
        operationId,
        statusCode: 503,
      });
    }
    if (parsed.pathname !== '/functions/v1/owbd-api') {
      throw new ApiClientError({
        code: 'UNAVAILABLE',
        message: 'Non-production Supabase Edge Function origin cannot receive Citizen bearer tokens.',
        operationId,
        statusCode: 503,
      });
    }
  } else if (/\/owbd-api-(candidate|acceptance)(\/|$)/i.test(parsed.pathname)) {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Non-production acceptance or candidate origin cannot receive Citizen bearer tokens.',
      operationId,
      statusCode: 503,
    });
  } else if (!isApprovedProductionHost(parsed.hostname)) {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Unapproved API origin cannot receive Citizen bearer tokens.',
      operationId,
      statusCode: 503,
    });
  }
  return normalized;
}

/**
 * Validates that Supabase Managed Auth calls target only an approved HTTPS Supabase origin
 * (or localhost in non-production) with no embedded credentials or subpath spoofing.
 */
export function assertAllowedSupabaseAuthUrl(
  baseUrl: string | undefined,
  operationId: string
): string {
  const normalized = (baseUrl ?? '').trim().replace(/\/+$/, '');
  if (!normalized) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message: 'Supabase Managed Auth URL (VITE_SUPABASE_URL) is not configured.',
      operationId,
      statusCode: 503,
    });
  }
  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Supabase Managed Auth URL is malformed.',
      operationId,
      statusCode: 503,
    });
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Supabase Managed Auth URL must be a clean origin.',
      operationId,
      statusCode: 503,
    });
  }
  const isLocalDevHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  const isLocalDevHttp = !appConfig.isProduction && parsed.protocol === 'http:' && isLocalDevHost;
  if (parsed.protocol !== 'https:' && !isLocalDevHttp) {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Supabase Managed Auth URL must use HTTPS.',
      operationId,
      statusCode: 503,
    });
  }
  if (parsed.pathname && parsed.pathname !== '/') {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Supabase Managed Auth URL must not contain a subpath.',
      operationId,
      statusCode: 503,
    });
  }
  if (!isLocalDevHost && !isApprovedProductionHost(parsed.hostname)) {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Unapproved Supabase Auth origin cannot receive credentials or API keys.',
      operationId,
      statusCode: 503,
    });
  }
  return normalized;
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
    session_id: typeof raw.session_id === 'string' ? raw.session_id : undefined,
    expires_in: typeof raw.expires_in === 'number' ? raw.expires_in : undefined,
    expires_at: typeof raw.expires_at === 'number' ? raw.expires_at : undefined,
    user: raw.user ? validateSupabaseUserPayload(raw.user, operationId) : undefined,
  };
}

/**
 * Fetches the authoritative A78 `/session/access` projection for a verified Managed Auth bearer token.
 * Enforces production origin restrictions, `credentials: 'omit'`, `redirect: 'error'`,
 * envelope validation, and deep runtime schema validation.
 */
export async function fetchAuthoritativeSessionAccess(
  accessToken: string,
  config: ManagedApiEndpointConfig = {
    apiBaseUrl: appConfig.apiBaseUrl,
    supabaseAnonKey: appConfig.supabaseAnonKey,
  },
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
  operationId: string = CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId
): Promise<SessionAccessProjection> {
  if (!accessToken || !accessToken.trim()) {
    throw new ApiClientError({
      code: 'UNAUTHORIZED',
      message: 'Access token is required to resolve A78 session access.',
      operationId,
      statusCode: 401,
    });
  }

  const baseUrl = assertAllowedProductionApiBaseUrl(
    config.apiBaseUrl,
    operationId,
    config.allowCandidateSimulation
  );
  const url = `${baseUrl}/session/access`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${accessToken}`,
    'x-client-info': `owbd-citizen/${appConfig.appVersion}`,
  };
  if (config.supabaseAnonKey) {
    headers.apikey = config.supabaseAnonKey;
  }

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers,
      credentials: 'omit',
      redirect: 'error',
      signal,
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
            message: 'A78 session access endpoint returned invalid JSON.',
            operationId,
            statusCode: 502,
          });
        }
        parsed = {};
      }
    }

    if (!response.ok) {
      throw new ApiClientError(normalizeApiErrorEnvelope(parsed, response.status, operationId));
    }

    if (!rawText.trim()) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'A78 session access endpoint returned an empty response body.',
        operationId,
        statusCode: 502,
      });
    }

    const unwrapped = unwrapApiResponseEnvelope<unknown>(parsed, operationId);
    return validateSessionAccessProjection(unwrapped, operationId);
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
      message: error instanceof Error ? error.message : 'Unable to reach A78 session access service.',
      operationId,
      statusCode: 0,
      retryable: true,
    });
  }
}

/** Resolve the actual Rev30 citizen account state after ordinary managed sign-in.
 * Provider contact verification is not the same as application activation.
 * Existing A78 action grants, not client metadata, decide whether A85 may be read.
 */
export async function fetchManagedCitizenAccess(
  accessToken: string,
  user: SupabaseUserPayload,
  config: ManagedApiEndpointConfig,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
  operationId: string = CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId,
): Promise<SessionAccessProjection> {
  const projection = await fetchAuthoritativeSessionAccess(accessToken, config, signal, fetchImpl, operationId);
  // Validate provider identity and workspace before making any account request.
  resolveAuthoritativeCitizenProfile(user, projection, operationId);
  if (projection.accountStatus !== undefined) return projection;
  const actions = projection.allowedActions ?? [];
  if (!actions.includes('A85')) {
    if (actions.includes('A01')) {
      return {
        ...projection,
        accountStatus: 'PRE_ENROLLMENT',
        accountActivated: false,
        accessScope: 'PRE_ENROLLMENT',
      };
    }
    const isSimulationCandidate =
      !appConfig.isProduction &&
      (config.allowCandidateSimulation ?? appConfig.simulationIntegrationMode);
    const hasIndividualCitizenWorkspace =
      projection.allowedWorkspaces.some((ws) => CITIZEN_WORKSPACES.has(ws)) &&
      projection.activeRoles.some((r) => INDIVIDUAL_ROLES.has(r));
    if (isSimulationCandidate && hasIndividualCitizenWorkspace) {
      return {
        ...projection,
        accountStatus: 'ACTIVE',
        accountActivated: true,
        accessScope: 'ACTIVATED',
      };
    }
    throw new ApiClientError({
      code: 'UNEXPECTED_RESPONSE',
      message: 'A78 did not establish an authorized citizen account state.',
      operationId,
      statusCode: 502,
    });
  }
  const baseUrl = assertAllowedProductionApiBaseUrl(
    config.apiBaseUrl,
    operationId,
    config.allowCandidateSimulation
  );
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${accessToken}`,
    'x-client-info': `owbd-citizen/${appConfig.appVersion}`,
  };
  if (config.supabaseAnonKey) headers.apikey = config.supabaseAnonKey;
  const response = await fetchImpl(`${baseUrl}/me/preferences`, {
    method: 'GET',
    headers,
    credentials: 'omit',
    redirect: 'error',
    signal,
  });
  let raw: unknown;
  try {
    raw = await response.json();
  } catch {
    if (!response.ok) throw new ApiClientError(normalizeApiErrorEnvelope({}, response.status, operationId));
    throw new ApiClientError({
      code: 'UNEXPECTED_RESPONSE',
      message: 'A85 returned invalid JSON.',
      operationId,
      statusCode: 502,
    });
  }
  if (!response.ok) throw new ApiClientError(normalizeApiErrorEnvelope(raw, response.status, operationId));
  const account = validateHostedAccountPreferences(unwrapApiResponseEnvelope(raw, operationId), operationId);
  if (projection.clientReference && account.clientRef && projection.clientReference !== account.clientRef) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'A78 and A85 account references do not match.',
      operationId,
      statusCode: 403,
    });
  }
  const active = account.status === 'ACTIVE';
  return {
    ...projection,
    accountStatus: account.status,
    accountActivated: active,
    accessScope: active ? 'ACTIVATED' : 'PRE_ENROLLMENT',
    clientReference: account.clientRef ?? projection.clientReference,
    preferredLanguage: account.preferredLanguage === 'BN' ? 'bn' : 'en',
  };
}

/**
 * Resolves an authoritative Citizen AuthUserProfile from verified Supabase identity (`user`)
 * combined with the backend-authoritative A78 `/session/access` projection (`projection`).
 *
 * Security invariants:
 * - Verifies provider identity `user.id === projection.subjectId`.
 * - Rejects banned/suspended/inactive/revoked/locked accounts and staff identities.
 * - Never derives accountType, permissions, or company ownership from `user_metadata`.
 * - Never fabricates fine-grained permissions, accountType, or companyId.
 * - Strictly isolates Individual vs Company workspaces and active companyAccess records.
 */
export function resolveAuthoritativeCitizenProfile(
  user: SupabaseUserPayload,
  projection: SessionAccessProjection,
  operationId: string = CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId
): AuthUserProfile {
  if (projection.subjectId.trim() !== user.id.trim()) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'A78 session access projection subject does not match authenticated provider user.',
      operationId,
      statusCode: 403,
    });
  }

  if (user.banned_until && Date.parse(user.banned_until) > Date.now()) {
    throw new ApiClientError({
      code: 'SESSION_REVOKED',
      message: 'This account is suspended or revoked.',
      operationId,
      statusCode: 403,
    });
  }

  const TERMINAL_BLOCKED_STATUSES = new Set(['SUSPENDED', 'INACTIVE', 'REVOKED', 'LOCKED']);
  if (
    projection.isActive === false ||
    (projection.accountStatus && TERMINAL_BLOCKED_STATUSES.has(projection.accountStatus))
  ) {
    throw new ApiClientError({
      code: 'SESSION_REVOKED',
      message: 'Citizen account status is inactive, suspended, or revoked.',
      operationId,
      statusCode: 403,
    });
  }

  if (isStaffOnlyAccount(user) || projection.activeRoles.some((r) => isStaffRoleName(r))) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'Staff accounts cannot access the Citizen portal.',
      operationId,
      statusCode: 403,
    });
  }

  if (projection.allowedWorkspaces.some((ws) => STAFF_WORKSPACES.has(ws))) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'Non-citizen workspace identity cannot access the Citizen portal.',
      operationId,
      statusCode: 403,
    });
  }

  if (
    projection.activeRoles.length === 0 ||
    projection.allowedWorkspaces.length === 0 ||
    !projection.allowedWorkspaces.some((ws) => CITIZEN_WORKSPACES.has(ws))
  ) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'A78 projection did not authorize Citizen workspace access.',
      operationId,
      statusCode: 403,
    });
  }

  const companyAccessList = projection.companyAccess ?? [];
  const activeCompanyRecords = companyAccessList.filter((rec) => rec.status === 'ACTIVE');

  let matchedCompanyRecord: CompanyAccessRecord | undefined;
  if (projection.companyId) {
    if (companyAccessList.length > 0) {
      matchedCompanyRecord = companyAccessList.find(
        (rec) => rec.companyId === projection.companyId
      );
      if (!matchedCompanyRecord || matchedCompanyRecord.status !== 'ACTIVE') {
        throw new ApiClientError({
          code: 'FORBIDDEN',
          message: 'Company access binding for this account is inactive, revoked, or missing.',
          operationId,
          statusCode: 403,
        });
      }
    }
  } else if (activeCompanyRecords.length > 0) {
    matchedCompanyRecord = activeCompanyRecords[0];
  }

  const hasCompanyWorkspace = projection.allowedWorkspaces.some(
    (ws) => ws === 'COMPANY' || ws === 'CITIZEN_COMPANY'
  );
  const hasCompanyRole = projection.activeRoles.some((role) => COMPANY_ROLES.has(role));
  const hasIndividualWorkspace = projection.allowedWorkspaces.some(
    (ws) => ws === 'INDIVIDUAL' || ws === 'CITIZEN_INDIVIDUAL' || ws === 'CITIZEN'
  );
  const hasIndividualRole = projection.activeRoles.some((role) => INDIVIDUAL_ROLES.has(role));

  const authoritativeCompanyId = projection.companyId ?? matchedCompanyRecord?.companyId;

  let accountType: AccountType;
  if (projection.accountType === 'COMPANY') {
    if (!authoritativeCompanyId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'A78 Company projection is missing authoritative company ownership.',
        operationId,
        statusCode: 403,
      });
    }
    accountType = 'COMPANY';
  } else if (projection.accountType === 'INDIVIDUAL') {
    if (authoritativeCompanyId || hasCompanyWorkspace || hasCompanyRole || activeCompanyRecords.length > 0) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'A78 Individual projection contains incompatible company scope.',
        operationId,
        statusCode: 403,
      });
    }
    accountType = 'INDIVIDUAL';
  } else if (hasCompanyWorkspace || hasCompanyRole || Boolean(authoritativeCompanyId)) {
    if (!authoritativeCompanyId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'A78 Company access requires an active authoritative companyId binding.',
        operationId,
        statusCode: 403,
      });
    }
    accountType = 'COMPANY';
  } else if (companyAccessList.length > 0 && activeCompanyRecords.length === 0) {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'Company access records are inactive or revoked.',
      operationId,
      statusCode: 403,
    });
  } else if (hasIndividualWorkspace && hasIndividualRole) {
    accountType = 'INDIVIDUAL';
  } else {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'A78 projection did not authorize a recognized Individual or Company Citizen role.',
      operationId,
      statusCode: 403,
    });
  }

  // Strictly resolve permissions from A78 projection / active companyAccess.
  // Never fabricate fine-grained permissions: when backend omits `permissions` in the minimal
  // Rev29 A78 shape ({ subjectId, activeRoles, allowedWorkspaces }), grant only CITIZEN_PORTAL_ACCESS.
  let resolvedPermissions: readonly CitizenPermission[];
  const explicitPermissions =
    accountType === 'COMPANY' && matchedCompanyRecord?.permissions !== undefined
      ? matchedCompanyRecord.permissions
      : projection.permissions;

  if (explicitPermissions !== undefined) {
    resolvedPermissions = validateCitizenPermissions(explicitPermissions);
  } else {
    resolvedPermissions = ['CITIZEN_PORTAL_ACCESS'];
  }

  const meta = user.user_metadata ?? {};
  const preferredLanguage = projection.preferredLanguage ?? normalizeLanguageCode(
    typeof meta.preferredLanguage === 'string' ? meta.preferredLanguage : 'en'
  );

  const isPreEnrollmentFromA78 =
    projection.accountStatus === 'PRE_ENROLLMENT' ||
    projection.accountStatus === 'PENDING_ACTIVATION' ||
    projection.isPreEnrollment === true ||
    projection.accessScope === 'PRE_ENROLLMENT' ||
    projection.accountActivated === false;

  // Authoritative A78 activation state strictly supersedes email_confirmed_at:
  // a pre-enrollment or pending-activation account must NEVER be promoted to activated
  // solely because the identity provider confirmed email/phone.
  const authoritativeActivated =
    projection.accountActivated !== undefined
      ? projection.accountActivated
      : isPreEnrollmentFromA78
        ? false
        : projection.accountStatus === 'ACTIVE'
          ? true
          : Boolean(user.email_confirmed_at || user.phone_confirmed_at);

  const authoritativeAccessScope =
    projection.accessScope ?? (authoritativeActivated ? 'ACTIVATED' : 'PRE_ENROLLMENT');
  const authoritativeAccountStatus =
    projection.accountStatus ?? (authoritativeActivated ? 'ACTIVE' : 'PRE_ENROLLMENT');

  const safeDisplayEmail = sanitizeCitizenDisplayEmail(user.email);
  const profile: AuthUserProfile = {
    userId: user.id,
    clientReference: projection.clientReference,
    accountType,
    accountStatus: authoritativeAccountStatus,
    accessScope: authoritativeAccessScope,
    ...(projection.allowedActions !== undefined ? { allowedActions: projection.allowedActions } : {}),
    fullNameEn:
      typeof meta.fullNameEn === 'string' && meta.fullNameEn.trim()
        ? meta.fullNameEn.trim()
        : safeDisplayEmail
          ? safeDisplayEmail.split('@')[0]
          : 'Citizen User',
    fullNameBn:
      typeof meta.fullNameBn === 'string' && meta.fullNameBn.trim()
        ? meta.fullNameBn.trim()
        : typeof meta.fullNameEn === 'string' && meta.fullNameEn.trim()
          ? meta.fullNameEn.trim()
          : 'সিটিজেন ব্যবহারকারী',
    email: safeDisplayEmail,
    phone:
      typeof user.phone === 'string' && user.phone
        ? user.phone
        : typeof meta.phone === 'string'
          ? meta.phone
          : '',
    emailVerified: Boolean(safeDisplayEmail && user.email_confirmed_at),
    phoneVerified: Boolean(user.phone_confirmed_at),
    accountActivated: authoritativeActivated,
    preferredLanguage,
    permissions: resolvedPermissions,
    companyId: accountType === 'COMPANY' ? authoritativeCompanyId : undefined,
    companyName:
      accountType === 'COMPANY'
        ? matchedCompanyRecord?.companyName ??
          projection.companyName ??
          (typeof meta.companyName === 'string' ? meta.companyName : undefined)
        : undefined,
    companyRegNumber:
      accountType === 'COMPANY'
        ? matchedCompanyRecord?.companyRegNumber ??
          projection.companyRegNumber ??
          (typeof meta.companyRegNumber === 'string' ? meta.companyRegNumber : undefined)
        : undefined,
    representativeTitle:
      accountType === 'COMPANY'
        ? matchedCompanyRecord?.representativeTitle ??
          projection.representativeTitle ??
          (typeof meta.representativeTitle === 'string' ? meta.representativeTitle : undefined)
        : undefined,
  };

  assertAuthorizedCitizenAccount(user, profile, operationId);
  return profile;
}

/**
 * Builds an authenticated Citizen session from a Supabase Managed Auth token payload
 * paired with an authoritative A78 `/session/access` projection.
 */
export function buildSessionFromSupabaseAndA78(
  payload: SupabaseAuthTokenPayload,
  projection: SessionAccessProjection,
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

  const profile = resolveAuthoritativeCitizenProfile(payload.user, projection, operationId);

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

  const identity = resolveAuthoritativeSessionIdentity(
    payload.access_token,
    payload.user.id,
    projection.sessionId ?? payload.session_id
  );

  return {
    sessionId: identity.sessionId,
    managedSessionId: identity.managedSessionId,
    subjectId: identity.subjectId,
    sessionGenerationId: identity.sessionGenerationId,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    expiresAt,
    authTransport: 'MANAGED_SUPABASE',
    accountContext: profile.accountType,
    user: profile,
  };
}

/**
 * Maps a Supabase Managed Auth user payload into an AuthUserProfile (fail-closed fallback
 * when no backend API base URL is configured to serve A78 `/session/access`).
 * SECURITY:
 * - Authorization-sensitive attributes (`accountType`, `companyId`, `clientReference`, `permissions`)
 *   MUST come exclusively from backend-signed `app_metadata`. Never falls back to user-writable `user_metadata`.
 * - Never defaults a missing or invalid `app_metadata.account_type` to `INDIVIDUAL` (fail-closed).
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

  const safeDisplayEmail = sanitizeCitizenDisplayEmail(user.email);
  return {
    userId: user.id,
    clientReference: authoritativeClientRef,
    accountType,
    fullNameEn:
      typeof meta.fullNameEn === 'string' && meta.fullNameEn.trim()
        ? meta.fullNameEn.trim()
        : safeDisplayEmail
          ? safeDisplayEmail.split('@')[0]
          : 'Citizen User',
    fullNameBn:
      typeof meta.fullNameBn === 'string' && meta.fullNameBn.trim()
        ? meta.fullNameBn.trim()
        : typeof meta.fullNameEn === 'string' && meta.fullNameEn.trim()
          ? meta.fullNameEn.trim()
          : 'সিটিজেন ব্যবহারকারী',
    email: safeDisplayEmail,
    phone:
      typeof user.phone === 'string' && user.phone
        ? user.phone
        : typeof meta.phone === 'string'
          ? meta.phone
          : '',
    emailVerified: Boolean(safeDisplayEmail && user.email_confirmed_at),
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
        'Backend did not return verified CITIZEN_PORTAL_ACCESS permissions.',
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

  const identity = resolveAuthoritativeSessionIdentity(
    payload.access_token,
    payload.user.id,
    payload.session_id
  );

  return {
    sessionId: identity.sessionId,
    managedSessionId: identity.managedSessionId,
    subjectId: identity.subjectId,
    sessionGenerationId: identity.sessionGenerationId,
    accessToken: payload.access_token,
    refreshToken: payload.refresh_token,
    expiresAt,
    authTransport: 'MANAGED_SUPABASE',
    accountContext: profile.accountType,
    user: profile,
  };
}

/**
 * A77: Revokes active scoped file grants on the production owbd-api before provider logout.
 * Strictly refuses non-production origins (`-candidate`, `-acceptance`) and requires explicit
 * `{ data: { accepted: true }, meta }` confirmation.
 */
export async function revokeManagedSessionGrants(
  accessToken: string,
  config: ManagedApiEndpointConfig = {
    apiBaseUrl: appConfig.apiBaseUrl,
    supabaseAnonKey: appConfig.supabaseAnonKey,
  },
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  const operationId = CITIZEN_API_OPERATIONS.AUTH_LOGOUT.operationId;
  const baseUrl = assertAllowedProductionApiBaseUrl(
    config.apiBaseUrl,
    operationId,
    config.allowCandidateSimulation
  );
  const url = `${baseUrl}/session/revoke-file-grants`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`,
    'x-client-info': `owbd-citizen/${appConfig.appVersion}`,
  };
  if (config.supabaseAnonKey) {
    headers.apikey = config.supabaseAnonKey;
  }

  const response = await fetchImpl(url, {
    method: 'POST',
    headers,
    credentials: 'omit',
    redirect: 'error',
    body: '{}',
  });

  if (response.status !== 200) {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: `Scoped file grant revocation failed with HTTP ${response.status}.`,
      operationId,
      statusCode: 503,
    });
  }

  const rawText = await response.text();
  let parsed: unknown;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Scoped file grant revocation returned invalid JSON.',
      operationId,
      statusCode: 503,
    });
  }

  const unwrapped = unwrapApiResponseEnvelope<unknown>(parsed, operationId);
  if (!isPlainObject(unwrapped) || unwrapped.accepted !== true) {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Backend did not confirm scoped file grant revocation.',
      operationId,
      statusCode: 503,
    });
  }
}

/**
 * A77: Executes server-side scoped file-grant revocation prior to provider global logout.
 * A failed grant revocation never suppresses provider logout, but surfaces an UNAVAILABLE
 * error so the caller knows server revocation was incomplete.
 */
export async function completeManagedLogout(
  revokeGrants: () => Promise<void>,
  providerLogout: () => Promise<void>
): Promise<void> {
  let grantRevocationError: unknown = null;
  try {
    await revokeGrants();
  } catch (error) {
    grantRevocationError = error;
  }

  await providerLogout();

  if (grantRevocationError !== null) {
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Scoped file grant revocation could not be confirmed before provider logout.',
      operationId: CITIZEN_API_OPERATIONS.AUTH_LOGOUT.operationId,
      statusCode: 503,
    });
  }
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

  const safeSupabaseUrl = assertAllowedSupabaseAuthUrl(
    appConfig.supabaseUrl,
    options.contract.operationId
  );
  const url = `${safeSupabaseUrl}${options.path}`;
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
      redirect: 'error',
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

async function resolveSessionWithAuthoritativeAccess(
  payload: SupabaseAuthTokenPayload,
  operationId: string,
  signal?: AbortSignal
): Promise<AuthSession> {
  if (!payload.access_token || !payload.user) {
    throw new ApiClientError({
      code: 'UNAUTHORIZED',
      message: 'Managed authentication response did not include an active session.',
      operationId,
      statusCode: 401,
    });
  }

  if (appConfig.apiBaseUrl) {
    const projection = await fetchManagedCitizenAccess(
      payload.access_token,
      payload.user,
      {
        apiBaseUrl: appConfig.apiBaseUrl,
        supabaseAnonKey: appConfig.supabaseAnonKey,
      },
      signal,
      fetch,
      operationId
    );
    return buildSessionFromSupabaseAndA78(payload, projection, operationId);
  }

  return buildSessionFromSupabasePayload(payload, operationId);
}

/**
 * Centralized Supabase Managed Auth + A78 Access Projection adapter for B01 operations
 * A73, A74, A75, A77, and A78.
 * Strictly uses public publishable/anon key + user JWT Bearer headers (never service-role keys),
 * authorizes through backend A78 `/session/access`, never fabricates local permissions or
 * estimated expiry timestamps, and keeps tokens strictly in memory.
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
    return resolveSessionWithAuthoritativeAccess(
      payload,
      CITIZEN_API_OPERATIONS.AUTH_LOGIN.operationId
    );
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
    return resolveSessionWithAuthoritativeAccess(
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

    const operationId = CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId;
    const jwtExpiryIso = parseJwtExpiryIso(accessToken);
    if (!jwtExpiryIso || Date.parse(jwtExpiryIso) <= Date.now()) {
      throw new ApiClientError({
        code: 'SESSION_EXPIRED',
        message: 'Access token is missing a valid future expiry claim.',
        operationId,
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
    const user = validateSupabaseUserPayload(rawUser, operationId);

    let profile: AuthUserProfile;
    let projectionSessionId: string | undefined;
    if (appConfig.apiBaseUrl) {
      const projection = await fetchManagedCitizenAccess(
        accessToken,
        user,
        {
          apiBaseUrl: appConfig.apiBaseUrl,
          supabaseAnonKey: appConfig.supabaseAnonKey,
        },
        signal,
        fetch,
        operationId
      );
      projectionSessionId = projection.sessionId;
      profile = resolveAuthoritativeCitizenProfile(user, projection, operationId);
    } else {
      profile = mapSupabaseUserToCitizenProfile(user, operationId);
      assertAuthorizedCitizenAccount(user, profile, operationId);
    }

    const identity = resolveAuthoritativeSessionIdentity(
      accessToken,
      user.id,
      projectionSessionId
    );

    return {
      sessionId: identity.sessionId,
      managedSessionId: identity.managedSessionId,
      subjectId: identity.subjectId,
      sessionGenerationId: identity.sessionGenerationId,
      accessToken,
      expiresAt: jwtExpiryIso,
      authTransport: 'MANAGED_SUPABASE',
      accountContext: profile.accountType,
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
    return resolveSessionWithAuthoritativeAccess(
      payload,
      CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION.operationId
    );
  },

  async establishSessionFromSimulationTokens(
    sessionPayload: SimulationManagedSessionPayload,
    options?: {
      caseId?: string;
      phone?: string;
      operationId?: string;
      baseUrlOverride?: string;
      allowCandidateSimulation?: boolean;
      signal?: AbortSignal;
      fetchImpl?: typeof fetch;
    }
  ): Promise<AuthSession> {
    const operationId = options?.operationId ?? CITIZEN_API_OPERATIONS.AUTH_LOGIN.operationId;
    const accessToken = sessionPayload.access_token.trim();
    const refreshToken = sessionPayload.refresh_token.trim();
    const jwtExpiryIso = parseJwtExpiryIso(accessToken);
    const rawExpiresAt = sessionPayload.expires_at;
    const expiresAt =
      typeof rawExpiresAt === 'number' && Number.isFinite(rawExpiresAt) && rawExpiresAt > 0
        ? new Date(rawExpiresAt > 1e12 ? rawExpiresAt : rawExpiresAt * 1000).toISOString()
        : typeof rawExpiresAt === 'string' && rawExpiresAt.trim() && !Number.isNaN(Date.parse(rawExpiresAt))
          ? rawExpiresAt.trim()
          : jwtExpiryIso ??
            (typeof sessionPayload.expires_in === 'number' && sessionPayload.expires_in > 0
              ? new Date(Date.now() + sessionPayload.expires_in * 1000).toISOString()
              : null);

    if (!expiresAt || Date.parse(expiresAt) <= Date.now()) {
      throw new ApiClientError({
        code: 'SESSION_EXPIRED',
        message: 'Simulation session token does not contain a valid future expiry.',
        operationId,
        statusCode: 401,
      });
    }

    const jwtSub = parseJwtSubjectId(accessToken);
    let user: SupabaseUserPayload;
    if (jwtSub) {
      user = {
        id: jwtSub,
        phone: options?.phone,
        phone_confirmed_at: new Date().toISOString(),
        user_metadata: options?.phone ? { phone: options.phone } : {},
        app_metadata: {},
      };
    } else if (appConfig.managedAuthReady) {
      const rawUser = await callSupabaseAuth({
        contract: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION,
        path: '/auth/v1/user',
        method: 'GET',
        accessToken,
        signal: options?.signal,
      });
      user = validateSupabaseUserPayload(rawUser, operationId);
    } else {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'Simulation access token is missing subject identity claim.',
        operationId,
        statusCode: 502,
      });
    }

    const apiBaseUrl = options?.baseUrlOverride ?? appConfig.apiBaseUrl;
    const allowCandidateSimulation =
      options?.allowCandidateSimulation ??
      (appConfig.simulationIntegrationMode && !appConfig.isProduction);

    const projection = await fetchManagedCitizenAccess(
      accessToken,
      user,
      {
        apiBaseUrl,
        supabaseAnonKey: appConfig.supabaseAnonKey,
        allowCandidateSimulation,
      },
      options?.signal,
      options?.fetchImpl ?? fetch,
      operationId
    );

    const profile = resolveAuthoritativeCitizenProfile(user, projection, operationId);
    // Guarantee synthetic provider email alias is never exposed on simulation password sessions
    const sanitizedProfile: AuthUserProfile = {
      ...profile,
      email: sanitizeCitizenDisplayEmail(profile.email, true),
      emailVerified: false,
      phone: profile.phone || options?.phone || '',
    };

    const identity = resolveAuthoritativeSessionIdentity(
      accessToken,
      user.id,
      projection.sessionId ?? sessionPayload.session_id
    );

    return {
      sessionId: identity.sessionId,
      managedSessionId: identity.managedSessionId,
      subjectId: identity.subjectId,
      sessionGenerationId: identity.sessionGenerationId,
      accessToken,
      refreshToken,
      expiresAt,
      authTransport: 'MANAGED_SUPABASE',
      authMode: 'SIMULATION_PASSWORD',
      ...(options?.caseId ? { activeCaseId: options.caseId } : {}),
      accountContext: sanitizedProfile.accountType,
      user: sanitizedProfile,
    };
  },

  async logout(accessToken: string | null): Promise<void> {
    if (!accessToken) return;
    await completeManagedLogout(
      async () => {
        // Missing configuration is a failed revocation, not a confirmed logout.
        // completeManagedLogout still attempts provider logout in that case.
        await revokeManagedSessionGrants(accessToken, {
          apiBaseUrl: appConfig.apiBaseUrl,
          supabaseAnonKey: appConfig.supabaseAnonKey,
          allowCandidateSimulation: appConfig.simulationIntegrationMode && !appConfig.isProduction,
        });
      },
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
