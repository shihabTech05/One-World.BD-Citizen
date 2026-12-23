import { ApiClientError } from '../client/httpClient';
import {
  APPROVED_PRODUCTION_SUPABASE_HOST,
  isApprovedProductionHost,
} from '../../app/configuration/env';
import { normalizeLanguageCode } from '../../localization/i18next';
import { isValidSha256Hex } from '../../utilities/crypto';
import type { TranslationDictionary } from '../../localization/en';
import { normalizeCaseViewToApplicationInput } from './canonicalFieldMapper';
import type {
  AccountAccessScope,
  AccountType,
  ApplicationDocument,
  ApplicationFormData,
  ApplicationStatus,
  ApplicationTimelineEvent,
  AuthClaimRecoveryResponse,
  AuthRecoveryConfirmResponse,
  AuthRecoveryRequestResponse,
  AuthResendVerificationResponse,
  AuthSession,
  AuthUserProfile,
  AuthorizedDocumentPreview,
  AuthorizedReportDownload,
  CitizenApplication,
  CitizenPermission,
  ClaimStatus,
  CompanyAccessRecord,
  CompanyCasePage,
  CompanyCaseRow,
  CompanyCitizenCreateResponse,
  CompanyCitizenDetailResponse,
  CompanyCitizenPage,
  CompanyRosterCitizen,
  DashboardSummary,
  DocumentSlotCode,
  DocumentSlotDefinition,
  DocumentUploadStatus,
  EvidenceRequestItem,
  EvidenceRequestResponseView,
  FileGrantDescriptor,
  FM02PersonalInfo,
  FM03PassportInfo,
  FM04ContactAddressInfo,
  FM05EmploymentInfo,
  FM07DeclarationInfo,
  HostedAccountPreferences,
  NotificationItem,
  PaymentOrder,
  PaymentReceipt,
  PaymentOrderStatusSnapshot,
  PaymentStatus,
  PublishedNoticeDescriptor,
  RequestResponseUploadStageDescriptor,
  UploadAttachmentView,
  PublishedWellbeingArticle,
  ReferenceDataset,
  ReferenceGeoDistrict,
  ReferenceGeoDivision,
  ReferenceGeoUpazila,
  ReferenceOption,
  ReferenceSetKind,
  ReferenceSetResponse,
  ReleasedReportProjection,
  ReportStatus,
  SessionAccessProjection,
  SimulationCaseProfileProjection,
  SimulationFirstTimeResponse,
  SimulationForgotPasswordResponse,
  SimulationLoginResponse,
  SimulationManagedSessionPayload,
  SimulationProfileDocument,
  SimulationSetPasswordResponse,
  UploadBytesReceipt,
  UploadStageDescriptor,
  VerificationReport,
} from './types';
import { normalizeSimulationLoginCode } from '../../utilities/validation';

const VALID_PERMISSIONS = new Set<CitizenPermission>([
  'CITIZEN_PORTAL_ACCESS',
  'MANAGE_INDIVIDUAL_APPLICATIONS',
  'MANAGE_COMPANY_ROSTER',
  'SUBMIT_ROSTER_APPLICATIONS',
  'SIMULATE_PAYMENT',
  'VIEW_VERIFICATION_REPORTS',
  'RESPOND_EVIDENCE',
]);

const VALID_APPLICATION_STATUSES = new Set<ApplicationStatus>([
  'DRAFT',
  'SUBMITTED_PENDING_PAYMENT',
  'PAID_PENDING_ACTIVATION',
  'PAID_PENDING_REVIEW',
  'BD_OFFICE_INTAKE',
  'EVIDENCE_REQUESTED',
  'REOPENED_FOR_CORRECTION',
  'SERBIA_OFFICE_PROCESSING',
  'READY_FOR_TRANSFER',
  'TRANSFERRED',
  'REPORT_RELEASED',
  'CANCELLED',
]);

function requireSafeApplicationStatus(
  obj: Record<string, unknown>,
  key: string,
  operationId: string,
  contextName: string
): ApplicationStatus {
  const val = obj[key];
  if (typeof val !== 'string' || !val.trim()) {
    throwUnexpectedResponse(operationId, `${contextName} is missing status field "${key}".`);
  }
  const trimmed = val.trim();
  if (VALID_APPLICATION_STATUSES.has(trimmed as ApplicationStatus)) {
    return trimmed as ApplicationStatus;
  }
  if (/^[A-Z][A-Z0-9_]{1,63}$/.test(trimmed)) {
    return trimmed as ApplicationStatus;
  }
  throwUnexpectedResponse(operationId, `${contextName} has invalid enum value for "${key}".`);
}

const VALID_PAYMENT_STATUSES = new Set<PaymentStatus>([
  'UNPAID',
  'ORDER_CREATED',
  'PAID',
  'FAILED',
  'EXPIRED',
  'CANCELLED',
]);

const VALID_CLAIM_STATUSES = new Set<ClaimStatus>([
  'UNCLAIMED',
  'PENDING_VERIFICATION',
  'CLAIMED',
]);

const VALID_DOCUMENT_SLOTS = new Set<DocumentSlotCode>([
  'DOC_PASSPORT_BIO',
  'DOC_NID',
  'DOC_PHOTO',
  'DOC_JOB_OFFER',
  'DOC_POLICE_CLEARANCE',
  'DOC_TRADE_CERT',
  'DOC_POA',
  'DOC_SUPPORTING',
]);

const VALID_DOCUMENT_STATUSES = new Set<DocumentUploadStatus>([
  'MISSING',
  'UPLOADED',
  'VERIFIED',
  'REJECTED_RESUBMIT_REQUIRED',
]);

const VALID_REPORT_STATUSES = new Set<ReportStatus>([
  'RELEASED',
  'SUPERSEDED',
  'WITHDRAWN',
  'REVOKED',
]);

const VALID_REPORT_OUTCOMES = new Set<VerificationReport['findings'][number]['outcome']>([
  'CONFIRMED',
  'NOTED',
  'PENDING',
]);

const VALID_OFFICE_ORIGINS = new Set<VerificationReport['officeOrigin']>([
  'BD_OFFICE',
  'SERBIA_OFFICE',
]);

const VALID_TIMELINE_OFFICES = new Set<ApplicationTimelineEvent['office']>([
  'CITIZEN_PORTAL',
  'BD_OFFICE',
  'SERBIA_OFFICE',
  'PAYMENT_SYSTEM',
]);

const VALID_EVIDENCE_STATUSES = new Set<EvidenceRequestItem['status']>([
  'OPEN',
  'SUBMITTED',
  'RESOLVED',
]);

const VALID_ALLOWED_ACTIONS = new Set<CitizenApplication['allowedActions'][number]>([
  'EDIT_DRAFT',
  'CANCEL_DRAFT',
  'SUBMIT_APPLICATION',
  'INITIATE_PAYMENT',
  'VIEW_RECEIPT',
  'RESPOND_EVIDENCE',
  'CORRECT_REOPENED',
  'VIEW_REPORT',
]);

const VALID_NOTIFICATION_CATEGORIES = new Set<NotificationItem['category']>([
  'APPLICATION',
  'PAYMENT',
  'EVIDENCE',
  'REPORT',
  'ACCOUNT',
]);

const VALID_WELLBEING_CATEGORIES = new Set<PublishedWellbeingArticle['category']>([
  'PRE_DEPARTURE',
  'WORKPLACE_RIGHTS',
  'EMERGENCY_CONTACTS',
  'DOCUMENT_SAFETY',
]);

const VALID_FM02_GENDERS = new Set<FM02PersonalInfo['fm02_gender']>(['', 'MALE', 'FEMALE', 'OTHER']);
const VALID_FM02_MARITAL = new Set<FM02PersonalInfo['fm02_marital_status']>([
  '',
  'SINGLE',
  'MARRIED',
  'DIVORCED',
  'WIDOWED',
]);
const VALID_FM03_PASSPORT_TYPES = new Set<FM03PassportInfo['fm03_passport_type']>([
  '',
  'ORDINARY',
  'DIPLOMATIC',
  'SERVICE',
  'OTHER',
]);
const VALID_FM03_YES_NO = new Set<FM03PassportInfo['fm03_prior_schengen_serbia_travel']>([
  '',
  'YES',
  'NO',
]);
const VALID_FM05_EDUCATION = new Set<FM05EmploymentInfo['fm05_education_level']>([
  '',
  'SECONDARY',
  'HIGHER_SECONDARY',
  'DIPLOMA',
  'BACHELORS',
  'MASTERS',
  'VOCATIONAL',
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

function requireNonEmptyString(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): string {
  const val = obj[field];
  if (typeof val !== 'string' || !val.trim()) {
    throwUnexpectedResponse(operationId, `${entityName} is missing required string field "${field}".`);
  }
  return val.trim();
}

function requireString(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): string {
  const val = obj[field];
  if (typeof val !== 'string') {
    throwUnexpectedResponse(operationId, `${entityName} requires string field "${field}".`);
  }
  return val;
}

function optionalString(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): string | undefined {
  const val = obj[field];
  if (val === undefined || val === null) {
    return undefined;
  }
  if (typeof val !== 'string') {
    throwUnexpectedResponse(operationId, `${entityName} field "${field}" must be a string when provided.`);
  }
  return val;
}

function requireBoolean(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): boolean {
  const val = obj[field];
  if (typeof val !== 'boolean') {
    throwUnexpectedResponse(operationId, `${entityName} is missing required boolean field "${field}".`);
  }
  return val;
}

function requireFiniteNumber(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): number {
  const val = obj[field];
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throwUnexpectedResponse(operationId, `${entityName} is missing required numeric field "${field}".`);
  }
  return val;
}

function requireNonNegativeNumber(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): number {
  const val = requireFiniteNumber(obj, field, operationId, entityName);
  if (val < 0) {
    throwUnexpectedResponse(operationId, `${entityName} field "${field}" must be non-negative.`);
  }
  return val;
}

function optionalNonNegativeNumber(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): number | undefined {
  const val = obj[field];
  if (val === undefined || val === null) {
    return undefined;
  }
  if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
    throwUnexpectedResponse(operationId, `${entityName} field "${field}" must be a non-negative finite number.`);
  }
  return val;
}

function requireIsoTimestamp(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): string {
  const val = requireNonEmptyString(obj, field, operationId, entityName);
  if (Number.isNaN(Date.parse(val))) {
    throwUnexpectedResponse(operationId, `${entityName} has invalid ISO timestamp field "${field}".`);
  }
  return val;
}

function optionalIsoTimestamp(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): string | undefined {
  const val = obj[field];
  if (val === undefined || val === null) {
    return undefined;
  }
  if (typeof val !== 'string' || !val.trim() || Number.isNaN(Date.parse(val))) {
    throwUnexpectedResponse(operationId, `${entityName} has invalid optional timestamp field "${field}".`);
  }
  return val.trim();
}

function requireEnum<T extends string>(
  obj: Record<string, unknown>,
  field: string,
  allowed: ReadonlySet<T>,
  operationId: string,
  entityName: string
): T {
  const val = obj[field];
  if (typeof val !== 'string' || !allowed.has(val as T)) {
    throwUnexpectedResponse(operationId, `${entityName} has invalid enum value for "${field}".`);
  }
  return val as T;
}

function requireStringArray(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): string[] {
  const val = obj[field];
  if (!Array.isArray(val) || val.some((entry) => typeof entry !== 'string')) {
    throwUnexpectedResponse(operationId, `${entityName} field "${field}" must be an array of strings.`);
  }
  return val.slice();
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

function parseJwtPayloadObject(accessToken: string): Record<string, unknown> | null {
  const parts = accessToken.split('.');
  if (parts.length !== 3 || !parts[1]) return null;
  const decoded = decodeBase64UrlSegment(parts[1]);
  if (!decoded) return null;
  try {
    const payload = JSON.parse(decoded);
    return isPlainObject(payload) ? payload : null;
  } catch {
    return null;
  }
}

/**
 * Extracts the authoritative numeric `exp` claim from a JWT access token without
 * fabricating or estimating a local fallback lifetime.
 */
export function parseJwtExpiryIso(accessToken: string): string | null {
  const payload = parseJwtPayloadObject(accessToken);
  if (!payload) return null;
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || payload.exp <= 0) {
    return null;
  }
  return new Date(payload.exp * 1000).toISOString();
}

/**
 * Extracts the authoritative `session_id` (or `sid`) claim from a Managed Auth JWT.
 * Returns `null` when absent — never fabricates a provider session ID.
 */
export function parseJwtSessionId(accessToken: string): string | null {
  const payload = parseJwtPayloadObject(accessToken);
  if (!payload) return null;
  const candidate =
    typeof payload.session_id === 'string'
      ? payload.session_id
      : typeof payload.sid === 'string'
        ? payload.sid
        : '';
  const trimmed = candidate.trim();
  return trimmed ? trimmed : null;
}

/**
 * Extracts the authoritative `sub` identity claim from a Managed Auth JWT.
 */
export function parseJwtSubjectId(accessToken: string): string | null {
  const payload = parseJwtPayloadObject(accessToken);
  if (!payload) return null;
  const trimmed = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  return trimmed ? trimmed : null;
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

const VALID_ACCESS_ACCOUNT_STATUSES = new Set<
  NonNullable<SessionAccessProjection['accountStatus']>
>(['ACTIVE', 'PRE_ENROLLMENT', 'PENDING_ACTIVATION', 'SUSPENDED', 'INACTIVE', 'REVOKED', 'LOCKED']);

const VALID_ACCESS_SCOPES = new Set<AccountAccessScope>(['ACTIVATED', 'PRE_ENROLLMENT']);

const VALID_COMPANY_ACCESS_STATUSES = new Set<CompanyAccessRecord['status']>([
  'ACTIVE',
  'SUSPENDED',
  'REVOKED',
  'INACTIVE',
]);

function validateStrictPermissionArray(
  raw: unknown,
  operationId: string,
  entityName: string
): CitizenPermission[] {
  if (!Array.isArray(raw)) {
    throwUnexpectedResponse(operationId, `${entityName} field "permissions" must be an array.`);
  }
  const validated: CitizenPermission[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || !VALID_PERMISSIONS.has(item as CitizenPermission)) {
      throwUnexpectedResponse(
        operationId,
        `${entityName} contains invalid permission "${String(item)}".`
      );
    }
    const perm = item as CitizenPermission;
    if (!validated.includes(perm)) {
      validated.push(perm);
    }
  }
  return validated;
}

function validateNonEmptyUpperStringArray(
  obj: Record<string, unknown>,
  field: string,
  operationId: string,
  entityName: string
): string[] {
  const val = obj[field];
  if (!Array.isArray(val)) {
    throwUnexpectedResponse(operationId, `${entityName} is missing required array "${field}".`);
  }
  const normalized: string[] = [];
  for (const entry of val) {
    if (typeof entry !== 'string' || !entry.trim()) {
      throwUnexpectedResponse(
        operationId,
        `${entityName} field "${field}" must contain only non-empty strings.`
      );
    }
    const upper = entry.trim().toUpperCase();
    if (!normalized.includes(upper)) {
      normalized.push(upper);
    }
  }
  return normalized;
}

function validateCompanyAccessRecord(
  raw: unknown,
  operationId: string
): CompanyAccessRecord {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'SessionAccessProjection companyAccess entry must be an object.');
  }
  const companyId = requireNonEmptyString(raw, 'companyId', operationId, 'CompanyAccessRecord');
  const rawStatus = requireNonEmptyString(raw, 'status', operationId, 'CompanyAccessRecord').toUpperCase();
  if (!VALID_COMPANY_ACCESS_STATUSES.has(rawStatus as CompanyAccessRecord['status'])) {
    throwUnexpectedResponse(
      operationId,
      `CompanyAccessRecord has invalid status "${rawStatus}".`
    );
  }
  const permissions =
    raw.permissions === undefined || raw.permissions === null
      ? undefined
      : validateStrictPermissionArray(raw.permissions, operationId, 'CompanyAccessRecord');

  const companyName = optionalString(raw, 'companyName', operationId, 'CompanyAccessRecord');
  const companyRegNumber = optionalString(raw, 'companyRegNumber', operationId, 'CompanyAccessRecord');
  const representativeTitle = optionalString(raw, 'representativeTitle', operationId, 'CompanyAccessRecord');
  const role = optionalString(raw, 'role', operationId, 'CompanyAccessRecord');

  return {
    companyId,
    status: rawStatus as CompanyAccessRecord['status'],
    ...(companyName && companyName.trim() ? { companyName: companyName.trim() } : {}),
    ...(companyRegNumber && companyRegNumber.trim()
      ? { companyRegNumber: companyRegNumber.trim() }
      : {}),
    ...(representativeTitle && representativeTitle.trim()
      ? { representativeTitle: representativeTitle.trim() }
      : {}),
    ...(role && role.trim() ? { role: role.trim().toUpperCase() } : {}),
    ...(permissions !== undefined ? { permissions } : {}),
  };
}

/**
 * Deeply validates the authoritative A78 `/session/access` projection payload.
 * Rejects malformed nested fields, invalid enums, or unrecognized permission strings.
 */
