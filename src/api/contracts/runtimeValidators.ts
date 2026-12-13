import { ApiClientError } from '../client/httpClient';
import { normalizeLanguageCode } from '../../localization/i18next';
import type { TranslationDictionary } from '../../localization/en';
import type {
  AccountType,
  ApplicationStatus,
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
  CompanyRosterCitizen,
  DashboardSummary,
  DocumentSlotCode,
  DocumentUploadStatus,
  NotificationItem,
  PaymentOrder,
  PaymentStatus,
  PublishedWellbeingArticle,
  ReferenceDataset,
  ReportStatus,
  VerificationReport,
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

const VALID_APPLICATION_STATUSES = new Set<ApplicationStatus>([
  'DRAFT',
  'SUBMITTED_PENDING_PAYMENT',
  'PAID_PENDING_ACTIVATION',
  'BD_OFFICE_INTAKE',
  'EVIDENCE_REQUESTED',
  'REOPENED_FOR_CORRECTION',
  'SERBIA_OFFICE_PROCESSING',
  'REPORT_RELEASED',
  'CANCELLED',
]);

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

const VALID_NOTIFICATION_CATEGORIES = new Set<NotificationItem['category']>([
  'APPLICATION',
  'PAYMENT',
  'EVIDENCE',
  'REPORT',
  'ACCOUNT',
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

  const companyId =
    typeof raw.companyId === 'string' && raw.companyId.trim() ? raw.companyId.trim() : undefined;

  // Enforce strict authoritative Individual vs Company ownership isolation (Fix 02)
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

  return {
    userId: raw.userId.trim(),
    clientReference: typeof raw.clientReference === 'string' ? raw.clientReference.trim() : undefined,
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
    companyId,
    companyName:
      rawAccountType === 'COMPANY' && typeof raw.companyName === 'string'
        ? raw.companyName
        : undefined,
    companyRegNumber:
      rawAccountType === 'COMPANY' && typeof raw.companyRegNumber === 'string'
        ? raw.companyRegNumber
        : undefined,
    representativeTitle:
      rawAccountType === 'COMPANY' && typeof raw.representativeTitle === 'string'
        ? raw.representativeTitle
        : undefined,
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
  for (const div of raw.divisions as unknown[]) {
    if (!isPlainObject(div) || typeof div.code !== 'string' || typeof div.nameEn !== 'string') {
      throwUnexpectedResponse(operationId, 'Reference division entry failed validation.');
    }
  }
  for (const slot of raw.documentSlots as unknown[]) {
    if (
      !isPlainObject(slot) ||
      typeof slot.slotCode !== 'string' ||
      !VALID_DOCUMENT_SLOTS.has(slot.slotCode as DocumentSlotCode) ||
      typeof slot.required !== 'boolean' ||
      !Array.isArray(slot.acceptedMimeTypes) ||
      typeof slot.maxSizeMb !== 'number'
    ) {
      throwUnexpectedResponse(operationId, 'Reference document slot failed validation.');
    }
  }
  return raw as unknown as ReferenceDataset;
}

export function validateWellbeingArticles(
  raw: unknown,
  operationId: string
): readonly PublishedWellbeingArticle[] {
  // Support both PublishedWellbeingArticle[] and hosted /help { items, total } contract envelopes
  if (isPlainObject(raw) && Array.isArray(raw.items)) {
    const help = validateHostedHelpResponse(raw, operationId);
    return help.items.map((item) => ({
      articleId: item.contentId,
      category: 'PRE_DEPARTURE',
      updatedAt: new Date().toISOString(),
      titleEn: item.title,
      titleBn: item.title,
      summaryEn: item.summary ?? '',
      summaryBn: item.summary ?? '',
      pointsEn: [],
      pointsBn: [],
    }));
  }
  if (!Array.isArray(raw)) {
    throwUnexpectedResponse(operationId, 'Wellbeing guidance response must be an array or notice collection.');
  }
  for (const item of raw) {
    if (
      !isPlainObject(item) ||
      typeof item.articleId !== 'string' ||
      typeof item.titleEn !== 'string' ||
      typeof item.summaryEn !== 'string' ||
      !Array.isArray(item.pointsEn)
    ) {
      throwUnexpectedResponse(operationId, 'Wellbeing article item failed schema validation.');
    }
  }
  return raw as readonly PublishedWellbeingArticle[];
}

export function validateCompanyRosterCitizen(
  raw: unknown,
  operationId: string
): CompanyRosterCitizen {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Company roster citizen payload must be an object.');
  }
  requireNonEmptyString(raw, 'citizenId', operationId, 'CompanyRosterCitizen');
  requireNonEmptyString(raw, 'companyId', operationId, 'CompanyRosterCitizen');
  requireNonEmptyString(raw, 'fullNameEn', operationId, 'CompanyRosterCitizen');
  requireNonEmptyString(raw, 'passportNumber', operationId, 'CompanyRosterCitizen');
  requireNonEmptyString(raw, 'email', operationId, 'CompanyRosterCitizen');
  if (typeof raw.claimStatus !== 'string' || !VALID_CLAIM_STATUSES.has(raw.claimStatus as ClaimStatus)) {
    throwUnexpectedResponse(operationId, 'CompanyRosterCitizen has invalid claimStatus.');
  }
  requireFiniteNumber(raw, 'activeApplicationCount', operationId, 'CompanyRosterCitizen');
  return raw as unknown as CompanyRosterCitizen;
}

export function validateCompanyRosterList(
  raw: unknown,
  operationId: string
): CompanyRosterCitizen[] {
  const list = isPlainObject(raw) && Array.isArray(raw.items) ? raw.items : raw;
  if (!Array.isArray(list)) {
    throwUnexpectedResponse(operationId, 'Company roster list payload must be an array.');
  }
  return list.map((item) => validateCompanyRosterCitizen(item, operationId));
}

export function validatePaymentOrder(raw: unknown, operationId: string): PaymentOrder {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Payment order payload must be an object.');
  }
  requireNonEmptyString(raw, 'paymentId', operationId, 'PaymentOrder');
  requireNonEmptyString(raw, 'orderReference', operationId, 'PaymentOrder');
  requireNonEmptyString(raw, 'applicationId', operationId, 'PaymentOrder');
  requireFiniteNumber(raw, 'amountBdt', operationId, 'PaymentOrder');
  requireFiniteNumber(raw, 'serviceFeeBdt', operationId, 'PaymentOrder');
  if (raw.currency !== 'BDT') {
    throwUnexpectedResponse(operationId, 'PaymentOrder currency must be BDT.');
  }
  if (typeof raw.status !== 'string' || !VALID_PAYMENT_STATUSES.has(raw.status as PaymentStatus)) {
    throwUnexpectedResponse(operationId, 'PaymentOrder has invalid status.');
  }
  return raw as unknown as PaymentOrder;
}

export function validateVerificationReport(
  raw: unknown,
  operationId: string
): VerificationReport {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Verification report payload must be an object.');
  }
  requireNonEmptyString(raw, 'reportId', operationId, 'VerificationReport');
  requireNonEmptyString(raw, 'applicationId', operationId, 'VerificationReport');
  requireNonEmptyString(raw, 'applicationCode', operationId, 'VerificationReport');
  requireNonEmptyString(raw, 'applicantNameEn', operationId, 'VerificationReport');
  requireFiniteNumber(raw, 'version', operationId, 'VerificationReport');
  if (typeof raw.status !== 'string' || !VALID_REPORT_STATUSES.has(raw.status as ReportStatus)) {
    throwUnexpectedResponse(operationId, 'VerificationReport has invalid status.');
  }
  if (!Array.isArray(raw.findings)) {
    throwUnexpectedResponse(operationId, 'VerificationReport is missing findings array.');
  }
  return raw as unknown as VerificationReport;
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
  const grantExpiresAt = requireNonEmptyString(raw, 'grantExpiresAt', operationId, 'AuthorizedReportDownload');
  if (Number.isNaN(Date.parse(grantExpiresAt))) {
    throwUnexpectedResponse(operationId, 'AuthorizedReportDownload has invalid grantExpiresAt timestamp.');
  }
  if (typeof raw.contentText !== 'string') {
    throwUnexpectedResponse(operationId, 'AuthorizedReportDownload is missing contentText.');
  }
  return {
    report,
    grantExpiresAt,
    contentText: raw.contentText,
  };
}