export function validateSessionAccessProjection(
  raw: unknown,
  operationId: string
): SessionAccessProjection {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'A78 session access projection must be an object.');
  }
  const subjectId = requireNonEmptyString(raw, 'subjectId', operationId, 'SessionAccessProjection');
  const activeRoles = validateNonEmptyUpperStringArray(
    raw,
    'activeRoles',
    operationId,
    'SessionAccessProjection'
  );
  const allowedWorkspaces = validateNonEmptyUpperStringArray(
    raw,
    'allowedWorkspaces',
    operationId,
    'SessionAccessProjection'
  );

  let accountStatus: SessionAccessProjection['accountStatus'];
  if (raw.accountStatus !== undefined && raw.accountStatus !== null) {
    if (typeof raw.accountStatus !== 'string' || !raw.accountStatus.trim()) {
      throwUnexpectedResponse(operationId, 'SessionAccessProjection accountStatus must be a non-empty string.');
    }
    const upperStatus = raw.accountStatus.trim().toUpperCase();
    if (
      !VALID_ACCESS_ACCOUNT_STATUSES.has(
        upperStatus as NonNullable<SessionAccessProjection['accountStatus']>
      )
    ) {
      throwUnexpectedResponse(
        operationId,
        `SessionAccessProjection has invalid accountStatus "${upperStatus}".`
      );
    }
    accountStatus = upperStatus as NonNullable<SessionAccessProjection['accountStatus']>;
  }

  let isActive: boolean | undefined;
  if (raw.isActive !== undefined && raw.isActive !== null) {
    if (typeof raw.isActive !== 'boolean') {
      throwUnexpectedResponse(operationId, 'SessionAccessProjection isActive must be a boolean.');
    }
    isActive = raw.isActive;
  }

  let accountActivated: boolean | undefined;
  if (raw.accountActivated !== undefined && raw.accountActivated !== null) {
    if (typeof raw.accountActivated !== 'boolean') {
      throwUnexpectedResponse(
        operationId,
        'SessionAccessProjection accountActivated must be a boolean.'
      );
    }
    accountActivated = raw.accountActivated;
  }

  let isPreEnrollment: boolean | undefined;
  if (raw.isPreEnrollment !== undefined && raw.isPreEnrollment !== null) {
    if (typeof raw.isPreEnrollment !== 'boolean') {
      throwUnexpectedResponse(
        operationId,
        'SessionAccessProjection isPreEnrollment must be a boolean.'
      );
    }
    isPreEnrollment = raw.isPreEnrollment;
  }

  let accessScope: AccountAccessScope | undefined;
  if (raw.accessScope !== undefined && raw.accessScope !== null) {
    if (typeof raw.accessScope !== 'string' || !raw.accessScope.trim()) {
      throwUnexpectedResponse(
        operationId,
        'SessionAccessProjection accessScope must be a non-empty string.'
      );
    }
    const upperScope = raw.accessScope.trim().toUpperCase();
    if (!VALID_ACCESS_SCOPES.has(upperScope as AccountAccessScope)) {
      throwUnexpectedResponse(
        operationId,
        `SessionAccessProjection has invalid accessScope "${upperScope}".`
      );
    }
    accessScope = upperScope as AccountAccessScope;
  }

  let allowedActions: string[] | undefined;
  if (raw.allowedActions !== undefined && raw.allowedActions !== null) {
    allowedActions = validateNonEmptyUpperStringArray(
      raw,
      'allowedActions',
      operationId,
      'SessionAccessProjection'
    );
  }

  const sessionIdRaw = optionalString(raw, 'sessionId', operationId, 'SessionAccessProjection');

  let accountType: AccountType | undefined;
  if (raw.accountType !== undefined && raw.accountType !== null) {
    if (typeof raw.accountType !== 'string') {
      throwUnexpectedResponse(operationId, 'SessionAccessProjection accountType must be a string.');
    }
    const upperType = raw.accountType.trim().toUpperCase();
    if (upperType !== 'INDIVIDUAL' && upperType !== 'COMPANY') {
      throwUnexpectedResponse(
        operationId,
        `SessionAccessProjection has invalid accountType "${upperType}".`
      );
    }
    accountType = upperType;
  }

  const permissions =
    raw.permissions === undefined || raw.permissions === null
      ? undefined
      : validateStrictPermissionArray(raw.permissions, operationId, 'SessionAccessProjection');

  const companyIdRaw = optionalString(raw, 'companyId', operationId, 'SessionAccessProjection');
  const companyNameRaw = optionalString(raw, 'companyName', operationId, 'SessionAccessProjection');
  const companyRegNumberRaw = optionalString(raw, 'companyRegNumber', operationId, 'SessionAccessProjection');
  const representativeTitleRaw = optionalString(raw, 'representativeTitle', operationId, 'SessionAccessProjection');
  const clientReferenceRaw = optionalString(raw, 'clientReference', operationId, 'SessionAccessProjection');

  let companyAccess: CompanyAccessRecord[] | undefined;
  if (raw.companyAccess !== undefined && raw.companyAccess !== null) {
    if (!Array.isArray(raw.companyAccess)) {
      throwUnexpectedResponse(operationId, 'SessionAccessProjection companyAccess must be an array.');
    }
    companyAccess = raw.companyAccess.map((entry) =>
      validateCompanyAccessRecord(entry, operationId)
    );
  }

  return {
    subjectId,
    activeRoles,
    allowedWorkspaces,
    ...(accountStatus !== undefined ? { accountStatus } : {}),
    ...(isActive !== undefined ? { isActive } : {}),
    ...(accountActivated !== undefined ? { accountActivated } : {}),
    ...(isPreEnrollment !== undefined ? { isPreEnrollment } : {}),
    ...(accessScope !== undefined ? { accessScope } : {}),
    ...(allowedActions !== undefined ? { allowedActions } : {}),
    ...(sessionIdRaw && sessionIdRaw.trim() ? { sessionId: sessionIdRaw.trim() } : {}),
    ...(accountType !== undefined ? { accountType } : {}),
    ...(permissions !== undefined ? { permissions } : {}),
    ...(companyIdRaw && companyIdRaw.trim() ? { companyId: companyIdRaw.trim() } : {}),
    ...(companyNameRaw && companyNameRaw.trim() ? { companyName: companyNameRaw.trim() } : {}),
    ...(companyRegNumberRaw && companyRegNumberRaw.trim()
      ? { companyRegNumber: companyRegNumberRaw.trim() }
      : {}),
    ...(representativeTitleRaw && representativeTitleRaw.trim()
      ? { representativeTitle: representativeTitleRaw.trim() }
      : {}),
    ...(clientReferenceRaw && clientReferenceRaw.trim()
      ? { clientReference: clientReferenceRaw.trim() }
      : {}),
    ...(companyAccess !== undefined ? { companyAccess } : {}),
  };
}

export function validateVoidResponse(raw: unknown, operationId: string): void {
  if (raw === undefined || raw === null) {
    return;
  }
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Void operation received unexpected non-object response payload.');
  }
  if ('error' in raw) {
    throwUnexpectedResponse(operationId, 'Void operation payload unexpectedly contains an error object.');
  }
}

export function validateAuthUserProfile(raw: unknown, operationId: string): AuthUserProfile {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'User profile payload must be an object.');
  }
  if (typeof raw.userId !== 'string' || !raw.userId.trim()) {
    throwUnexpectedResponse(operationId, 'User profile is missing required userId.');
  }
  const rawAccountType = typeof raw.accountType === 'string' ? raw.accountType.trim().toUpperCase() : '';
  if (rawAccountType !== 'INDIVIDUAL' && rawAccountType !== 'COMPANY') {
    throw new ApiClientError({
      code: 'FORBIDDEN',
      message: 'User profile is missing an authoritative accountType (INDIVIDUAL or COMPANY).',
      operationId,
      statusCode: 403,
    });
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

  const companyIdRaw = optionalString(raw, 'companyId', operationId, 'AuthUserProfile');
  const companyId = companyIdRaw && companyIdRaw.trim() ? companyIdRaw.trim() : undefined;

  // Enforce strict authoritative Individual vs Company ownership isolation
  if (rawAccountType === 'COMPANY') {
    if (!companyId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Company user profile is missing authoritative companyId.',
        operationId,
        statusCode: 403,
      });
    }
    if (permissions.includes('MANAGE_INDIVIDUAL_APPLICATIONS')) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Company user profile contains incompatible individual permissions.',
        operationId,
        statusCode: 403,
      });
    }
  } else {
    if (companyId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Individual user profile must not carry companyId ownership scope.',
        operationId,
        statusCode: 403,
      });
    }
    if (
      permissions.includes('MANAGE_COMPANY_ROSTER') ||
      permissions.includes('SUBMIT_ROSTER_APPLICATIONS')
    ) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Individual user profile contains incompatible company permissions.',
        operationId,
        statusCode: 403,
      });
    }
  }

  const clientRef = optionalString(raw, 'clientReference', operationId, 'AuthUserProfile');
  const fullNameBn = optionalString(raw, 'fullNameBn', operationId, 'AuthUserProfile');
  const phone = optionalString(raw, 'phone', operationId, 'AuthUserProfile');
  const companyName = optionalString(raw, 'companyName', operationId, 'AuthUserProfile');
  const companyRegNumber = optionalString(raw, 'companyRegNumber', operationId, 'AuthUserProfile');
  const representativeTitle = optionalString(raw, 'representativeTitle', operationId, 'AuthUserProfile');

  return {
    userId: raw.userId.trim(),
    clientReference: clientRef ? clientRef.trim() : undefined,
    accountType: rawAccountType as AccountType,
    fullNameEn: raw.fullNameEn.trim(),
    fullNameBn: fullNameBn && fullNameBn.trim() ? fullNameBn.trim() : raw.fullNameEn.trim(),
    email: raw.email.trim(),
    phone: phone ? phone.trim() : '',
    emailVerified: Boolean(raw.emailVerified),
    phoneVerified: Boolean(raw.phoneVerified),
    accountActivated: Boolean(raw.accountActivated),
    preferredLanguage: normalizeLanguageCode(
      typeof raw.preferredLanguage === 'string' ? raw.preferredLanguage : 'en'
    ),
    permissions,
    companyId,
    companyName: rawAccountType === 'COMPANY' ? companyName : undefined,
    companyRegNumber: rawAccountType === 'COMPANY' ? companyRegNumber : undefined,
    representativeTitle: rawAccountType === 'COMPANY' ? representativeTitle : undefined,
  };
}

export function validateAuthSession(raw: unknown, operationId: string): AuthSession {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Authentication session payload must be an object.');
  }
  const accessToken = requireNonEmptyString(raw, 'accessToken', operationId, 'AuthSession');
  const expiresAt = requireIsoTimestamp(raw, 'expiresAt', operationId, 'AuthSession');
  const sessionId = requireNonEmptyString(raw, 'sessionId', operationId, 'AuthSession');

  const user = validateAuthUserProfile(raw.user, operationId);
  const transport =
    raw.authTransport === 'MANAGED_SUPABASE' ||
    raw.authTransport === 'REMOTE_GATEWAY' ||
    raw.authTransport === 'DEV_SANDBOX'
      ? raw.authTransport
      : 'REMOTE_GATEWAY';

  if (raw.accountContext !== undefined && raw.accountContext !== null) {
    if (raw.accountContext !== user.accountType) {
      throwUnexpectedResponse(
        operationId,
        'AuthSession accountContext does not match authoritative user.accountType.'
      );
    }
  }

  const authMode =
    raw.authMode === 'SIMULATION_CODE' ||
    raw.authMode === 'SIMULATION_PASSWORD' ||
    raw.authMode === 'MANAGED_PASSWORD'
      ? raw.authMode
      : undefined;
  const activeCaseId = optionalString(raw, 'activeCaseId', operationId, 'AuthSession');

  return {
    sessionId,
    accessToken,
    refreshToken: optionalString(raw, 'refreshToken', operationId, 'AuthSession'),
    expiresAt,
    restoredFromCookie: typeof raw.restoredFromCookie === 'boolean' ? raw.restoredFromCookie : undefined,
    authTransport: transport,
    ...(authMode ? { authMode } : {}),
    ...(activeCaseId && activeCaseId.trim() ? { activeCaseId: activeCaseId.trim() } : {}),
    accountContext: user.accountType,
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
    devOtpHint: optionalString(raw, 'devOtpHint', operationId, 'AuthRegisterResponse'),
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
    devOtpHint: optionalString(raw, 'devOtpHint', operationId, 'AuthResendVerificationResponse'),
  };
}

export function validateAuthRecoveryRequestResponse(
  raw: unknown,
  operationId: string
): AuthRecoveryRequestResponse {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Account recovery response must be an object.');
  }
  const accepted = requireBoolean(raw, 'accepted', operationId, 'AuthRecoveryRequestResponse');
  const recoveryToken = requireNonEmptyString(
    raw,
    'recoveryToken',
    operationId,
    'AuthRecoveryRequestResponse'
  );
  const expiresAt = requireIsoTimestamp(raw, 'expiresAt', operationId, 'AuthRecoveryRequestResponse');

  return {
    accepted,
    recoveryToken,
    expiresAt,
    cooldownSeconds:
      typeof raw.cooldownSeconds === 'number' && Number.isFinite(raw.cooldownSeconds)
        ? Math.max(0, raw.cooldownSeconds)
        : 60,
    devRecoveryOtpHint: optionalString(
      raw,
      'devRecoveryOtpHint',
      operationId,
      'AuthRecoveryRequestResponse'
    ),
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
  const hasCooldown = raw.cooldownSeconds !== undefined && raw.cooldownSeconds !== null;
  if (hasCooldown && (typeof raw.cooldownSeconds !== 'number' || !Number.isFinite(raw.cooldownSeconds) || raw.cooldownSeconds < 0)) {
    throwUnexpectedResponse(operationId, 'Claim recovery response cooldownSeconds must be a non-negative number.');
  }
  return {
    accepted: raw.accepted,
    ...(hasCooldown ? { cooldownSeconds: Math.max(0, raw.cooldownSeconds as number) } : {}),
  };
}

/**
 * V5.4 A19 exact contract validator: POST /account/activation/claim returns AccountView
 * (NOT an auth session). Must report ACTIVE status after claim activation.
 */
export function validateClaimActivationAccountView(
  raw: unknown,
  operationId: string
): HostedAccountPreferences {
  const accountView = validateHostedAccountPreferences(raw, operationId);
  if (accountView.status !== 'ACTIVE') {
    throwUnexpectedResponse(
      operationId,
      'A19 claim activation AccountView must have status ACTIVE.'
    );
  }
  return accountView;
}

/**
 * V5.4 A27 exact contract validator: POST /me/requests/{requestId}/response returns RequestView.
 */
export function validateEvidenceRequestResponseView(
  raw: unknown,
  operationId: string,
  expectedRequestId?: string
): EvidenceRequestResponseView {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'A27 RequestView response must be an object.');
  }
  const requestId = requireNonEmptyString(raw, 'requestId', operationId, 'RequestView');
  if (expectedRequestId && requestId !== expectedRequestId) {
    throwUnexpectedResponse(
      operationId,
      `A27 RequestView requestId mismatch (expected ${expectedRequestId}, got ${requestId}).`
    );
  }
  const applicationId =
    optionalString(raw, 'applicationId', operationId, 'RequestView') ??
    optionalString(raw, 'caseId', operationId, 'RequestView');
  if (!applicationId || !applicationId.trim()) {
    throwUnexpectedResponse(operationId, 'A27 RequestView is missing applicationId or caseId.');
  }
  const rawStatus = requireNonEmptyString(raw, 'status', operationId, 'RequestView').toUpperCase();
  const statusMap: Record<string, EvidenceRequestResponseView['status']> = {
    OPEN: 'OPEN',
    SUBMITTED: 'SUBMITTED',
    RESPONDED: 'SUBMITTED',
    RESOLVED: 'RESOLVED',
    CLOSED: 'RESOLVED',
  };
  const status = statusMap[rawStatus];
  if (!status) {
    throwUnexpectedResponse(operationId, `A27 RequestView has invalid status "${rawStatus}".`);
  }
  const rawVersion =
    raw.version !== undefined && raw.version !== null ? raw.version : raw.revision;
  if (typeof rawVersion !== 'number' || !Number.isSafeInteger(rawVersion) || rawVersion < 1) {
    throwUnexpectedResponse(operationId, 'A27 RequestView must include an integral version/revision >= 1.');
  }
  const respondedAt = optionalIsoTimestamp(raw, 'respondedAt', operationId, 'RequestView');
  const applicantResponseNote = optionalString(
    raw,
    'applicantResponseNote',
    operationId,
    'RequestView'
  );
  return {
    requestId,
    applicationId,
    status,
    version: rawVersion,
    ...(respondedAt ? { respondedAt } : {}),
    ...(applicantResponseNote !== undefined ? { applicantResponseNote } : {}),
  };
}

export function validateClaimActivationResponse(
  raw: unknown,
  operationId: string
): { session: AuthSession; claimedApplicationId?: string } {
  if (!isPlainObject(raw) || !('session' in raw)) {
    throwUnexpectedResponse(operationId, 'Claim activation response is missing session.');
  }
  const session = validateAuthSession(raw.session, operationId);
  if (session.user.accountType !== 'INDIVIDUAL' || !session.user.accountActivated) {
    throwUnexpectedResponse(
      operationId,
      'Claim activation response must establish an activated INDIVIDUAL citizen session.'
    );
  }
  return {
    session,
    claimedApplicationId: optionalString(
      raw,
      'claimedApplicationId',
      operationId,
      'ClaimActivationResponse'
    ),
  };
}

export function validateDashboardSummary(raw: unknown, operationId: string): DashboardSummary {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Dashboard summary payload must be an object.');
  }
  return {
    totalApplications: requireNonNegativeNumber(raw, 'totalApplications', operationId, 'DashboardSummary'),
    activeCount: requireNonNegativeNumber(raw, 'activeCount', operationId, 'DashboardSummary'),
    draftCount: requireNonNegativeNumber(raw, 'draftCount', operationId, 'DashboardSummary'),
    pendingPaymentCount: requireNonNegativeNumber(raw, 'pendingPaymentCount', operationId, 'DashboardSummary'),
    evidenceRequiredCount: requireNonNegativeNumber(raw, 'evidenceRequiredCount', operationId, 'DashboardSummary'),
    releasedReportCount: requireNonNegativeNumber(raw, 'releasedReportCount', operationId, 'DashboardSummary'),
    rosterCitizenCount: optionalNonNegativeNumber(raw, 'rosterCitizenCount', operationId, 'DashboardSummary'),
    claimedCitizenCount: optionalNonNegativeNumber(raw, 'claimedCitizenCount', operationId, 'DashboardSummary'),
  };
}

export interface HostedHelpNoticeItem {
  readonly contentId: string;
  readonly title: string;
  readonly locale: string;
  readonly status: string;
  readonly body?: string;
  readonly summary?: string;
  readonly category?: string;
  readonly publishedAt?: string;
  readonly version?: number | string;
  readonly revision?: number;
}

export function validateHostedHelpResponse(
  raw: unknown,
  operationId: string
): { items: HostedHelpNoticeItem[]; total: number } {
  if (!isPlainObject(raw) || !Array.isArray(raw.items)) {
    throwUnexpectedResponse(operationId, 'Public help response is missing items array.');
  }
  const total = requireNonNegativeNumber(raw, 'total', operationId, 'HostedHelpResponse');
  const items: HostedHelpNoticeItem[] = [];
  for (const item of raw.items) {
    if (!isPlainObject(item)) {
      throwUnexpectedResponse(operationId, 'Public help notice item must be an object.');
    }
    const contentId = requireNonEmptyString(item, 'contentId', operationId, 'HostedHelpNoticeItem');
    const title = requireNonEmptyString(item, 'title', operationId, 'HostedHelpNoticeItem');
    const locale = requireNonEmptyString(item, 'locale', operationId, 'HostedHelpNoticeItem');
    const status = requireNonEmptyString(item, 'status', operationId, 'HostedHelpNoticeItem');
    const body = optionalString(item, 'body', operationId, 'HostedHelpNoticeItem');
    const summary = optionalString(item, 'summary', operationId, 'HostedHelpNoticeItem');
    const category = optionalString(item, 'category', operationId, 'HostedHelpNoticeItem');
    const publishedAt = optionalIsoTimestamp(item, 'publishedAt', operationId, 'HostedHelpNoticeItem');
    const rawVersion = item.version;
    const version =
      typeof rawVersion === 'number' && Number.isFinite(rawVersion) && rawVersion >= 1
        ? rawVersion
        : typeof rawVersion === 'string' && rawVersion.trim()
          ? rawVersion.trim()
          : undefined;
    const revision = optionalNonNegativeNumber(item, 'revision', operationId, 'HostedHelpNoticeItem');
    items.push({
      contentId,
      title,
      locale,
      status,
      body,
      summary,
      category,
      publishedAt,
      ...(version !== undefined ? { version } : {}),
      ...(revision !== undefined ? { revision } : {}),
    });
  }
  return { items, total };
}

export function extractPublishedNoticeDescriptors(
  items: readonly HostedHelpNoticeItem[]
): PublishedNoticeDescriptor[] {
  return items
    .filter(
      (item) =>
        item.status.toUpperCase() === 'PUBLISHED' &&
        (item.category?.toUpperCase() === 'NOTICE' || item.category?.toUpperCase() === 'LEGAL')
    )
    .map((item) => {
      const version = item.version ?? item.revision ?? 1;
      const versionToken =
        typeof version === 'string'
          ? version
          : `v${version}`;
      return {
        contentId: item.contentId,
        title: item.title,
        category: item.category ?? 'NOTICE',
        status: item.status,
        locale: item.locale,
        version,
        ...(item.revision !== undefined ? { revision: item.revision } : {}),
        versionToken,
        ...(item.publishedAt ? { publishedAt: item.publishedAt } : {}),
      };
    });
}

function validateReferenceOption(
  raw: unknown,
  operationId: string,
  entityName: string
): ReferenceOption {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, `${entityName} item must be an object.`);
  }
  return {
    code: requireNonEmptyString(raw, 'code', operationId, entityName),
    labelEn: requireNonEmptyString(raw, 'labelEn', operationId, entityName),
    labelBn: requireNonEmptyString(raw, 'labelBn', operationId, entityName),
    labelSr: optionalString(raw, 'labelSr', operationId, entityName),
  };
}

export function validateReferenceDataset(raw: unknown, operationId: string): ReferenceDataset {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Reference dataset payload must be an object.');
  }
  const requiredArrays = [
    'divisions',
    'districts',
    'upazilas',
    'trades',
    'serbiaCities',
    'documentSlots',
  ] as const;
  for (const key of requiredArrays) {
    if (!Array.isArray(raw[key])) {
      throwUnexpectedResponse(operationId, `Reference dataset is missing array "${key}".`);
    }
  }

  const divisionCodes = new Set<string>();
  const divisions: ReferenceGeoDivision[] = (raw.divisions as unknown[]).map((div) => {
    if (!isPlainObject(div)) {
      throwUnexpectedResponse(operationId, 'Reference division entry must be an object.');
    }
    const entry: ReferenceGeoDivision = {
      code: requireNonEmptyString(div, 'code', operationId, 'ReferenceGeoDivision'),
      nameEn: requireNonEmptyString(div, 'nameEn', operationId, 'ReferenceGeoDivision'),
      nameBn: requireNonEmptyString(div, 'nameBn', operationId, 'ReferenceGeoDivision'),
      nameSr: optionalString(div, 'nameSr', operationId, 'ReferenceGeoDivision'),
    };
    divisionCodes.add(entry.code);
    return entry;
  });

  const districtCodes = new Set<string>();
  const districts: ReferenceGeoDistrict[] = (raw.districts as unknown[]).map((dist) => {
    if (!isPlainObject(dist)) {
      throwUnexpectedResponse(operationId, 'Reference district entry must be an object.');
    }
    const divisionCode = requireNonEmptyString(dist, 'divisionCode', operationId, 'ReferenceGeoDistrict');
    if (!divisionCodes.has(divisionCode)) {
      throwUnexpectedResponse(
        operationId,
        `Reference district "${String(dist.code)}" references unknown divisionCode "${divisionCode}".`
      );
    }
    const entry: ReferenceGeoDistrict = {
      code: requireNonEmptyString(dist, 'code', operationId, 'ReferenceGeoDistrict'),
      divisionCode,
      nameEn: requireNonEmptyString(dist, 'nameEn', operationId, 'ReferenceGeoDistrict'),
      nameBn: requireNonEmptyString(dist, 'nameBn', operationId, 'ReferenceGeoDistrict'),
      nameSr: optionalString(dist, 'nameSr', operationId, 'ReferenceGeoDistrict'),
    };
    districtCodes.add(entry.code);
    return entry;
  });

  const upazilas: ReferenceGeoUpazila[] = (raw.upazilas as unknown[]).map((upz) => {
    if (!isPlainObject(upz)) {
      throwUnexpectedResponse(operationId, 'Reference upazila entry must be an object.');
    }
    const districtCode = requireNonEmptyString(upz, 'districtCode', operationId, 'ReferenceGeoUpazila');
    if (!districtCodes.has(districtCode)) {
      throwUnexpectedResponse(
        operationId,
        `Reference upazila "${String(upz.code)}" references unknown districtCode "${districtCode}".`
      );
    }
    return {
      code: requireNonEmptyString(upz, 'code', operationId, 'ReferenceGeoUpazila'),
      districtCode,
      nameEn: requireNonEmptyString(upz, 'nameEn', operationId, 'ReferenceGeoUpazila'),
      nameBn: requireNonEmptyString(upz, 'nameBn', operationId, 'ReferenceGeoUpazila'),
      nameSr: optionalString(upz, 'nameSr', operationId, 'ReferenceGeoUpazila'),
    };
  });

  let nationalities: ReferenceOption[] | undefined;
  if (raw.nationalities !== undefined && raw.nationalities !== null) {
    if (!Array.isArray(raw.nationalities)) {
      throwUnexpectedResponse(operationId, 'Reference dataset field "nationalities" must be an array.');
    }
    nationalities = raw.nationalities.map((item) =>
      validateReferenceOption(item, operationId, 'ReferenceNationality')
    );
  }

  const trades = (raw.trades as unknown[]).map((item) =>
    validateReferenceOption(item, operationId, 'ReferenceTrade')
  );
  const serbiaCities = (raw.serbiaCities as unknown[]).map((item) =>
    validateReferenceOption(item, operationId, 'ReferenceSerbiaCity')
  );

  const documentSlots: DocumentSlotDefinition[] = (raw.documentSlots as unknown[]).map((slot) => {
    if (!isPlainObject(slot)) {
      throwUnexpectedResponse(operationId, 'Reference document slot must be an object.');
    }
    const slotCode = requireEnum(slot, 'slotCode', VALID_DOCUMENT_SLOTS, operationId, 'DocumentSlotDefinition');
    const required = requireBoolean(slot, 'required', operationId, 'DocumentSlotDefinition');
    const acceptedMimeTypes = requireStringArray(
      slot,
      'acceptedMimeTypes',
      operationId,
      'DocumentSlotDefinition'
    );
    if (acceptedMimeTypes.length === 0 || acceptedMimeTypes.some((mime) => !mime.trim())) {
      throwUnexpectedResponse(
        operationId,
        `DocumentSlotDefinition "${slotCode}" requires non-empty acceptedMimeTypes.`
      );
    }
    const maxSizeMb = requireFiniteNumber(slot, 'maxSizeMb', operationId, 'DocumentSlotDefinition');
    if (maxSizeMb <= 0) {
      throwUnexpectedResponse(operationId, `DocumentSlotDefinition "${slotCode}" maxSizeMb must be positive.`);
    }
    return {
      slotCode,
      required,
      acceptedMimeTypes,
      maxSizeMb,
    };
  });

  return {
    divisions,
    districts,
    upazilas,
    ...(nationalities !== undefined ? { nationalities } : {}),
    trades,
    serbiaCities,
    documentSlots,
  };
}

export function validateWellbeingArticles(
  raw: unknown,
  operationId: string
): readonly PublishedWellbeingArticle[] {
  // Support both PublishedWellbeingArticle[] and hosted /help { items, total } contract envelopes
  if (isPlainObject(raw) && Array.isArray(raw.items)) {
    const help = validateHostedHelpResponse(raw, operationId);
    return help.items.map((item) => {
      const content = item.body ?? item.summary ?? '';
      return {
        articleId: item.contentId,
        category: 'PRE_DEPARTURE' as const,
        updatedAt: item.publishedAt ?? throwUnexpectedResponse(operationId, 'Published help content is missing its publication timestamp.'),
        titleEn: item.title,
        titleBn: item.title,
        summaryEn: content,
        summaryBn: content,
        pointsEn: [],
        pointsBn: [],
      };
    });
  }
  if (!Array.isArray(raw)) {
    throwUnexpectedResponse(operationId, 'Wellbeing guidance response must be an array or notice collection.');
  }
  return raw.map((item) => {
    if (!isPlainObject(item)) {
      throwUnexpectedResponse(operationId, 'Wellbeing article item must be an object.');
    }
    const pointsSr =
      item.pointsSr === undefined || item.pointsSr === null
        ? undefined
        : requireStringArray(item, 'pointsSr', operationId, 'PublishedWellbeingArticle');
    return {
      articleId: requireNonEmptyString(item, 'articleId', operationId, 'PublishedWellbeingArticle'),
      category: requireEnum(
        item,
        'category',
        VALID_WELLBEING_CATEGORIES,
        operationId,
        'PublishedWellbeingArticle'
      ),
      updatedAt: requireIsoTimestamp(item, 'updatedAt', operationId, 'PublishedWellbeingArticle'),
      titleEn: requireNonEmptyString(item, 'titleEn', operationId, 'PublishedWellbeingArticle'),
      titleBn: requireNonEmptyString(item, 'titleBn', operationId, 'PublishedWellbeingArticle'),
      titleSr: optionalString(item, 'titleSr', operationId, 'PublishedWellbeingArticle'),
      summaryEn: requireNonEmptyString(item, 'summaryEn', operationId, 'PublishedWellbeingArticle'),
      summaryBn: requireNonEmptyString(item, 'summaryBn', operationId, 'PublishedWellbeingArticle'),
      summarySr: optionalString(item, 'summarySr', operationId, 'PublishedWellbeingArticle'),
      pointsEn: requireStringArray(item, 'pointsEn', operationId, 'PublishedWellbeingArticle'),
      pointsBn: requireStringArray(item, 'pointsBn', operationId, 'PublishedWellbeingArticle'),
      ...(pointsSr !== undefined ? { pointsSr } : {}),
    };
  });
}

function normalizeClaimStatus(raw: Record<string, unknown>, operationId: string): ClaimStatus {
  const candidate =
    typeof raw.claimStatus === 'string'
      ? raw.claimStatus.trim().toUpperCase()
      : typeof raw.activationStatus === 'string'
        ? raw.activationStatus.trim().toUpperCase()
        : typeof raw.status === 'string'
          ? raw.status.trim().toUpperCase()
          : '';
  if (candidate === 'UNCLAIMED' || candidate === 'PENDING_VERIFICATION' || candidate === 'CLAIMED') {
    return candidate;
  }
  if (candidate === 'PRE_ENROLLMENT' || candidate === 'PENDING_ACTIVATION') {
    return 'PENDING_VERIFICATION';
  }
  if (candidate === 'ACTIVE' || candidate === 'ACTIVATED') {
    return 'CLAIMED';
  }
  throwUnexpectedResponse(
    operationId,
    `CompanyRosterCitizen has invalid claimStatus "${candidate || 'missing'}".`
  );
}

export function validateCompanyRosterCitizen(
  raw: unknown,
  operationId: string
): CompanyRosterCitizen {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Company roster citizen payload must be an object.');
  }
  const citizenId =
    optionalString(raw, 'citizenId', operationId, 'CompanyRosterCitizen')?.trim() ||
    optionalString(raw, 'accountId', operationId, 'CompanyRosterCitizen')?.trim();
  if (!citizenId) {
    throwUnexpectedResponse(operationId, 'CompanyRosterCitizen is missing citizenId.');
  }
  const companyId = requireNonEmptyString(raw, 'companyId', operationId, 'CompanyRosterCitizen');
  const clientRef = optionalString(raw, 'clientRef', operationId, 'CompanyRosterCitizen')?.trim();
  const rawFullNameEn =
    optionalString(raw, 'fullNameEn', operationId, 'CompanyRosterCitizen')?.trim() ||
    optionalString(raw, 'displayName', operationId, 'CompanyRosterCitizen')?.trim() ||
    clientRef;
  if (!rawFullNameEn) {
    throwUnexpectedResponse(
      operationId,
      'CompanyRosterCitizen must include fullNameEn, displayName, or clientRef.'
    );
  }
  const fullNameBn = optionalString(raw, 'fullNameBn', operationId, 'CompanyRosterCitizen') ?? '';
  const rawPassport = optionalString(raw, 'passportNumber', operationId, 'CompanyRosterCitizen')?.trim();
  const rawPassportMasked = optionalString(raw, 'passportMasked', operationId, 'CompanyRosterCitizen')?.trim();
  const passportNumber = rawPassport || rawPassportMasked || '';
  const rawNid = optionalString(raw, 'nidNumber', operationId, 'CompanyRosterCitizen')?.trim();
  const rawNidMasked = optionalString(raw, 'nidMasked', operationId, 'CompanyRosterCitizen')?.trim();
  const nidNumber = rawNid ?? rawNidMasked ?? '';
  const phone = optionalString(raw, 'phone', operationId, 'CompanyRosterCitizen') ?? '';
  const email = optionalString(raw, 'email', operationId, 'CompanyRosterCitizen') ?? '';
  const tradeCategory = optionalString(raw, 'tradeCategory', operationId, 'CompanyRosterCitizen') ?? '';

  const revision = optionalNonNegativeNumber(raw, 'revision', operationId, 'CompanyRosterCitizen');
  if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 1)) {
    throwUnexpectedResponse(operationId, 'CompanyRosterCitizen revision must be an integer >= 1.');
  }
  const authorityNoticeVersion = optionalString(
    raw,
    'authorityNoticeVersion',
    operationId,
    'CompanyRosterCitizen'
  );
  const authorityConfirmed =
    raw.authorityConfirmed !== undefined && raw.authorityConfirmed !== null
      ? requireBoolean(raw, 'authorityConfirmed', operationId, 'CompanyRosterCitizen')
      : undefined;

  const activeApplicationCount =
    optionalNonNegativeNumber(raw, 'activeApplicationCount', operationId, 'CompanyRosterCitizen') ??
    optionalNonNegativeNumber(raw, 'caseCount', operationId, 'CompanyRosterCitizen') ??
    0;

  const rawAddedAt =
    optionalIsoTimestamp(raw, 'addedAt', operationId, 'CompanyRosterCitizen') ??
    optionalIsoTimestamp(raw, 'createdAt', operationId, 'CompanyRosterCitizen');
  if (!rawAddedAt) {
    throwUnexpectedResponse(operationId, 'CompanyRosterCitizen is missing valid addedAt or createdAt timestamp.');
  }

  const rawStatus = optionalString(raw, 'status', operationId, 'CompanyRosterCitizen');

  return {
    citizenId,
    companyId,
    fullNameEn: rawFullNameEn,
    fullNameBn,
    passportNumber,
    ...(rawPassportMasked ? { passportMasked: rawPassportMasked } : {}),
    nidNumber,
    ...(rawNidMasked ? { nidMasked: rawNidMasked } : {}),
    phone,
    email,
    tradeCategory,
    claimStatus: normalizeClaimStatus(raw, operationId),
    claimCode: optionalString(raw, 'claimCode', operationId, 'CompanyRosterCitizen'),
    activeApplicationCount,
    addedAt: rawAddedAt,
    ...(revision !== undefined ? { revision } : {}),
    ...(authorityConfirmed !== undefined ? { authorityConfirmed } : {}),
    ...(authorityNoticeVersion !== undefined ? { authorityNoticeVersion } : {}),
    ...(clientRef ? { clientRef } : {}),
    ...(rawStatus ? { status: rawStatus } : {}),
  };
}

export function validateCompanyCitizenPage(
  raw: unknown,
  operationId: string
): CompanyCitizenPage {
  if (Array.isArray(raw)) {
    return {
      items: raw.map((item) => validateCompanyRosterCitizen(item, operationId)),
    };
  }
  if (!isPlainObject(raw) || !Array.isArray(raw.items)) {
    throwUnexpectedResponse(
      operationId,
      'Company roster list payload must be an array or paginated { items } object.'
    );
  }
  const total = optionalNonNegativeNumber(raw, 'total', operationId, 'CompanyCitizenPage');
  const nextCursor = optionalString(raw, 'nextCursor', operationId, 'CompanyCitizenPage');
  if (
    (total !== undefined && (!Number.isSafeInteger(total) || raw.items.length > total)) ||
    (nextCursor !== undefined && (!nextCursor.trim() || nextCursor.length > 4096 || raw.items.length === 0))
  ) {
    throwUnexpectedResponse(operationId, 'Invalid OW13-A05 CompanyCitizenPage total or cursor.');
  }
  return {
    items: raw.items.map((item) => validateCompanyRosterCitizen(item, operationId)),
    ...(total !== undefined ? { total } : {}),
    ...(nextCursor !== undefined ? { nextCursor } : {}),
  };
}