export function validateAuthorizedDocumentPreview(
  raw: unknown,
  operationId: string
): AuthorizedDocumentPreview {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Authorized document preview payload must be an object.');
  }
  requireNonEmptyString(raw, 'documentId', operationId, 'AuthorizedDocumentPreview');
  requireNonEmptyString(raw, 'applicationId', operationId, 'AuthorizedDocumentPreview');
  requireNonEmptyString(raw, 'fileName', operationId, 'AuthorizedDocumentPreview');
  const grantExpiresAt = requireNonEmptyString(raw, 'grantExpiresAt', operationId, 'AuthorizedDocumentPreview');
  if (Number.isNaN(Date.parse(grantExpiresAt))) {
    throwUnexpectedResponse(operationId, 'AuthorizedDocumentPreview has invalid grantExpiresAt timestamp.');
  }
  if (typeof raw.slotCode !== 'string' || !VALID_DOCUMENT_SLOTS.has(raw.slotCode as DocumentSlotCode)) {
    throwUnexpectedResponse(operationId, 'AuthorizedDocumentPreview has invalid slotCode.');
  }
  if (typeof raw.status !== 'string' || !VALID_DOCUMENT_STATUSES.has(raw.status as DocumentUploadStatus)) {
    throwUnexpectedResponse(operationId, 'AuthorizedDocumentPreview has invalid status.');
  }
  return raw as unknown as AuthorizedDocumentPreview;
}