export function validateCompanyRosterList(
  raw: unknown,
  operationId: string
): CompanyRosterCitizen[] {
  return [...validateCompanyCitizenPage(raw, operationId).items];
}

function validateCompanyCaseRow(raw: unknown, operationId: string): CompanyCaseRow {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'CompanyCaseRow must be an object.');
  }
  const applicationId =
    optionalString(raw, 'applicationId', operationId, 'CompanyCaseRow')?.trim() ||
    optionalString(raw, 'caseId', operationId, 'CompanyCaseRow')?.trim();
  if (!applicationId) {
    throwUnexpectedResponse(operationId, 'CompanyCaseRow is missing applicationId or caseId.');
  }
  const applicationCode =
    optionalString(raw, 'applicationCode', operationId, 'CompanyCaseRow')?.trim() ||
    optionalString(raw, 'caseCode', operationId, 'CompanyCaseRow')?.trim() ||
    optionalString(raw, 'referenceCode', operationId, 'CompanyCaseRow')?.trim() ||
    applicationId;
  const status = requireEnum(raw, 'status', VALID_APPLICATION_STATUSES, operationId, 'CompanyCaseRow');
  const paymentStatus =
    raw.paymentStatus !== undefined && raw.paymentStatus !== null
      ? requireEnum(raw, 'paymentStatus', VALID_PAYMENT_STATUSES, operationId, 'CompanyCaseRow')
      : undefined;
  const rawRevision = raw.revision !== undefined && raw.revision !== null ? raw.revision : raw.version;
  if (typeof rawRevision !== 'number' || !Number.isSafeInteger(rawRevision) || rawRevision < 1) {
    throwUnexpectedResponse(operationId, 'CompanyCaseRow revision/version must be an integer >= 1.');
  }
  const updatedAt = optionalIsoTimestamp(raw, 'updatedAt', operationId, 'CompanyCaseRow');
  const createdAt = optionalIsoTimestamp(raw, 'createdAt', operationId, 'CompanyCaseRow');
  const isLocked =
    raw.isLocked !== undefined && raw.isLocked !== null
      ? requireBoolean(raw, 'isLocked', operationId, 'CompanyCaseRow')
      : undefined;

  return {
    applicationId,
    applicationCode,
    status,
    ...(paymentStatus ? { paymentStatus } : {}),
    revision: rawRevision,
    ...(updatedAt ? { updatedAt } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(isLocked !== undefined ? { isLocked } : {}),
  };
}

export function validateCompanyCasePage(raw: unknown, operationId: string): CompanyCasePage {
  if (Array.isArray(raw)) {
    return {
      items: raw.map((item) => validateCompanyCaseRow(item, operationId)),
    };
  }
  if (!isPlainObject(raw) || !Array.isArray(raw.items)) {
    throwUnexpectedResponse(operationId, 'OW13-A06 cases payload must be a Page<CaseRow> object.');
  }
  const total = optionalNonNegativeNumber(raw, 'total', operationId, 'CompanyCasePage');
  const nextCursor = optionalString(raw, 'nextCursor', operationId, 'CompanyCasePage');
  if (
    (total !== undefined && (!Number.isSafeInteger(total) || raw.items.length > total)) ||
    (nextCursor !== undefined && (!nextCursor.trim() || nextCursor.length > 4096 || raw.items.length === 0))
  ) {
    throwUnexpectedResponse(operationId, 'Invalid OW13-A06 CompanyCasePage total or cursor.');
  }
  return {
    items: raw.items.map((item) => validateCompanyCaseRow(item, operationId)),
    ...(total !== undefined ? { total } : {}),
    ...(nextCursor !== undefined ? { nextCursor } : {}),
  };
}

/**
 * V5.4 OW13-A04 exact contract validator: POST /company/citizens returns { citizen: CitizenView, case: CaseView }.
 */
export function validateCompanyCitizenCreateResponse(
  raw: unknown,
  operationId: string
): CompanyCitizenCreateResponse {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'OW13-A04 response must be an object.');
  }
  if ('citizen' in raw && isPlainObject(raw.citizen)) {
    const citizen = validateCompanyRosterCitizen(raw.citizen, operationId);
    let createdCase: CitizenApplication | undefined;
    if ('case' in raw && raw.case !== undefined && raw.case !== null) {
      const normalizedCase = normalizeCaseViewToApplicationInput(raw.case);
      createdCase = validateCitizenApplication(normalizedCase, operationId);
    }
    return {
      citizen,
      ...(createdCase ? { case: createdCase } : {}),
    };
  }
  // Backward-compatible flat citizen shape (sandbox or legacy fixture)
  return {
    citizen: validateCompanyRosterCitizen(raw, operationId),
  };
}

/**
 * V5.4 OW13-A06 exact contract validator: GET /company/citizens/{citizenId} returns
 * { citizen: CitizenView, cases: Page<CaseRow> }.
 */
export function validateCompanyCitizenDetailResponse(
  raw: unknown,
  operationId: string
): CompanyCitizenDetailResponse {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'OW13-A06 detail response must be an object.');
  }
  if ('citizen' in raw && isPlainObject(raw.citizen)) {
    const citizen = validateCompanyRosterCitizen(raw.citizen, operationId);
    const cases = 'cases' in raw && raw.cases !== undefined
      ? validateCompanyCasePage(raw.cases, operationId)
      : { items: [] };
    return { citizen, cases };
  }
  // Flat fallback when sandbox returns CompanyRosterCitizen directly
  return {
    citizen: validateCompanyRosterCitizen(raw, operationId),
    cases: { items: [] },
  };
}

export function validatePaymentOrder(raw: unknown, operationId: string): PaymentOrder {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Payment order payload must be an object.');
  }
  if (raw.currency !== 'BDT') {
    throwUnexpectedResponse(operationId, 'PaymentOrder currency must be BDT.');
  }
  const amountBdt = requireNonNegativeNumber(raw, 'amountBdt', operationId, 'PaymentOrder');
  const serviceFeeBdt = requireNonNegativeNumber(raw, 'serviceFeeBdt', operationId, 'PaymentOrder');
  const verificationFeeBdt = requireNonNegativeNumber(
    raw,
    'verificationFeeBdt',
    operationId,
    'PaymentOrder'
  );
  const taxBdt = optionalNonNegativeNumber(raw, 'taxBdt', operationId, 'PaymentOrder');

  return {
    paymentId: requireNonEmptyString(raw, 'paymentId', operationId, 'PaymentOrder'),
    orderReference: requireNonEmptyString(raw, 'orderReference', operationId, 'PaymentOrder'),
    applicationId: requireNonEmptyString(raw, 'applicationId', operationId, 'PaymentOrder'),
    amountBdt,
    serviceFeeBdt,
    verificationFeeBdt,
    ...(taxBdt !== undefined ? { taxBdt } : {}),
    currency: 'BDT',
    status: requireEnum(raw, 'status', VALID_PAYMENT_STATUSES, operationId, 'PaymentOrder'),
    createdAt: requireIsoTimestamp(raw, 'createdAt', operationId, 'PaymentOrder'),
    expiresAt: requireIsoTimestamp(raw, 'expiresAt', operationId, 'PaymentOrder'),
    paidAt: optionalIsoTimestamp(raw, 'paidAt', operationId, 'PaymentOrder'),
    receiptNumber: optionalString(raw, 'receiptNumber', operationId, 'PaymentOrder'),
    simulationNote: optionalString(raw, 'simulationNote', operationId, 'PaymentOrder'),
    paymentChannel: optionalString(raw, 'paymentChannel', operationId, 'PaymentOrder'),
    paymentMethod: optionalString(raw, 'paymentMethod', operationId, 'PaymentOrder'),
    attemptId: optionalString(raw, 'attemptId', operationId, 'PaymentOrder'),
  };
}

/** A12: Deeply validates authoritative payment order settlement status returned by GET /orders/:orderId/status. */
export function validatePaymentOrderStatus(
  raw: unknown,
  operationId: string
): PaymentOrderStatusSnapshot {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'A12 payment order status payload must be an object.');
  }
  const orderId =
    optionalString(raw, 'orderId', operationId, 'PaymentOrderStatusSnapshot')?.trim() ||
    optionalString(raw, 'paymentId', operationId, 'PaymentOrderStatusSnapshot')?.trim();
  if (!orderId) {
    throwUnexpectedResponse(operationId, 'PaymentOrderStatusSnapshot is missing required orderId/paymentId.');
  }
  // A12 returns the canonical SQL OrderView, not the UI's PaymentOrder shape.
  // OPEN is still an active/retryable order even if its most recent attempt failed.
  // Do not turn an attempt outcome into an order outcome or manufacture a receipt number.
  let status: PaymentStatus;
  let attemptId = optionalString(raw, 'attemptId', operationId, 'PaymentOrderStatusSnapshot');
  if (Object.hasOwn(raw, 'orderStatus')) {
    const canonicalId = requireNonEmptyString(raw, 'orderId', operationId, 'OrderView');
    if (canonicalId !== orderId) {
      throwUnexpectedResponse(operationId, 'A12 order identity is inconsistent.');
    }
    const orderStatus = requireEnum(
      raw, 'orderStatus', new Set(['OPEN', 'PENDING', 'PAID', 'EXPIRED', 'CANCELLED'] as const),
      operationId, 'OrderView'
    );
    status = orderStatus === 'OPEN' || orderStatus === 'PENDING' ? 'ORDER_CREATED' : orderStatus;
    if (Object.hasOwn(raw, 'status') && raw.status !== status) {
      throwUnexpectedResponse(operationId, 'A12 order status conflicts with the projected status.');
    }
    if (raw.attempt !== undefined && raw.attempt !== null) {
      if (!isPlainObject(raw.attempt)) {
        throwUnexpectedResponse(operationId, 'A12 attempt must be an object.');
      }
      const canonicalAttemptId = requireNonEmptyString(raw.attempt, 'attemptId', operationId, 'AttemptView');
      requireEnum(
        raw.attempt, 'status', new Set(['PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'EXPIRED'] as const),
        operationId, 'AttemptView'
      );
      if (attemptId !== undefined && attemptId !== canonicalAttemptId) {
        throwUnexpectedResponse(operationId, 'A12 attempt identity is inconsistent.');
      }
      attemptId = canonicalAttemptId;
    }
  } else {
    status = requireEnum(raw, 'status', VALID_PAYMENT_STATUSES, operationId, 'PaymentOrderStatusSnapshot');
  }
  return {
    orderId,
    status,
    attemptId,
    receiptNumber: optionalString(raw, 'receiptNumber', operationId, 'PaymentOrderStatusSnapshot'),
    updatedAt: optionalIsoTimestamp(raw, 'updatedAt', operationId, 'PaymentOrderStatusSnapshot'),
  };
}

/** A80: Deeply validates released verification report projection returned by GET /cases/:applicationId/released-report. */
export function validateReleasedReportProjection(
  raw: unknown,
  operationId: string,
  expectedApplicationId?: string
): ReleasedReportProjection | null {
  // A80 returns the released SQL projection with a bilingual public explanation.
  if (isPlainObject(raw) && raw.projection === 'CITIZEN' && raw.status === 'VALID') {
    if (!isPlainObject(raw.publicExplanation) ||
      typeof raw.publicExplanation.en !== 'string' || !raw.publicExplanation.en.trim() ||
      typeof raw.publicExplanation.bn !== 'string' || !raw.publicExplanation.bn.trim()) {
      throwUnexpectedResponse(operationId, 'A80 is missing the approved bilingual public explanation.');
    }
    raw = { ...raw, status: 'RELEASED', reportReference: raw.reportRef,
      releasedAt: raw.issuedAt, outcome: raw.decisionOutcome,
      explanationEn: raw.publicExplanation.en, explanationBn: raw.publicExplanation.bn };
  }
  if (raw === null || raw === undefined) {
    return null;
  }
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'A80 released report payload must be an object or null.');
  }
  const reportId = requireNonEmptyString(raw, 'reportId', operationId, 'ReleasedReportProjection');
  const applicationId =
    optionalString(raw, 'applicationId', operationId, 'ReleasedReportProjection')?.trim() ||
    optionalString(raw, 'caseId', operationId, 'ReleasedReportProjection')?.trim() ||
    expectedApplicationId;
  if (!applicationId) {
    throwUnexpectedResponse(operationId, 'ReleasedReportProjection is missing applicationId/caseId.');
  }
  if (expectedApplicationId && applicationId !== expectedApplicationId) {
    throwUnexpectedResponse(
      operationId,
      `ReleasedReportProjection applicationId "${applicationId}" does not match "${expectedApplicationId}".`
    );
  }
  const version = requireFiniteNumber(raw, 'version', operationId, 'ReleasedReportProjection');
  if (version < 1) {
    throwUnexpectedResponse(operationId, 'ReleasedReportProjection version must be >= 1.');
  }
  const withdrawn =
    typeof raw.withdrawn === 'boolean'
      ? raw.withdrawn
      : raw.status === 'WITHDRAWN' || raw.status === 'REVOKED';
  const rawStatus = optionalString(raw, 'status', operationId, 'ReleasedReportProjection');
  const status: ReportStatus = rawStatus
    ? requireEnum(raw, 'status', VALID_REPORT_STATUSES, operationId, 'ReleasedReportProjection')
    : withdrawn
      ? 'WITHDRAWN'
      : 'RELEASED';
  const reportReference =
    optionalString(raw, 'reportReference', operationId, 'ReleasedReportProjection')?.trim() ||
    optionalString(raw, 'applicationCode', operationId, 'ReleasedReportProjection')?.trim() ||
    reportId;
  const releasedAt =
    optionalIsoTimestamp(raw, 'releasedAt', operationId, 'ReleasedReportProjection') ||
    requireIsoTimestamp(raw, 'issuedAt', operationId, 'ReleasedReportProjection');

  return {
    reportId,
    applicationId,
    reportReference,
    version,
    status,
    releasedAt,
    outcome: optionalString(raw, 'outcome', operationId, 'ReleasedReportProjection'),
    withdrawn,
    withdrawalReason: optionalString(raw, 'withdrawalReason', operationId, 'ReleasedReportProjection'),
    contentHash: optionalString(raw, 'contentHash', operationId, 'ReleasedReportProjection'),
    fileId: optionalString(raw, 'fileId', operationId, 'ReleasedReportProjection'),
    explanationEn: optionalString(raw, 'explanationEn', operationId, 'ReleasedReportProjection'),
    explanationBn: optionalString(raw, 'explanationBn', operationId, 'ReleasedReportProjection'),
    explanationSr: optionalString(raw, 'explanationSr', operationId, 'ReleasedReportProjection'),
  };
}

export function validateVerificationReport(
  raw: unknown,
  operationId: string
): VerificationReport {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Verification report payload must be an object.');
  }
  const version = requireFiniteNumber(raw, 'version', operationId, 'VerificationReport');
  if (version < 1) {
    throwUnexpectedResponse(operationId, 'VerificationReport version must be >= 1.');
  }
  if (!Array.isArray(raw.findings)) {
    throwUnexpectedResponse(operationId, 'VerificationReport is missing findings array.');
  }

  const findings: VerificationReport['findings'][number][] = raw.findings.map((finding) => {
    if (!isPlainObject(finding)) {
      throwUnexpectedResponse(operationId, 'VerificationReport finding must be an object.');
    }
    return {
      checkNameEn: requireNonEmptyString(finding, 'checkNameEn', operationId, 'VerificationFinding'),
      checkNameBn: requireNonEmptyString(finding, 'checkNameBn', operationId, 'VerificationFinding'),
      checkNameSr: optionalString(finding, 'checkNameSr', operationId, 'VerificationFinding'),
      outcome: requireEnum(finding, 'outcome', VALID_REPORT_OUTCOMES, operationId, 'VerificationFinding'),
      detailEn: requireNonEmptyString(finding, 'detailEn', operationId, 'VerificationFinding'),
      detailBn: requireNonEmptyString(finding, 'detailBn', operationId, 'VerificationFinding'),
      detailSr: optionalString(finding, 'detailSr', operationId, 'VerificationFinding'),
    };
  });

  return {
    reportId: requireNonEmptyString(raw, 'reportId', operationId, 'VerificationReport'),
    applicationId: requireNonEmptyString(raw, 'applicationId', operationId, 'VerificationReport'),
    applicationCode: requireNonEmptyString(raw, 'applicationCode', operationId, 'VerificationReport'),
    applicantNameEn: requireNonEmptyString(raw, 'applicantNameEn', operationId, 'VerificationReport'),
    applicantNameBn: requireString(raw, 'applicantNameBn', operationId, 'VerificationReport'),
    version,
    status: requireEnum(raw, 'status', VALID_REPORT_STATUSES, operationId, 'VerificationReport'),
    issuedAt: requireIsoTimestamp(raw, 'issuedAt', operationId, 'VerificationReport'),
    officeOrigin: requireEnum(raw, 'officeOrigin', VALID_OFFICE_ORIGINS, operationId, 'VerificationReport'),
    verificationSummaryEn: requireNonEmptyString(
      raw,
      'verificationSummaryEn',
      operationId,
      'VerificationReport'
    ),
    verificationSummaryBn: requireNonEmptyString(
      raw,
      'verificationSummaryBn',
      operationId,
      'VerificationReport'
    ),
    verificationSummarySr: optionalString(
      raw,
      'verificationSummarySr',
      operationId,
      'VerificationReport'
    ),
    findings,
    withdrawalNoticeEn: optionalString(raw, 'withdrawalNoticeEn', operationId, 'VerificationReport'),
    withdrawalNoticeBn: optionalString(raw, 'withdrawalNoticeBn', operationId, 'VerificationReport'),
    withdrawalNoticeSr: optionalString(raw, 'withdrawalNoticeSr', operationId, 'VerificationReport'),
    downloadToken: requireNonEmptyString(raw, 'downloadToken', operationId, 'VerificationReport'),
    fileId: optionalString(raw, 'fileId', operationId, 'VerificationReport'),
  };
}

export function validateVerificationReportList(
  raw: unknown,
  operationId: string
): VerificationReport[] {
  const list = isPlainObject(raw) && Array.isArray(raw.items) ? raw.items : raw;
  if (!Array.isArray(list)) {
    throwUnexpectedResponse(operationId, 'Verification report list payload must be an array.');
  }
  return list.map((item) => validateVerificationReport(item, operationId));
}

export function validateAuthorizedReportDownload(
  raw: unknown,
  operationId: string
): AuthorizedReportDownload {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Authorized report download payload must be an object.');
  }
  const report = validateVerificationReport(raw.report, operationId);
  const grantExpiresAt = requireIsoTimestamp(
    raw,
    'grantExpiresAt',
    operationId,
    'AuthorizedReportDownload'
  );
  if (typeof raw.contentText !== 'string') {
    throwUnexpectedResponse(operationId, 'AuthorizedReportDownload is missing contentText.');
  }
  const downloadUrlRaw = optionalString(raw, 'downloadUrl', operationId, 'AuthorizedReportDownload');
  let downloadUrl: string | undefined;
  if (downloadUrlRaw && downloadUrlRaw.trim()) {
    if (!isSafeDocumentPreviewUrl(downloadUrlRaw)) {
      throwUnexpectedResponse(
        operationId,
        'AuthorizedReportDownload downloadUrl must use an authorized https: or blob: scheme.'
      );
    }
    downloadUrl = downloadUrlRaw.trim();
  }
  return {
    report,
    grantExpiresAt,
    contentText: raw.contentText,
    ...(downloadUrl ? { downloadUrl } : {}),
    mimeType: optionalString(raw, 'mimeType', operationId, 'AuthorizedReportDownload'),
    fileName: optionalString(raw, 'fileName', operationId, 'AuthorizedReportDownload'),
  };
}

const VALID_REFERENCE_SET_KINDS = new Set<ReferenceSetKind>([
  'divisions',
  'districts',
  'upazilas',
  'nationalities',
  'trades',
  'serbiaCities',
  'documentSlots',
  'paymentChannels',
  'paymentMethods',
]);

export function validateReferenceSetResponse(
  raw: unknown,
  operationId: string
): ReferenceSetResponse {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Reference set payload must be an object.');
  }
  const set = requireEnum(raw, 'set', VALID_REFERENCE_SET_KINDS, operationId, 'ReferenceSetResponse');
  const locale = normalizeLanguageCode(
    typeof raw.locale === 'string' ? raw.locale : 'en'
  );
  const parentId = optionalString(raw, 'parentId', operationId, 'ReferenceSetResponse');
  if (!Array.isArray(raw.items)) {
    throwUnexpectedResponse(operationId, 'ReferenceSetResponse is missing items array.');
  }
  const items = raw.items.map((item) =>
    validateReferenceOption(item, operationId, `ReferenceSet(${set})`)
  );
  return {
    set,
    ...(parentId && parentId.trim() ? { parentId: parentId.trim() } : {}),
    locale,
    items,
  };
}

export function isApprovedBinaryTransferUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return false;
    const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(isLocalHost && parsed.protocol === 'http:')) {
      return false;
    }
    if (/\/functions\/v1\/owbd-api-(candidate|acceptance)(\/|$)/i.test(parsed.pathname)) {
      return false;
    }
    if (/\.supabase\.co$/i.test(parsed.hostname)) {
      return parsed.hostname.toLowerCase() === APPROVED_PRODUCTION_SUPABASE_HOST;
    }
    return isLocalHost || isApprovedProductionHost(parsed.hostname);
  } catch {
    return false;
  }
}

export function validateUploadStageDescriptor(
  raw: unknown,
  operationId: string
): UploadStageDescriptor {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'A04 upload stage descriptor must be an object.');
  }
  const stageId = requireNonEmptyString(raw, 'stageId', operationId, 'UploadStageDescriptor');
  const applicationId = requireNonEmptyString(raw, 'applicationId', operationId, 'UploadStageDescriptor');
  const slotCode = requireEnum(raw, 'slotCode', VALID_DOCUMENT_SLOTS, operationId, 'UploadStageDescriptor');
  const uploadUrl = requireNonEmptyString(raw, 'uploadUrl', operationId, 'UploadStageDescriptor');
  if (!isApprovedBinaryTransferUrl(uploadUrl)) {
    throwUnexpectedResponse(
      operationId,
      'A04 upload stage uploadUrl must target an approved HTTPS storage or API origin.'
    );
  }
  const expiresAt = requireIsoTimestamp(raw, 'expiresAt', operationId, 'UploadStageDescriptor');
  if (Date.parse(expiresAt) <= Date.now()) {
    throwUnexpectedResponse(operationId, 'A04 upload stage descriptor is already expired.');
  }
  const maxBytes = requireFiniteNumber(raw, 'maxBytes', operationId, 'UploadStageDescriptor');
  if (maxBytes <= 0) {
    throwUnexpectedResponse(operationId, 'A04 upload stage maxBytes must be positive.');
  }
  const expectedSha256 = requireNonEmptyString(
    raw,
    'expectedSha256',
    operationId,
    'UploadStageDescriptor'
  ).toLowerCase();
  if (!isValidSha256Hex(expectedSha256)) {
    throwUnexpectedResponse(
      operationId,
      'A04 upload stage expectedSha256 must be a valid 64-character hex digest.'
    );
  }
  const mimeType = requireNonEmptyString(raw, 'mimeType', operationId, 'UploadStageDescriptor');

  const requiredHeaders: Record<string, string> = {};
  if (raw.requiredHeaders !== undefined && raw.requiredHeaders !== null) {
    if (!isPlainObject(raw.requiredHeaders)) {
      throwUnexpectedResponse(
        operationId,
        'A04 upload stage requiredHeaders must be a key-value map.'
      );
    }
    for (const [k, v] of Object.entries(raw.requiredHeaders)) {
      if (typeof v !== 'string') {
        throwUnexpectedResponse(
          operationId,
          `A04 upload stage header "${k}" must be a string.`
        );
      }
      requiredHeaders[k] = v;
    }
  }

  return {
    stageId,
    applicationId,
    slotCode,
    uploadUrl,
    expiresAt,
    maxBytes,
    expectedSha256,
    mimeType,
    requiredHeaders,
  };
}

export function validateRequestResponseUploadStageDescriptor(
  raw: unknown,
  operationId: string
): RequestResponseUploadStageDescriptor {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'A04 request-response stage must be an object.');
  }
  const stageId = requireNonEmptyString(raw, 'stageId', operationId, 'RequestResponseUploadStage');
  const uploadUrl = requireNonEmptyString(raw, 'uploadUrl', operationId, 'RequestResponseUploadStage');
  if (!isApprovedBinaryTransferUrl(uploadUrl)) {
    throwUnexpectedResponse(operationId, 'A04 uploadUrl must be an approved HTTPS binary transfer URL.');
  }
  const expiresAt = requireIsoTimestamp(raw, 'expiresAt', operationId, 'RequestResponseUploadStage');
  if (Date.parse(expiresAt) <= Date.now()) {
    throwUnexpectedResponse(operationId, 'A04 request-response stage is already expired.');
  }
  const maxBytes = requireFiniteNumber(raw, 'maxBytes', operationId, 'RequestResponseUploadStage');
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throwUnexpectedResponse(operationId, 'A04 maxBytes must be a positive integer.');
  }
  if (!isPlainObject(raw.requiredHeaders)) {
    throwUnexpectedResponse(operationId, 'A04 requiredHeaders must contain contentType.');
  }
  const headerKeys = Object.keys(raw.requiredHeaders);
  const contentType = raw.requiredHeaders.contentType;
  if (headerKeys.length !== 1 || typeof contentType !== 'string' || !contentType.trim()) {
    throwUnexpectedResponse(operationId, 'A04 requiredHeaders must contain only a non-empty contentType value.');
  }
  return { stageId, uploadUrl, expiresAt, maxBytes, requiredHeaders: { contentType } };
}

export function validateRequestResponseUploadAttachmentView(
  raw: unknown,
  operationId: string
): UploadAttachmentView {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'A05 request-response attachment must be an object.');
  }
  const sizeBytes = requireFiniteNumber(raw, 'sizeBytes', operationId, 'FileView');
  const version = requireFiniteNumber(raw, 'version', operationId, 'FileView');
  const parentVersion = requireFiniteNumber(raw, 'parentVersion', operationId, 'UploadAttachmentView');
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1 || !Number.isSafeInteger(version) || version < 1 ||
      !Number.isSafeInteger(parentVersion) || parentVersion < 1) {
    throwUnexpectedResponse(operationId, 'A05 file and parent versions and sizeBytes must be positive integers.');
  }
  const sha256 = requireNonEmptyString(raw, 'sha256', operationId, 'FileView').toLowerCase();
  if (!isValidSha256Hex(sha256)) {
    throwUnexpectedResponse(operationId, 'A05 FileView sha256 must be a 64-character hexadecimal digest.');
  }
  if (raw.fieldId !== 'F-0474') {
    throwUnexpectedResponse(operationId, 'A05 evidence response FileView must use F-0474.');
  }
  if (!Array.isArray(raw.allowedActions) || raw.allowedActions.some((action) => typeof action !== 'string')) {
    throwUnexpectedResponse(operationId, 'A05 FileView.allowedActions must be a string array.');
  }
  return {
    fileId: requireNonEmptyString(raw, 'fileId', operationId, 'FileView'),
    linkId: requireNonEmptyString(raw, 'linkId', operationId, 'FileView'),
    fieldId: 'F-0474',
    filename: requireNonEmptyString(raw, 'filename', operationId, 'FileView'),
    mimeType: requireNonEmptyString(raw, 'mimeType', operationId, 'FileView'),
    sizeBytes,
    sha256,
    status: requireNonEmptyString(raw, 'status', operationId, 'FileView'),
    version,
    allowedActions: raw.allowedActions as string[],
    parentVersion,
  };
}

export function validateUploadBytesReceipt(
  raw: unknown,
  operationId: string
): UploadBytesReceipt {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Staged upload bytes receipt must be an object.');
  }
  const stageId = requireNonEmptyString(raw, 'stageId', operationId, 'UploadBytesReceipt');
  const bytesReceived = requireFiniteNumber(raw, 'bytesReceived', operationId, 'UploadBytesReceipt');
  if (bytesReceived <= 0) {
    throwUnexpectedResponse(operationId, 'UploadBytesReceipt bytesReceived must be > 0.');
  }
  const sha256 = requireNonEmptyString(raw, 'sha256', operationId, 'UploadBytesReceipt').toLowerCase();
  if (!isValidSha256Hex(sha256)) {
    throwUnexpectedResponse(operationId, 'UploadBytesReceipt sha256 must be a valid 64-hex digest.');
  }
  const etag = optionalString(raw, 'etag', operationId, 'UploadBytesReceipt');
  return {
    stageId,
    bytesReceived,
    sha256,
    ...(etag ? { etag } : {}),
  };
}

export function validateFileGrantDescriptor(
  raw: unknown,
  operationId: string
): FileGrantDescriptor {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'A50 file grant descriptor must be an object.');
  }
  const grantToken = requireNonEmptyString(raw, 'grantToken', operationId, 'FileGrantDescriptor');
  const fileId = requireNonEmptyString(raw, 'fileId', operationId, 'FileGrantDescriptor');
  const applicationId = requireNonEmptyString(raw, 'applicationId', operationId, 'FileGrantDescriptor');
  const slotCode =
    raw.slotCode !== undefined && raw.slotCode !== null
      ? requireEnum(raw, 'slotCode', VALID_DOCUMENT_SLOTS, operationId, 'FileGrantDescriptor')
      : undefined;
  const fileName = requireNonEmptyString(raw, 'fileName', operationId, 'FileGrantDescriptor');
  const mimeType = requireNonEmptyString(raw, 'mimeType', operationId, 'FileGrantDescriptor');
  const fileSizeBytes = requireNonNegativeNumber(raw, 'fileSizeBytes', operationId, 'FileGrantDescriptor');
  const expiresAt = requireIsoTimestamp(raw, 'expiresAt', operationId, 'FileGrantDescriptor');
  if (Date.parse(expiresAt) <= Date.now()) {
    throwUnexpectedResponse(operationId, 'A50 file grant is already expired.');
  }
  const downloadAllowed = requireBoolean(raw, 'downloadAllowed', operationId, 'FileGrantDescriptor');
  const fetchUrl = requireNonEmptyString(raw, 'fetchUrl', operationId, 'FileGrantDescriptor');
  if (!isApprovedBinaryTransferUrl(fetchUrl)) {
    throwUnexpectedResponse(
      operationId,
      'A50 file grant fetchUrl must target an approved HTTPS storage or API origin.'
    );
  }
  return {
    grantToken,
    fileId,
    applicationId,
    ...(slotCode ? { slotCode } : {}),
    fileName,
    mimeType,
    fileSizeBytes,
    expiresAt,
    downloadAllowed,
    fetchUrl,
  };
}

export function isSafeDocumentPreviewUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) {
      return false;
    }
    return parsed.protocol === 'https:' || parsed.protocol === 'blob:';
  } catch {
    return false;
  }
}

export function isSafeRenderedDocumentBlobUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) {
      return false;
    }
    return parsed.protocol === 'blob:';
  } catch {
    return false;
  }
}

export function validateAuthorizedDocumentPreview(
  raw: unknown,
  operationId: string
): AuthorizedDocumentPreview {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Authorized document preview payload must be an object.');
  }
  const version = requireFiniteNumber(raw, 'version', operationId, 'AuthorizedDocumentPreview');
  if (version < 1) {
    throwUnexpectedResponse(operationId, 'AuthorizedDocumentPreview version must be >= 1.');
  }
  const previewUrlRaw = optionalString(raw, 'previewUrl', operationId, 'AuthorizedDocumentPreview');
  let previewUrl: string | undefined;
  if (previewUrlRaw !== undefined && previewUrlRaw.trim() !== '') {
    if (!isSafeDocumentPreviewUrl(previewUrlRaw)) {
      throwUnexpectedResponse(
        operationId,
        'AuthorizedDocumentPreview previewUrl must use an authorized https: or blob: scheme.'
      );
    }
    previewUrl = previewUrlRaw.trim();
  }

  const grantToken = optionalString(raw, 'grantToken', operationId, 'AuthorizedDocumentPreview');
  const downloadAllowed =
    raw.downloadAllowed !== undefined && raw.downloadAllowed !== null
      ? requireBoolean(raw, 'downloadAllowed', operationId, 'AuthorizedDocumentPreview')
      : undefined;
  const byteLength = optionalNonNegativeNumber(
    raw,
    'byteLength',
    operationId,
    'AuthorizedDocumentPreview'
  );

  return {
    documentId: requireNonEmptyString(raw, 'documentId', operationId, 'AuthorizedDocumentPreview'),
    applicationId: requireNonEmptyString(raw, 'applicationId', operationId, 'AuthorizedDocumentPreview'),
    slotCode: requireEnum(raw, 'slotCode', VALID_DOCUMENT_SLOTS, operationId, 'AuthorizedDocumentPreview'),
    fileName: requireNonEmptyString(raw, 'fileName', operationId, 'AuthorizedDocumentPreview'),
    mimeType: requireNonEmptyString(raw, 'mimeType', operationId, 'AuthorizedDocumentPreview'),
    fileSizeBytes: requireNonNegativeNumber(raw, 'fileSizeBytes', operationId, 'AuthorizedDocumentPreview'),
    version,
    status: requireEnum(raw, 'status', VALID_DOCUMENT_STATUSES, operationId, 'AuthorizedDocumentPreview'),
    uploadedAt: optionalIsoTimestamp(raw, 'uploadedAt', operationId, 'AuthorizedDocumentPreview'),
    previewSummary: requireString(raw, 'previewSummary', operationId, 'AuthorizedDocumentPreview'),
    grantExpiresAt: requireIsoTimestamp(raw, 'grantExpiresAt', operationId, 'AuthorizedDocumentPreview'),
    ...(grantToken ? { grantToken } : {}),
    ...(downloadAllowed !== undefined ? { downloadAllowed } : {}),
    ...(byteLength !== undefined ? { byteLength } : {}),
    ...(previewUrl ? { previewUrl } : {}),
  };
}