export function validateCitizenApplication(
  raw: unknown,
  operationId: string
): CitizenApplication {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Citizen application payload must be an object.');
  }
  requireNonEmptyString(raw, 'applicationId', operationId, 'CitizenApplication');
  requireNonEmptyString(raw, 'applicationCode', operationId, 'CitizenApplication');
  requireFiniteNumber(raw, 'revision', operationId, 'CitizenApplication');
  requireNonEmptyString(raw, 'ownerUserId', operationId, 'CitizenApplication');
  if (raw.ownerAccountType !== 'INDIVIDUAL' && raw.ownerAccountType !== 'COMPANY') {
    throwUnexpectedResponse(operationId, 'CitizenApplication has invalid ownerAccountType.');
  }
  if (typeof raw.status !== 'string' || !VALID_APPLICATION_STATUSES.has(raw.status as ApplicationStatus)) {
    throwUnexpectedResponse(operationId, 'CitizenApplication has invalid status.');
  }
  if (typeof raw.paymentStatus !== 'string' || !VALID_PAYMENT_STATUSES.has(raw.paymentStatus as PaymentStatus)) {
    throwUnexpectedResponse(operationId, 'CitizenApplication has invalid paymentStatus.');
  }
  if (typeof raw.citizenClaimStatus !== 'string' || !VALID_CLAIM_STATUSES.has(raw.citizenClaimStatus as ClaimStatus)) {
    throwUnexpectedResponse(operationId, 'CitizenApplication has invalid citizenClaimStatus.');
  }
  if (!isPlainObject(raw.formData)) {
    throwUnexpectedResponse(operationId, 'CitizenApplication is missing formData object.');
  }
  if (!Array.isArray(raw.documents) || !Array.isArray(raw.timeline) || !Array.isArray(raw.evidenceRequests) || !Array.isArray(raw.reports) || !Array.isArray(raw.allowedActions)) {
    throwUnexpectedResponse(operationId, 'CitizenApplication is missing required collection arrays.');
  }
  if (raw.payment !== undefined && raw.payment !== null) {
    validatePaymentOrder(raw.payment, operationId);
  }
  return raw as unknown as CitizenApplication;
}

export function validateCitizenApplicationList(
  raw: unknown,
  operationId: string
): CitizenApplication[] {
  const list = isPlainObject(raw) && Array.isArray(raw.items) ? raw.items : raw;
  if (!Array.isArray(list)) {
    throwUnexpectedResponse(operationId, 'Citizen application list payload must be an array.');
  }
  return list.map((item) => validateCitizenApplication(item, operationId));
}

export function validateNotificationItem(raw: unknown, operationId: string): NotificationItem {
  if (!isPlainObject(raw)) {
    throwUnexpectedResponse(operationId, 'Notification payload must be an object.');
  }
  requireNonEmptyString(raw, 'notificationId', operationId, 'NotificationItem');
  requireNonEmptyString(raw, 'userId', operationId, 'NotificationItem');
  requireNonEmptyString(raw, 'titleEn', operationId, 'NotificationItem');
  requireNonEmptyString(raw, 'bodyEn', operationId, 'NotificationItem');
  if (typeof raw.read !== 'boolean') {
    throwUnexpectedResponse(operationId, 'NotificationItem is missing boolean read flag.');
  }
  if (
    typeof raw.category !== 'string' ||
    !VALID_NOTIFICATION_CATEGORIES.has(raw.category as NotificationItem['category'])
  ) {
    throwUnexpectedResponse(operationId, 'NotificationItem has invalid category.');
  }
  return raw as unknown as NotificationItem;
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