export function validateApplicationFormData(raw: unknown, operationId: string): ApplicationFormData {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Application formData must be an object.');
  }
  for (const section of ['fm02', 'fm03', 'fm04', 'fm05', 'fm07'] as const) {
    if (!isPlainObject(raw[section])) {
      throwUnexpectedResponse(operationId, `Application formData is missing ${section}.`);
    }
  }

  const text = (source: Record<string, unknown>, key: string, label: string): string => {
    const value = source[key];
    if (value === undefined) return '';
    if (value === null) {
      throwUnexpectedResponse(operationId, `${label} requires string field "${key}".`);
    }
    if (typeof value !== 'string') {
      throwUnexpectedResponse(operationId, `${label}.${key} must be a string when present.`);
    }
    return value;
  };
  const enumOrBlank = <T extends string>(
    source: Record<string, unknown>,
    key: string,
    allowed: ReadonlySet<T>,
    label: string
  ): T => {
    const value = source[key];
    if (value === undefined || value === null || value === '') return '' as T;
    if (typeof value !== 'string' || !allowed.has(value as T)) {
      throwUnexpectedResponse(operationId, `invalid enum value for "${key}" in ${label}.`);
    }
    return value as T;
  };

  const f02 = raw.fm02 as Record<string, unknown>;
  const f03 = raw.fm03 as Record<string, unknown>;
  const f04 = raw.fm04 as Record<string, unknown>;
  const f05 = raw.fm05 as Record<string, unknown>;
  const f07 = raw.fm07 as Record<string, unknown>;
  const rawNationalities = f02.fm03_current_nationalities;
  let currentNationalities: string[] | undefined;
  if (rawNationalities !== undefined && rawNationalities !== null) {
    if (
      !Array.isArray(rawNationalities) ||
      rawNationalities.length > 5 ||
      rawNationalities.some((code) => typeof code !== 'string' || !code.trim())
    ) {
      throwUnexpectedResponse(operationId, 'FM02.fm03_current_nationalities must contain at most five country codes.');
    }
    currentNationalities = rawNationalities.map((code) => (code as string).trim());
  }

  const contactRouteRaw = f04.fm03_contact_route;
  let contactRoute: FM04ContactAddressInfo['fm03_contact_route'] = '';
  if (contactRouteRaw !== undefined && contactRouteRaw !== null && contactRouteRaw !== '') {
    if (contactRouteRaw !== 'EMAIL' && contactRouteRaw !== 'PHONE') {
      throwUnexpectedResponse(operationId, 'FM04.fm03_contact_route must be EMAIL or PHONE.');
    }
    contactRoute = contactRouteRaw;
  }

  const fm02: FM02PersonalInfo = {
    fm03_given_names: text(f02, 'fm03_given_names', 'FM02PersonalInfo'),
    fm03_surname: text(f02, 'fm03_surname', 'FM02PersonalInfo'),
    fm03_birth_surname: text(f02, 'fm03_birth_surname', 'FM02PersonalInfo'),
    fm03_birth_place: text(f02, 'fm03_birth_place', 'FM02PersonalInfo'),
    fm03_birth_country_code: text(f02, 'fm03_birth_country_code', 'FM02PersonalInfo'),
    fm03_birth_nationality_code: text(f02, 'fm03_birth_nationality_code', 'FM02PersonalInfo'),
    ...(currentNationalities ? { fm03_current_nationalities: currentNationalities } : {}),
    fm02_full_name_en: text(f02, 'fm02_full_name_en', 'FM02PersonalInfo'),
    fm02_full_name_bn: text(f02, 'fm02_full_name_bn', 'FM02PersonalInfo'),
    fm02_father_name: text(f02, 'fm02_father_name', 'FM02PersonalInfo'),
    fm02_mother_name: text(f02, 'fm02_mother_name', 'FM02PersonalInfo'),
    fm02_date_of_birth: text(f02, 'fm02_date_of_birth', 'FM02PersonalInfo'),
    fm02_gender: enumOrBlank(f02, 'fm02_gender', VALID_FM02_GENDERS, 'FM02PersonalInfo'),
    fm02_marital_status: enumOrBlank(f02, 'fm02_marital_status', VALID_FM02_MARITAL, 'FM02PersonalInfo'),
    fm02_nationality: text(f02, 'fm02_nationality', 'FM02PersonalInfo'),
    fm02_nid_number: text(f02, 'fm02_nid_number', 'FM02PersonalInfo'),
    fm02_birth_reg_number: text(f02, 'fm02_birth_reg_number', 'FM02PersonalInfo'),
  };

  const fm03: FM03PassportInfo = {
    fm03_passport_number: text(f03, 'fm03_passport_number', 'FM03PassportInfo'),
    fm03_passport_type: enumOrBlank(f03, 'fm03_passport_type', VALID_FM03_PASSPORT_TYPES, 'FM03PassportInfo'),
    fm03_other_passport_type: text(f03, 'fm03_other_passport_type', 'FM03PassportInfo'),
    fm03_issuing_country_code: text(f03, 'fm03_issuing_country_code', 'FM03PassportInfo'),
    fm03_issue_date: text(f03, 'fm03_issue_date', 'FM03PassportInfo'),
    fm03_expiry_date: text(f03, 'fm03_expiry_date', 'FM03PassportInfo'),
    fm03_issuing_authority: text(f03, 'fm03_issuing_authority', 'FM03PassportInfo'),
    fm03_place_of_issue: text(f03, 'fm03_place_of_issue', 'FM03PassportInfo'),
    fm03_prior_schengen_serbia_travel: enumOrBlank(f03, 'fm03_prior_schengen_serbia_travel', VALID_FM03_YES_NO, 'FM03PassportInfo'),
    fm03_prior_travel_details: text(f03, 'fm03_prior_travel_details', 'FM03PassportInfo'),
  };

  const fm04: FM04ContactAddressInfo = {
    fm03_contact_route: contactRoute,
    fm03_address_country_code: text(f04, 'fm03_address_country_code', 'FM04ContactAddressInfo'),
    fm04_mobile_number: text(f04, 'fm04_mobile_number', 'FM04ContactAddressInfo'),
    fm04_alt_mobile: text(f04, 'fm04_alt_mobile', 'FM04ContactAddressInfo'),
    fm04_email: text(f04, 'fm04_email', 'FM04ContactAddressInfo'),
    fm04_emergency_contact_name: text(f04, 'fm04_emergency_contact_name', 'FM04ContactAddressInfo'),
    fm04_emergency_contact_phone: text(f04, 'fm04_emergency_contact_phone', 'FM04ContactAddressInfo'),
    fm04_present_division: text(f04, 'fm04_present_division', 'FM04ContactAddressInfo'),
    fm04_present_district: text(f04, 'fm04_present_district', 'FM04ContactAddressInfo'),
    fm04_present_upazila: text(f04, 'fm04_present_upazila', 'FM04ContactAddressInfo'),
    fm04_present_address_line: text(f04, 'fm04_present_address_line', 'FM04ContactAddressInfo'),
    fm04_present_postal_code: text(f04, 'fm04_present_postal_code', 'FM04ContactAddressInfo'),
    fm04_same_as_present: typeof f04.fm04_same_as_present === 'boolean' ? f04.fm04_same_as_present : false,
    fm04_permanent_division: text(f04, 'fm04_permanent_division', 'FM04ContactAddressInfo'),
    fm04_permanent_district: text(f04, 'fm04_permanent_district', 'FM04ContactAddressInfo'),
    fm04_permanent_upazila: text(f04, 'fm04_permanent_upazila', 'FM04ContactAddressInfo'),
    fm04_permanent_address_line: text(f04, 'fm04_permanent_address_line', 'FM04ContactAddressInfo'),
    fm04_permanent_postal_code: text(f04, 'fm04_permanent_postal_code', 'FM04ContactAddressInfo'),
  };

  const fm05: FM05EmploymentInfo = {
    fm04_employer_registration_no: text(f05, 'fm04_employer_registration_no', 'FM05EmploymentInfo'),
    fm04_employer_tax_id: text(f05, 'fm04_employer_tax_id', 'FM05EmploymentInfo'),
    fm04_employer_registered_address: text(f05, 'fm04_employer_registered_address', 'FM05EmploymentInfo'),
    fm04_employer_contact_name: text(f05, 'fm04_employer_contact_name', 'FM05EmploymentInfo'),
    fm04_employer_contact_phone: text(f05, 'fm04_employer_contact_phone', 'FM05EmploymentInfo'),
    fm04_employer_contact_email: text(f05, 'fm04_employer_contact_email', 'FM05EmploymentInfo'),
    fm04_salary_currency: text(f05, 'fm04_salary_currency', 'FM05EmploymentInfo'),
    fm05_application_comments: text(f05, 'fm05_application_comments', 'FM05EmploymentInfo'),
    fm05_education_level: enumOrBlank(f05, 'fm05_education_level', VALID_FM05_EDUCATION, 'FM05EmploymentInfo'),
    fm05_primary_trade: text(f05, 'fm05_primary_trade', 'FM05EmploymentInfo'),
    fm05_experience_years: text(f05, 'fm05_experience_years', 'FM05EmploymentInfo'),
    fm05_current_occupation: text(f05, 'fm05_current_occupation', 'FM05EmploymentInfo'),
    fm05_serbia_employer_name: text(f05, 'fm05_serbia_employer_name', 'FM05EmploymentInfo'),
    fm05_serbia_employer_city: text(f05, 'fm05_serbia_employer_city', 'FM05EmploymentInfo'),
    fm05_job_title_serbia: text(f05, 'fm05_job_title_serbia', 'FM05EmploymentInfo'),
    fm05_contract_reference: text(f05, 'fm05_contract_reference', 'FM05EmploymentInfo'),
    fm05_expected_monthly_salary_eur: text(f05, 'fm05_expected_monthly_salary_eur', 'FM05EmploymentInfo'),
  };

  const fm07: FM07DeclarationInfo = {
    fm07_accuracy_confirmed: typeof f07.fm07_accuracy_confirmed === 'boolean' ? f07.fm07_accuracy_confirmed : false,
    fm07_terms_accepted: typeof f07.fm07_terms_accepted === 'boolean' ? f07.fm07_terms_accepted : false,
    fm07_privacy_acknowledged: typeof f07.fm07_privacy_acknowledged === 'boolean' ? f07.fm07_privacy_acknowledged : false,
  };

  return {
    fm02,
    fm03,
    fm04,
    fm05,
    fm07,
    ...(isPlainObject(raw.canonicalDraftFields)
      ? { canonicalDraftFields: raw.canonicalDraftFields as ApplicationFormData['canonicalDraftFields'] }
      : {}),
  };
}

function validateApplicationDocument(raw: unknown, operationId: string): ApplicationDocument {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Application document item must be an object.');
  }
  const version = requireFiniteNumber(raw, 'version', operationId, 'ApplicationDocument');
  if (version < 1) {
    throwUnexpectedResponse(operationId, 'ApplicationDocument version must be >= 1.');
  }
  const uploadedAt = optionalIsoTimestamp(raw, 'uploadedAt', operationId, 'ApplicationDocument');
  return {
    documentId: requireNonEmptyString(raw, 'documentId', operationId, 'ApplicationDocument'),
    slotCode: requireEnum(raw, 'slotCode', VALID_DOCUMENT_SLOTS, operationId, 'ApplicationDocument'),
    ...(typeof raw.fieldId === 'string' ? { fieldId: raw.fieldId } : {}),
    ...(typeof raw.linkId === 'string' ? { linkId: raw.linkId } : {}),
    ...(typeof raw.sha256 === 'string' ? { sha256: raw.sha256 } : {}),
    fileName: requireNonEmptyString(raw, 'fileName', operationId, 'ApplicationDocument'),
    mimeType: requireNonEmptyString(raw, 'mimeType', operationId, 'ApplicationDocument'),
    fileSizeBytes: requireNonNegativeNumber(raw, 'fileSizeBytes', operationId, 'ApplicationDocument'),
    status: requireEnum(raw, 'status', VALID_DOCUMENT_STATUSES, operationId, 'ApplicationDocument'),
    ...(uploadedAt !== undefined ? { uploadedAt } : {}),
    version,
    rejectionReason: optionalString(raw, 'rejectionReason', operationId, 'ApplicationDocument'),
    previewSummary: optionalString(raw, 'previewSummary', operationId, 'ApplicationDocument'),
  };
}

function validateApplicationTimelineEvent(
  raw: unknown,
  operationId: string
): ApplicationTimelineEvent {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Application timeline item must be an object.');
  }
  return {
    eventId: requireNonEmptyString(raw, 'eventId', operationId, 'ApplicationTimelineEvent'),
    timestamp: requireIsoTimestamp(raw, 'timestamp', operationId, 'ApplicationTimelineEvent'),
    office: requireEnum(raw, 'office', VALID_TIMELINE_OFFICES, operationId, 'ApplicationTimelineEvent'),
    titleEn: requireNonEmptyString(raw, 'titleEn', operationId, 'ApplicationTimelineEvent'),
    titleBn: requireNonEmptyString(raw, 'titleBn', operationId, 'ApplicationTimelineEvent'),
    titleSr: optionalString(raw, 'titleSr', operationId, 'ApplicationTimelineEvent'),
    descriptionEn: requireNonEmptyString(raw, 'descriptionEn', operationId, 'ApplicationTimelineEvent'),
    descriptionBn: requireNonEmptyString(raw, 'descriptionBn', operationId, 'ApplicationTimelineEvent'),
    descriptionSr: optionalString(raw, 'descriptionSr', operationId, 'ApplicationTimelineEvent'),
    statusAfter: requireSafeApplicationStatus(
      raw,
      'statusAfter',
      operationId,
      'ApplicationTimelineEvent'
    ),
  };
}

function validateEvidenceRequestItem(
  raw: unknown,
  operationId: string,
  expectedApplicationId: string
): EvidenceRequestItem {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Evidence request item must be an object.');
  }
  // The hosted A70 projection uses caseId, instructions, issuedAt and dueAt.
  // Preserve only the published request fields and the source office.
  if (typeof raw.caseId === 'string' && isPlainObject(raw.instructions)) {
    const statusMap: Record<string, string> = {
      OPEN: 'OPEN', RESPONDED: 'SUBMITTED', RESOLVED: 'RESOLVED',
      CANCELLED: 'RESOLVED', SUPERSEDED: 'RESOLVED',
    };
    const status = typeof raw.status === 'string' ? statusMap[raw.status] : undefined;
    if (!status || (raw.type !== 'INFORMATION' && raw.type !== 'DOCUMENT')) {
      throwUnexpectedResponse(operationId, 'A70 request has invalid status or type.');
    }
    const canonical = {
      requestId: raw.requestId, applicationId: raw.caseId, createdAt: raw.issuedAt,
      ...(raw.dueAt ? { dueDate: raw.dueAt } : {}), office: raw.office, status,
      reasonEn: raw.instructions.en, reasonBn: raw.instructions.bn, reasonSr: raw.instructions.sr,
      requiredSlots: [], allowReopenedCorrection: false,
      responseDocumentRequired: raw.type === 'DOCUMENT', revision: raw.revision,
    };
    return validateEvidenceRequestItem(canonical, operationId, expectedApplicationId);
  }
  const applicationId = requireNonEmptyString(raw, 'applicationId', operationId, 'EvidenceRequestItem');
  if (applicationId !== expectedApplicationId) {
    throwUnexpectedResponse(
      operationId,
      `EvidenceRequestItem applicationId "${applicationId}" does not match parent "${expectedApplicationId}".`
    );
  }
  if (!Array.isArray(raw.requiredSlots)) {
    throwUnexpectedResponse(operationId, 'EvidenceRequestItem is missing requiredSlots array.');
  }
  const requiredSlots: DocumentSlotCode[] = raw.requiredSlots.map((slot) => {
    if (typeof slot !== 'string' || !VALID_DOCUMENT_SLOTS.has(slot as DocumentSlotCode)) {
      throwUnexpectedResponse(operationId, 'EvidenceRequestItem contains invalid requiredSlot.');
    }
    return slot as DocumentSlotCode;
  });

  const version = optionalNonNegativeNumber(raw, 'version', operationId, 'EvidenceRequestItem');
  if (version !== undefined && (!Number.isSafeInteger(version) || version < 1)) {
    throwUnexpectedResponse(operationId, 'EvidenceRequestItem version must be an integer >= 1.');
  }
  const revision = optionalNonNegativeNumber(raw, 'revision', operationId, 'EvidenceRequestItem');
  if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 1)) {
    throwUnexpectedResponse(operationId, 'EvidenceRequestItem revision must be an integer >= 1.');
  }

  return {
    requestId: requireNonEmptyString(raw, 'requestId', operationId, 'EvidenceRequestItem'),
    applicationId,
    createdAt: requireIsoTimestamp(raw, 'createdAt', operationId, 'EvidenceRequestItem'),
    dueDate: optionalIsoTimestamp(raw, 'dueDate', operationId, 'EvidenceRequestItem'),
    office: requireEnum(raw, 'office', VALID_OFFICE_ORIGINS, operationId, 'EvidenceRequestItem'),
    status: requireEnum(raw, 'status', VALID_EVIDENCE_STATUSES, operationId, 'EvidenceRequestItem'),
    reasonEn: requireNonEmptyString(raw, 'reasonEn', operationId, 'EvidenceRequestItem'),
    reasonBn: requireNonEmptyString(raw, 'reasonBn', operationId, 'EvidenceRequestItem'),
    reasonSr: optionalString(raw, 'reasonSr', operationId, 'EvidenceRequestItem'),
    requiredSlots,
    allowReopenedCorrection: requireBoolean(
      raw,
      'allowReopenedCorrection',
      operationId,
      'EvidenceRequestItem'
    ),
    ...(typeof raw.responseDocumentRequired === 'boolean' ? { responseDocumentRequired: raw.responseDocumentRequired } : {}),
    ...(version !== undefined ? { version } : {}),
    ...(revision !== undefined ? { revision } : {}),
    applicantResponseNote: optionalString(
      raw,
      'applicantResponseNote',
      operationId,
      'EvidenceRequestItem'
    ),
    respondedAt: optionalIsoTimestamp(raw, 'respondedAt', operationId, 'EvidenceRequestItem'),
  };
}

/** A70: Validates structured evidence/action requests returned by GET /cases/:applicationId/requests. */
export function validateCaseRequestsList(
  raw: unknown,
  operationId: string,
  expectedApplicationId: string
): EvidenceRequestItem[] {
  const list = isPlainObject(raw) && Array.isArray(raw.items) ? raw.items : raw;
  if (!Array.isArray(list)) {
    throwUnexpectedResponse(operationId, 'A70 case requests payload must be an array or { items: [] }.');
  }
  return list.map((item) => validateEvidenceRequestItem(item, operationId, expectedApplicationId));
}

export function validateCitizenApplication(
  raw: unknown,
  operationId: string
): CitizenApplication {
  const normalized = normalizeCaseViewToApplicationInput(raw);
  if (!isPlainObject(normalized)) {
    throwUnexpectedResponse(operationId, 'Citizen application payload must be an object.');
  }
  const partial = normalized.projectionPartial === true;
  const applicationId = requireNonEmptyString(normalized, 'applicationId', operationId, 'CitizenApplication');
  const applicationCode = requireNonEmptyString(normalized, 'applicationCode', operationId, 'CitizenApplication');
  const revision = requireFiniteNumber(normalized, 'revision', operationId, 'CitizenApplication');
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throwUnexpectedResponse(operationId, 'CitizenApplication revision must be an integer >= 1.');
  }

  const ownerAccountTypeRaw = normalized.ownerAccountType;
  if (ownerAccountTypeRaw !== undefined && ownerAccountTypeRaw !== 'INDIVIDUAL' && ownerAccountTypeRaw !== 'COMPANY') {
    throwUnexpectedResponse(operationId, 'CitizenApplication has invalid ownerAccountType.');
  }
  const ownerAccountType = ownerAccountTypeRaw as AccountType | undefined;
  const ownerUserIdRaw = optionalString(normalized, 'ownerUserId', operationId, 'CitizenApplication');
  const ownerUserId = ownerUserIdRaw?.trim() ? ownerUserIdRaw.trim() : undefined;
  const submittedByCompanyIdRaw = optionalString(normalized, 'submittedByCompanyId', operationId, 'CitizenApplication');
  const submittedByCompanyId =
    submittedByCompanyIdRaw && submittedByCompanyIdRaw.trim() ? submittedByCompanyIdRaw.trim() : undefined;
  if (ownerAccountType === 'COMPANY' && !submittedByCompanyId) {
    throwUnexpectedResponse(operationId, 'COMPANY-owned CitizenApplication is missing authoritative submittedByCompanyId.');
  }
  if (ownerAccountType === 'INDIVIDUAL' && submittedByCompanyId) {
    throwUnexpectedResponse(operationId, 'INDIVIDUAL-owned CitizenApplication must not carry submittedByCompanyId.');
  }

  const submittedByCompanyName = optionalString(normalized, 'submittedByCompanyName', operationId, 'CitizenApplication');
  const citizenRosterId = optionalString(normalized, 'citizenRosterId', operationId, 'CitizenApplication');
  const citizenClaimStatus =
    normalized.citizenClaimStatus === undefined
      ? undefined
      : requireEnum(normalized, 'citizenClaimStatus', VALID_CLAIM_STATUSES, operationId, 'CitizenApplication');
  const status = requireSafeApplicationStatus(normalized, 'status', operationId, 'CitizenApplication');
  const paymentStatus =
    normalized.paymentStatus === undefined
      ? undefined
      : requireEnum(normalized, 'paymentStatus', VALID_PAYMENT_STATUSES, operationId, 'CitizenApplication');
  const isLocked =
    normalized.isLocked === undefined
      ? undefined
      : requireBoolean(normalized, 'isLocked', operationId, 'CitizenApplication');
  const createdAt = optionalIsoTimestamp(normalized, 'createdAt', operationId, 'CitizenApplication');
  const updatedAt = optionalIsoTimestamp(normalized, 'updatedAt', operationId, 'CitizenApplication');
  const submittedAt = optionalIsoTimestamp(normalized, 'submittedAt', operationId, 'CitizenApplication');
  const applicationVersionId = optionalString(normalized, 'applicationVersionId', operationId, 'CitizenApplication');

  const formData = validateApplicationFormData(normalized.formData, operationId);
  const requireArray = (key: 'documents' | 'timeline' | 'evidenceRequests' | 'reports') => {
    const value = normalized[key];
    if (Array.isArray(value)) return value;
    if (partial) return [];
    throwUnexpectedResponse(operationId, `CitizenApplication is missing ${key} collection.`);
  };
  if (!Array.isArray(normalized.allowedActions)) {
    throwUnexpectedResponse(operationId, 'CitizenApplication is missing allowedActions.');
  }

  const documents = requireArray('documents').map((doc) => validateApplicationDocument(doc, operationId));
  const timeline = requireArray('timeline').map((evt) => validateApplicationTimelineEvent(evt, operationId));
  const evidenceRequests = requireArray('evidenceRequests').map((req) =>
    validateEvidenceRequestItem(req, operationId, applicationId)
  );

  let payment: PaymentOrder | undefined;
  if (normalized.payment !== undefined && normalized.payment !== null) {
    payment = validatePaymentOrder(normalized.payment, operationId);
    if (payment.applicationId !== applicationId) {
      throwUnexpectedResponse(operationId, `CitizenApplication payment applicationId "${payment.applicationId}" does not match "${applicationId}".`);
    }
  }

  const reports = requireArray('reports').map((rep) => {
    const validatedReport = validateVerificationReport(rep, operationId);
    if (validatedReport.applicationId !== applicationId) {
      throwUnexpectedResponse(operationId, `CitizenApplication report applicationId "${validatedReport.applicationId}" does not match "${applicationId}".`);
    }
    return validatedReport;
  });

  const allowedActions: CitizenApplication['allowedActions'][number][] = normalized.allowedActions.map((action) => {
    if (typeof action !== 'string' || !VALID_ALLOWED_ACTIONS.has(action as CitizenApplication['allowedActions'][number])) {
      throwUnexpectedResponse(operationId, `CitizenApplication contains invalid allowedAction "${String(action)}".`);
    }
    return action as CitizenApplication['allowedActions'][number];
  });

  return {
    applicationId,
    applicationCode,
    ...(applicationVersionId ? { applicationVersionId } : {}),
    revision,
    ...(ownerAccountType ? { ownerAccountType } : {}),
    ...(ownerUserId ? { ownerUserId } : {}),
    ...(submittedByCompanyId ? { submittedByCompanyId } : {}),
    ...(submittedByCompanyName !== undefined ? { submittedByCompanyName } : {}),
    ...(citizenRosterId !== undefined ? { citizenRosterId } : {}),
    ...(citizenClaimStatus ? { citizenClaimStatus } : {}),
    status,
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(isLocked !== undefined ? { isLocked } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(updatedAt ? { updatedAt } : {}),
    ...(submittedAt !== undefined ? { submittedAt } : {}),
    ...(partial ? { projectionPartial: true } : {}),
    ...(normalized.trackingOnly === true ? { trackingOnly: true } : {}),
    formData,
    documents,
    timeline,
    evidenceRequests,
    ...(payment !== undefined ? { payment } : {}),
    reports,
    allowedActions,
  };
}

export interface HostedApplicationPage {
  readonly items: CitizenApplication[];
  readonly total?: number;
  readonly nextCursor?: string;
}

export function validateHostedApplicationPage(
  raw: unknown,
  operationId: string
): HostedApplicationPage {
  if (Array.isArray(raw)) {
    return {
      items: raw.map((item) => validateCitizenApplication(item, operationId)),
    };
  }
  if (!isPlainObject(raw) || !Array.isArray(raw.items)) {
    throwUnexpectedResponse(
      operationId,
      'Citizen application list payload must be an array or paginated { items } object.'
    );
  }
  const total = optionalNonNegativeNumber(raw, 'total', operationId, 'ApplicationPage');
  const nextCursor = optionalString(raw, 'nextCursor', operationId, 'ApplicationPage');
  if (
    (total !== undefined && (!Number.isSafeInteger(total) || raw.items.length > total)) ||
    (nextCursor !== undefined && (!nextCursor.trim() || nextCursor.length > 4096 || raw.items.length === 0))
  ) {
    throwUnexpectedResponse(operationId, 'Invalid application list page total or cursor.');
  }
  return {
    items: raw.items.map((item) => validateCitizenApplication(item, operationId)),
    ...(total !== undefined ? { total } : {}),
    ...(nextCursor !== undefined ? { nextCursor } : {}),
  };
}

export function validateCitizenApplicationList(
  raw: unknown,
  operationId: string
): CitizenApplication[] {
  return validateHostedApplicationPage(raw, operationId).items;
}

/** Rev30 AccountView: verify identity/revision and stored locale without inferring auth grants. */
export function validateHostedAccountPreferences(
  raw: unknown,
  operationId: string
): import('./types').HostedAccountPreferences {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'AccountView must be an object.');
  }
  const accountId = requireNonEmptyString(raw, 'accountId', operationId, 'AccountView');
  const revision = requireNonNegativeNumber(raw, 'revision', operationId, 'AccountView');
  const status = requireNonEmptyString(raw, 'status', operationId, 'AccountView');
  const preferredLanguage = requireNonEmptyString(raw, 'preferredLanguage', operationId, 'AccountView');
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountId) ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    (status !== 'ACTIVE' && status !== 'PENDING_ACTIVATION') ||
    (preferredLanguage !== 'EN' && preferredLanguage !== 'BN')
  ) {
    throwUnexpectedResponse(operationId, 'AccountView identity, revision, status or locale is invalid.');
  }
  return {
    accountId,
    revision,
    status,
    preferredLanguage,
    clientRef: optionalString(raw, 'clientRef', operationId, 'AccountView'),
    allowedActions: requireStringArray(raw, 'allowedActions', operationId, 'AccountView'),
  };
}

export function confirmHostedPreferenceWrite(
  before: import('./types').HostedAccountPreferences,
  result: import('./types').HostedAccountPreferences,
  readback: import('./types').HostedAccountPreferences,
  language: 'EN' | 'BN',
  operationId: string
): void {
  if (
    result.accountId !== before.accountId ||
    readback.accountId !== before.accountId ||
    result.revision <= before.revision ||
    readback.revision < result.revision ||
    result.preferredLanguage !== language ||
    readback.preferredLanguage !== language ||
    (before.clientRef !== undefined &&
      (result.clientRef !== before.clientRef || readback.clientRef !== before.clientRef))
  ) {
    throwUnexpectedResponse(operationId, 'Preference write was not confirmed by the same account readback.');
  }
}

export interface HostedReferenceOption {
  readonly set: string;
  readonly code: string;
  readonly label: string;
  readonly parentCode?: string;
  readonly order: number;
  readonly version: string;
  readonly enabled: boolean;
}

export interface HostedReferencePage {
  readonly items: readonly HostedReferenceOption[];
  readonly total: number;
  readonly nextCursor?: string;
}

export function validateHostedReferencePage(raw: unknown, operationId: string): HostedReferencePage {
  if (!isPlainObject(raw) || !Array.isArray(raw.items)) {
    throwUnexpectedResponse(operationId, 'A62 reference page must contain items.');
  }
  const total = requireNonNegativeNumber(raw, 'total', operationId, 'OptionPage');
  const nextCursor = optionalString(raw, 'nextCursor', operationId, 'OptionPage');
  if (
    !Number.isSafeInteger(total) ||
    raw.items.length > 50 ||
    raw.items.length > total ||
    (nextCursor !== undefined && (!nextCursor || nextCursor.length > 4096 || raw.items.length === 0))
  ) {
    throwUnexpectedResponse(operationId, 'Invalid A62 page total or cursor.');
  }
  const items = raw.items.map((item) => {
    if (!isPlainObject(item)) {
      throwUnexpectedResponse(operationId, 'A62 option must be an object.');
    }
    const order = requireNonNegativeNumber(item, 'order', operationId, 'OptionView');
    if (!Number.isSafeInteger(order)) {
      throwUnexpectedResponse(operationId, 'A62 option order must be integral.');
    }
    return {
      set: requireNonEmptyString(item, 'set', operationId, 'OptionView'),
      code: requireNonEmptyString(item, 'code', operationId, 'OptionView'),
      label: requireNonEmptyString(item, 'label', operationId, 'OptionView'),
      parentCode: optionalString(item, 'parentCode', operationId, 'OptionView'),
      order,
      version: requireNonEmptyString(item, 'version', operationId, 'OptionView'),
      enabled: requireBoolean(item, 'enabled', operationId, 'OptionView'),
    };
  });
  return { items, total, nextCursor };
}

/** Exact multilingual option identity, never synthesize a missing translation or re-enable a disabled code. */
export function mergeHostedReferenceLocales(
  en: readonly HostedReferenceOption[],
  bn: readonly HostedReferenceOption[],
  operationId: string
): ReferenceOption[] {
  const bnByCode = new Map(bn.map((row) => [row.code, row]));
  if (
    new Set(en.map((row) => row.code)).size !== en.length ||
    bnByCode.size !== bn.length ||
    en.length !== bn.length
  ) {
    throwUnexpectedResponse(operationId, 'A62 locale catalog membership differs.');
  }
  return en.flatMap((row) => {
    const other = bnByCode.get(row.code);
    if (
      !other ||
      row.set !== other.set ||
      row.parentCode !== other.parentCode ||
      row.version !== other.version ||
      row.order !== other.order ||
      row.enabled !== other.enabled
    ) {
      throwUnexpectedResponse(operationId, 'A62 locale catalog versions or scope differ.');
    }
    return row.enabled ? [{ code: row.code, labelEn: row.label, labelBn: other.label }] : [];
  });
}

export interface HostedNotice {
  readonly noticeId: string;
  readonly type: string;
  readonly title: string;
  readonly body: string;
  readonly createdAt: string;
  readonly readAt?: string;
  readonly caseRef?: string;
}

export function validateHostedNotice(raw: unknown, operationId: string): HostedNotice {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'NoticeView must be an object.');
  }
  const noticeId = requireNonEmptyString(raw, 'noticeId', operationId, 'NoticeView');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(noticeId)) {
    throwUnexpectedResponse(operationId, 'NoticeView has invalid noticeId.');
  }
  return {
    noticeId,
    type: requireNonEmptyString(raw, 'type', operationId, 'NoticeView'),
    title: requireNonEmptyString(raw, 'title', operationId, 'NoticeView'),
    body: requireNonEmptyString(raw, 'body', operationId, 'NoticeView'),
    createdAt: requireIsoTimestamp(raw, 'createdAt', operationId, 'NoticeView'),
    readAt: optionalIsoTimestamp(raw, 'readAt', operationId, 'NoticeView'),
    caseRef: optionalString(raw, 'caseRef', operationId, 'NoticeView'),
  };
}

export function validateHostedNoticePage(
  raw: unknown,
  operationId: string
): {
  items: HostedNotice[];
  total: number;
  nextCursor?: string;
} {
  if (!isPlainObject(raw) || !Array.isArray(raw.items)) {
    throwUnexpectedResponse(operationId, 'Notice page must contain items.');
  }
  const total = requireNonNegativeNumber(raw, 'total', operationId, 'NoticePage');
  const nextCursor = optionalString(raw, 'nextCursor', operationId, 'NoticePage');
  if (
    !Number.isSafeInteger(total) ||
    raw.items.length > 50 ||
    raw.items.length > total ||
    (nextCursor !== undefined && (!nextCursor || nextCursor.length > 4096 || raw.items.length === 0))
  ) {
    throwUnexpectedResponse(operationId, 'Invalid notice page or cursor.');
  }
  return { items: raw.items.map((item) => validateHostedNotice(item, operationId)), total, nextCursor };
}

export function validateNoticeReadConfirmation(
  raw: unknown,
  operationId: string,
  expectedId: string
): void {
  const notice = validateHostedNotice(raw, operationId);
  if (notice.noticeId !== expectedId || !notice.readAt) {
    throwUnexpectedResponse(operationId, 'Server did not confirm the requested notice was read.');
  }
}

export function validateNotificationItem(raw: unknown, operationId: string): NotificationItem {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Notification payload must be an object.');
  }
  return {
    notificationId: requireNonEmptyString(raw, 'notificationId', operationId, 'NotificationItem'),
    userId: requireNonEmptyString(raw, 'userId', operationId, 'NotificationItem'),
    createdAt: requireIsoTimestamp(raw, 'createdAt', operationId, 'NotificationItem'),
    category: requireEnum(raw, 'category', VALID_NOTIFICATION_CATEGORIES, operationId, 'NotificationItem'),
    titleEn: requireNonEmptyString(raw, 'titleEn', operationId, 'NotificationItem'),
    titleBn: requireNonEmptyString(raw, 'titleBn', operationId, 'NotificationItem'),
    titleSr: optionalString(raw, 'titleSr', operationId, 'NotificationItem'),
    bodyEn: requireNonEmptyString(raw, 'bodyEn', operationId, 'NotificationItem'),
    bodyBn: requireNonEmptyString(raw, 'bodyBn', operationId, 'NotificationItem'),
    bodySr: optionalString(raw, 'bodySr', operationId, 'NotificationItem'),
    read: requireBoolean(raw, 'read', operationId, 'NotificationItem'),
    actionPath: optionalString(raw, 'actionPath', operationId, 'NotificationItem'),
    relatedApplicationId: optionalString(raw, 'relatedApplicationId', operationId, 'NotificationItem'),
  };
}

export function validateNotificationList(raw: unknown, operationId: string): NotificationItem[] {
  const list = isPlainObject(raw) && Array.isArray(raw.items) ? raw.items : raw;
  if (!Array.isArray(list)) {
    throwUnexpectedResponse(operationId, 'Notification list payload must be an array.');
  }
  return list.map((item) => validateNotificationItem(item, operationId));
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
export function extractApiRequestId(error: unknown): string | undefined {
  if (error instanceof ApiClientError && typeof error.shape.requestId === 'string' && error.shape.requestId.trim()) {
    return error.shape.requestId.trim();
  }
  return undefined;
}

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
      case 'RECOVERY_UNAVAILABLE':
        return dict.auth.recoveryUnavailableBody ?? dict.auth.recoveryNeutralError;
      case 'PASSWORD_MISMATCH':
        return dict.validation.passwordMismatch;
      case 'PASSWORD_POLICY':
        return dict.validation.simulationPasswordPolicy ?? dict.validation.passwordMin8;
      case 'SETUP_BUSY':
        return dict.auth.setupBusyNotice ?? dict.errors.serverUnavailable;
      case 'RATE_LIMITED':
      case 'RATE_LIMIT':
        return dict.errors.rateLimited;
      case 'CONFLICT_REVISION':
        return dict.errors.conflictRevision;
      case 'TEMPORARILY_UNAVAILABLE':
        return dict.errors.serverUnavailable;
      case 'UNAVAILABLE':
        if (error.shape.statusCode === 401) {
          return dict.auth.simulationInvalidCredentials ?? dict.errors.unauthorizedAction;
        }
        return dict.errors.serverUnavailable;
      case 'BACKEND_UNCONFIGURED':
        return dict.auth.apiConfigMissingBody;
      case 'VALIDATION_ERROR': {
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



/** A16 returns a paginated case index. Detail is obtained separately through A17. */
/** A50 grants may only be redeemed at the configured API for the exact requested file. */
export function validateHostedFileGrant(
  raw: unknown, operationId: string, fileId: string, baseUrl: string, now = Date.now()
): { url: string; filename: string; mimeType: string; expiresAt: string } {
  const invalid = () => throwUnexpectedResponse(operationId, 'A50 returned an invalid scoped grant.');
  if (!isPlainObject(raw)) return invalid();
  const prefix = baseUrl.trim().replace(/\/+$/, '') + '/files/grants/';
  if (raw.fileId !== fileId || typeof raw.grantUrl !== 'string' || !raw.grantUrl.startsWith(prefix) ||
    !/^[0-9a-f]{64}$/.test(raw.grantUrl.slice(prefix.length)) ||
    typeof raw.filename !== 'string' || !raw.filename.trim() ||
    typeof raw.mimeType !== 'string' || !['application/pdf', 'image/jpeg', 'image/png'].includes(raw.mimeType) ||
    typeof raw.expiresAt !== 'string' || !Number.isFinite(Date.parse(raw.expiresAt)) || Date.parse(raw.expiresAt) <= now) return invalid();
  return { url: raw.grantUrl, filename: raw.filename, mimeType: raw.mimeType, expiresAt: raw.expiresAt };
}

export function validateHostedCaseIndexPage(raw: unknown, operationId: string): {
  items: { caseId: string; reference: string }[];
  total: number;
  nextCursor?: string;
} {
  if (!isPlainObject(raw) || !Array.isArray(raw.items)) {
    throwUnexpectedResponse(operationId, 'A16 must return a paginated case index.');
  }
  const total = requireNonNegativeNumber(raw, 'total', operationId, 'CaseIndex');
  if (!Number.isSafeInteger(total) || raw.items.length > total) {
    throwUnexpectedResponse(operationId, 'A16 returned an invalid total.');
  }
  const items = raw.items.map(item => {
    if (!isPlainObject(item)) throwUnexpectedResponse(operationId, 'A16 returned an invalid case.');
    return {
      caseId: requireNonEmptyString(item, 'caseId', operationId, 'CaseIndexItem'),
      reference: requireNonEmptyString(item, 'reference', operationId, 'CaseIndexItem'),
    };
  });
  const nextCursor = raw.nextCursor == null ? undefined :
    requireNonEmptyString(raw, 'nextCursor', operationId, 'CaseIndex');
  if (nextCursor && (!items.length || nextCursor.length > 4096)) {
    throwUnexpectedResponse(operationId, 'A16 returned an invalid cursor.');
  }
  return { items, total, ...(nextCursor ? { nextCursor } : {}) };
}

/** A14 is an issued receipt and carries exact amounts as decimal strings. */
export function validateHostedPaymentReceipt(raw: unknown, operationId: string, expectedCaseId: string): PaymentReceipt {
  if (
    !isPlainObject(raw) ||
    raw.caseId !== expectedCaseId ||
    typeof raw.currency !== 'string' ||
    !/^[A-Z]{3}$/.test(raw.currency.trim()) ||
    raw.isSimulated !== true
  ) {
    throwUnexpectedResponse(operationId, 'A14 receipt identity, currency or simulation flag is invalid.');
  }
  const currency = raw.currency.trim();
  const status =
    raw.status === undefined
      ? undefined
      : requireEnum(raw, 'status', VALID_PAYMENT_STATUSES, operationId, 'PaymentReceipt');
  const amount = (key: string): number => {
    const value = raw[key];
    if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) {
      throwUnexpectedResponse(operationId, 'A14 receipt has an invalid amount.');
    }
    const n = Number(value);
    if (!Number.isFinite(n) || !Number.isSafeInteger(Math.round(n * 100))) {
      throwUnexpectedResponse(operationId, 'A14 receipt amount is out of range.');
    }
    return n;
  };
  const subtotal = amount('subtotal'), tax = amount('tax'), total = amount('total');
  if (Math.round(subtotal * 100) + Math.round(tax * 100) !== Math.round(total * 100)) {
    throwUnexpectedResponse(operationId, 'A14 receipt totals do not reconcile.');
  }
  return {
    receiptId: requireNonEmptyString(raw, 'receiptId', operationId, 'PaymentReceipt'),
    receiptRef: requireNonEmptyString(raw, 'receiptRef', operationId, 'PaymentReceipt'),
    caseId: expectedCaseId,
    caseRef: requireNonEmptyString(raw, 'caseRef', operationId, 'PaymentReceipt'),
    issuedAt: requireIsoTimestamp(raw, 'issuedAt', operationId, 'PaymentReceipt'),
    subtotal, tax, total, currency, isSimulated: true,
    ...(status ? { status } : {}),
    channel: optionalString(raw, 'channel', operationId, 'PaymentReceipt'),
    method: optionalString(raw, 'method', operationId, 'PaymentReceipt'),
    transactionRef: optionalString(raw, 'transactionRef', operationId, 'PaymentReceipt'),
    ...(typeof raw.downloadAllowed === 'boolean' ? { downloadAllowed: raw.downloadAllowed } : {}),
  };
}

export function isValidSimulationLoginCode(value: string): boolean {
  return /^\d{6}$/.test(normalizeSimulationLoginCode(value));
}

export function validateSimulationManagedSessionPayload(
  raw: unknown,
  operationId: string,
  nowMs = Date.now()
): SimulationManagedSessionPayload {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Simulation session payload must be an object.');
  }
  const accessToken =
    typeof raw.access_token === 'string' && raw.access_token.trim()
      ? raw.access_token.trim()
      : typeof raw.accessToken === 'string' && raw.accessToken.trim()
        ? raw.accessToken.trim()
        : '';
  const refreshToken =
    typeof raw.refresh_token === 'string' && raw.refresh_token.trim()
      ? raw.refresh_token.trim()
      : typeof raw.refreshToken === 'string' && raw.refreshToken.trim()
        ? raw.refreshToken.trim()
        : '';

  if (!accessToken || !refreshToken) {
    throwUnexpectedResponse(
      operationId,
      'Simulation session payload is missing required access_token or refresh_token.'
    );
  }

  const tokenType =
    typeof raw.token_type === 'string' && raw.token_type.trim()
      ? raw.token_type.trim()
      : typeof raw.tokenType === 'string' && raw.tokenType.trim()
        ? raw.tokenType.trim()
        : undefined;
  const sessionId =
    typeof raw.session_id === 'string' && raw.session_id.trim()
      ? raw.session_id.trim()
      : typeof raw.sessionId === 'string' && raw.sessionId.trim()
        ? raw.sessionId.trim()
        : undefined;

  let expiresIn: number | undefined;
  const rawExpiresIn = raw.expires_in ?? raw.expiresIn;
  if (rawExpiresIn !== undefined && rawExpiresIn !== null) {
    if (typeof rawExpiresIn !== 'number' || !Number.isFinite(rawExpiresIn) || rawExpiresIn <= 0) {
      throwUnexpectedResponse(operationId, 'Simulation session payload has invalid expires_in.');
    }
    expiresIn = rawExpiresIn;
  }

  let expiresAt: number | string | undefined;
  const rawExpiresAt = raw.expires_at ?? raw.expiresAt;
  if (rawExpiresAt !== undefined && rawExpiresAt !== null) {
    if (typeof rawExpiresAt === 'number') {
      if (!Number.isFinite(rawExpiresAt) || rawExpiresAt <= 0) {
        throwUnexpectedResponse(operationId, 'Simulation session payload has invalid numeric expires_at.');
      }
      expiresAt = rawExpiresAt;
    } else if (typeof rawExpiresAt === 'string' && rawExpiresAt.trim() && !Number.isNaN(Date.parse(rawExpiresAt))) {
      expiresAt = rawExpiresAt.trim();
    } else {
      throwUnexpectedResponse(operationId, 'Simulation session payload has invalid expires_at.');
    }
  }

  const jwtExpiryIso = parseJwtExpiryIso(accessToken);
  const resolvedExpiryMs =
    typeof expiresAt === 'number'
      ? expiresAt > 1e12
        ? expiresAt
        : expiresAt * 1000
      : typeof expiresAt === 'string'
        ? Date.parse(expiresAt)
        : jwtExpiryIso
          ? Date.parse(jwtExpiryIso)
          : expiresIn
            ? nowMs + expiresIn * 1000
            : NaN;

  if (!Number.isFinite(resolvedExpiryMs) || resolvedExpiryMs <= nowMs) {
    throw new ApiClientError({
      code: 'SESSION_EXPIRED',
      message: 'Simulation session payload does not have a valid future expiry.',
      operationId,
      statusCode: 401,
    });
  }

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    ...(tokenType ? { token_type: tokenType } : {}),
    ...(expiresIn !== undefined ? { expires_in: expiresIn } : {}),
    ...(expiresAt !== undefined ? { expires_at: expiresAt } : {}),
    ...(sessionId ? { session_id: sessionId } : {}),
  };
}

export function validateSimulationFirstTimeResponse(
  raw: unknown,
  operationId: string
): SimulationFirstTimeResponse {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'First-time simulation response must be an object.');
  }
  const next = requireNonEmptyString(raw, 'next', operationId, 'SimulationFirstTimeResponse').toUpperCase();
  if (next === 'CREATE_PASSWORD') {
    const setupToken = requireNonEmptyString(
      raw,
      'setupToken',
      operationId,
      'SimulationFirstTimeResponse'
    );
    const expiresAt = optionalIsoTimestamp(
      raw,
      'expiresAt',
      operationId,
      'SimulationFirstTimeResponse'
    );
    const expiresInSeconds = optionalNonNegativeNumber(
      raw,
      'expiresInSeconds',
      operationId,
      'SimulationFirstTimeResponse'
    );
    const caseId = optionalString(raw, 'caseId', operationId, 'SimulationFirstTimeResponse');
    return {
      next: 'CREATE_PASSWORD',
      setupToken,
      ...(expiresAt ? { expiresAt } : {}),
      ...(expiresInSeconds !== undefined ? { expiresInSeconds } : {}),
      ...(caseId && caseId.trim() ? { caseId: caseId.trim() } : {}),
    };
  }
  if (next === 'LOGIN') {
    return { next: 'LOGIN' };
  }
  throwUnexpectedResponse(
    operationId,
    `First-time simulation response has unsupported next step "${next}".`
  );
}

export function validateSimulationSetPasswordResponse(
  raw: unknown,
  operationId: string
): SimulationSetPasswordResponse {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Set-password simulation response must be an object.');
  }
  const next = requireNonEmptyString(
    raw,
    'next',
    operationId,
    'SimulationSetPasswordResponse'
  ).toUpperCase();
  if (next !== 'PROFILE') {
    throwUnexpectedResponse(
      operationId,
      `Set-password simulation response returned unexpected next step "${next}".`
    );
  }
  const session = validateSimulationManagedSessionPayload(raw.session, operationId);
  const caseId = optionalString(raw, 'caseId', operationId, 'SimulationSetPasswordResponse');
  return {
    next: 'PROFILE',
    session,
    ...(caseId && caseId.trim() ? { caseId: caseId.trim() } : {}),
  };
}

export function validateSimulationLoginResponse(
  raw: unknown,
  operationId: string
): SimulationLoginResponse {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Simulation login response must be an object.');
  }
  const nextRaw = optionalString(raw, 'next', operationId, 'SimulationLoginResponse');
  if (nextRaw && nextRaw.trim().toUpperCase() !== 'PROFILE') {
    throwUnexpectedResponse(
      operationId,
      `Simulation login response returned unexpected next step "${nextRaw}".`
    );
  }
  const sessionSource = isPlainObject(raw.session) ? raw.session : raw;
  const session = validateSimulationManagedSessionPayload(sessionSource, operationId);
  const caseId = optionalString(raw, 'caseId', operationId, 'SimulationLoginResponse');
  return {
    ...(nextRaw ? { next: 'PROFILE' as const } : {}),
    session,
    ...(caseId && caseId.trim() ? { caseId: caseId.trim() } : {}),
  };
}

export function validateSimulationForgotPasswordResponse(
  raw: unknown,
  operationId: string
): SimulationForgotPasswordResponse {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Forgot-password simulation response must be an object.');
  }
  const code = optionalString(raw, 'code', operationId, 'SimulationForgotPasswordResponse');
  const message = optionalString(raw, 'message', operationId, 'SimulationForgotPasswordResponse');
  return {
    available: false,
    ...(code ? { code } : {}),
    ...(message ? { message } : {}),
  };
}

export function validateSimulationCaseProfileProjection(
  raw: unknown,
  operationId: string,
  expectedCaseId: string
): SimulationCaseProfileProjection {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Simulation case profile payload must be an object.');
  }
  const caseId = requireNonEmptyString(raw, 'caseId', operationId, 'SimulationCaseProfile');
  if (caseId !== expectedCaseId) {
    throwUnexpectedResponse(
      operationId,
      `Simulation case profile caseId mismatch (expected ${expectedCaseId}, got ${caseId}).`
    );
  }
  const clientRef = requireNonEmptyString(raw, 'clientRef', operationId, 'SimulationCaseProfile');
  const applicationVersionId = requireNonEmptyString(
    raw,
    'applicationVersionId',
    operationId,
    'SimulationCaseProfile'
  );
  const reference = requireNonEmptyString(raw, 'reference', operationId, 'SimulationCaseProfile');
  const status = requireNonEmptyString(raw, 'status', operationId, 'SimulationCaseProfile');
  const officeStage = requireNonEmptyString(
    raw,
    'officeStage',
    operationId,
    'SimulationCaseProfile'
  );
  const allowedActions = Array.isArray(raw.allowedActions)
    ? requireStringArray(raw, 'allowedActions', operationId, 'SimulationCaseProfile')
    : [];

  if (!isPlainObject(raw.personal)) {
    throwUnexpectedResponse(operationId, 'Simulation case profile is missing personal details.');
  }
  const personalRaw = raw.personal;
  const fullNameEn =
    optionalString(personalRaw, 'fullNameEn', operationId, 'SimulationCaseProfile.personal') ??
    optionalString(personalRaw, 'fullName', operationId, 'SimulationCaseProfile.personal');
  const personal = {
    ...(fullNameEn && fullNameEn.trim() ? { fullNameEn: fullNameEn.trim() } : {}),
    ...(optionalString(personalRaw, 'fullNameBn', operationId, 'SimulationCaseProfile.personal')
      ? { fullNameBn: String(personalRaw.fullNameBn).trim() }
      : {}),
    ...(optionalString(personalRaw, 'phone', operationId, 'SimulationCaseProfile.personal')
      ? { phone: String(personalRaw.phone).trim() }
      : {}),
    ...(optionalString(personalRaw, 'passportNumber', operationId, 'SimulationCaseProfile.personal')
      ? { passportNumber: String(personalRaw.passportNumber).trim() }
      : {}),
    ...(optionalString(personalRaw, 'nationality', operationId, 'SimulationCaseProfile.personal')
      ? { nationality: String(personalRaw.nationality).trim() }
      : {}),
    ...(optionalString(personalRaw, 'dateOfBirth', operationId, 'SimulationCaseProfile.personal')
      ? { dateOfBirth: String(personalRaw.dateOfBirth).trim() }
      : {}),
  };

  let submittingCompany: SimulationCaseProfileProjection['submittingCompany'];
  if (raw.submittingCompany !== undefined && raw.submittingCompany !== null) {
    if (!isPlainObject(raw.submittingCompany)) {
      throwUnexpectedResponse(operationId, 'Simulation case profile submittingCompany must be an object.');
    }
    const scName =
      optionalString(raw.submittingCompany, 'name', operationId, 'SimulationCaseProfile.submittingCompany') ??
      optionalString(raw.submittingCompany, 'companyName', operationId, 'SimulationCaseProfile.submittingCompany');
    if (scName && scName.trim()) {
      const reg = optionalString(
        raw.submittingCompany,
        'registrationNumber',
        operationId,
        'SimulationCaseProfile.submittingCompany'
      );
      submittingCompany = {
        name: scName.trim(),
        ...(reg && reg.trim() ? { registrationNumber: reg.trim() } : {}),
      };
    }
  }

  let declaredEmployer: SimulationCaseProfileProjection['declaredEmployer'];
  if (raw.declaredEmployer !== undefined && raw.declaredEmployer !== null) {
    if (!isPlainObject(raw.declaredEmployer)) {
      throwUnexpectedResponse(operationId, 'Simulation case profile declaredEmployer must be an object.');
    }
    const empName =
      optionalString(raw.declaredEmployer, 'name', operationId, 'SimulationCaseProfile.declaredEmployer') ??
      optionalString(raw.declaredEmployer, 'employerName', operationId, 'SimulationCaseProfile.declaredEmployer');
    if (empName && empName.trim()) {
      const city = optionalString(raw.declaredEmployer, 'city', operationId, 'SimulationCaseProfile.declaredEmployer');
      const roleTitle = optionalString(
        raw.declaredEmployer,
        'roleTitle',
        operationId,
        'SimulationCaseProfile.declaredEmployer'
      );
      declaredEmployer = {
        name: empName.trim(),
        ...(city && city.trim() ? { city: city.trim() } : {}),
        ...(roleTitle && roleTitle.trim() ? { roleTitle: roleTitle.trim() } : {}),
      };
    }
  }

  if (!Array.isArray(raw.documents)) {
    throwUnexpectedResponse(operationId, 'Simulation case profile must include a documents array.');
  }
  const documents: SimulationProfileDocument[] = raw.documents.map((item) => {
    if (!isPlainObject(item)) {
      throwUnexpectedResponse(operationId, 'Simulation case profile document entry must be an object.');
    }
    const fileId = requireNonEmptyString(item, 'fileId', operationId, 'SimulationProfileDocument');
    const fieldId = requireNonEmptyString(item, 'fieldId', operationId, 'SimulationProfileDocument');
    const docRef = requireNonEmptyString(item, 'reference', operationId, 'SimulationProfileDocument');
    const result = requireNonEmptyString(item, 'result', operationId, 'SimulationProfileDocument');
    const version = requireFiniteNumber(item, 'version', operationId, 'SimulationProfileDocument');
    const simulatedReference = requireBoolean(
      item,
      'simulatedReference',
      operationId,
      'SimulationProfileDocument'
    );
    return {
      fileId,
      fieldId,
      reference: docRef,
      result,
      version,
      simulatedReference,
    };
  });

  return {
    clientRef,
    caseId,
    applicationVersionId,
    reference,
    personal,
    ...(submittingCompany ? { submittingCompany } : {}),
    ...(declaredEmployer ? { declaredEmployer } : {}),
    documents,
    status,
    officeStage,
    allowedActions,
  };
}
