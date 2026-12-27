import { appConfig } from '../../app/configuration/env';
import {
  isValidClaimOrClientReference,
  isValidSimulationLoginCode,
  normalizeBangladeshPhone,
  normalizeSimulationLoginCode,
  validateSimulationPasswordPolicy,
} from '../../app/configuration/sessionRules';
import { computeFileSha256Hex } from '../../utilities/crypto';
import { createIdempotencyKey } from '../../utilities/format';
import { selectLocalizedText, isSerbianMissingBackendTranslation } from '../../utilities/localizeRecord';
import { isValidPassport } from '../../utilities/validation';
import {
  assertSafeRemoteRequestOrigin,
  detectSessionInvalidationFromError,
  executeRemoteHttpRequest,
  normalizeApiErrorEnvelope,
  notifySessionInvalidated,
  subscribeToSessionInvalidation,
  unwrapApiResponseEnvelope,
  ApiClientError,
} from '../client/httpClient';
import { managedAuthClient } from '../client/managedAuthClient';
import {
  CITIZEN_API_OPERATIONS,
  SIMULATION_BACKEND_CONTRACTS,
  type ApiOperationContract,
} from '../contracts/operations';
import {
  CANONICAL_DRAFT_FORM_SECTIONS,
  buildCanonicalA02DraftBody,
  buildDraftFormDataFromRosterPayload,
  clearStableDraftRequestKey,
  getOrCreateStableDraftRequestKey,
  isCanonicalDraftSectionId,
  resolvePublishedNoticeVersion,
  serializeCanonicalFM08Fields,
} from '../contracts/canonicalFieldMapper';
import {
  extractPublishedNoticeDescriptors,
  isApprovedBinaryTransferUrl,
  validateAuthClaimRecoveryResponse,
  validateAuthRecoveryConfirmResponse,
  validateAuthRecoveryRequestResponse,
  validateAuthRegisterResponse,
  validateAuthResendVerificationResponse,
  validateAuthSession,
  validateHostedAccountPreferences,
  confirmHostedPreferenceWrite,
  validateAuthorizedDocumentPreview,
  validateAuthorizedReportDownload,
  validateCaseRequestsList,
  validateCitizenApplication,
  validateClaimActivationAccountView,
  validateClaimActivationResponse,
  validateCompanyCitizenCreateResponse,
  validateCompanyCitizenDetailResponse,
  validateCompanyCitizenPage,
  validateDashboardSummary,
  validateEvidenceRequestResponseView,
  validateFileGrantDescriptor,
  validateHostedCaseIndexPage,
  validateHostedFileGrant,
  validateHostedPaymentReceipt,
  validateHostedHelpResponse,
  validateHostedNoticePage,
  validateNoticeReadConfirmation,
  validatePaymentOrder,
  validatePaymentOrderStatus,
  validateReferenceDataset,
  validateHostedReferencePage,
  mergeHostedReferenceLocales,
  type HostedReferenceOption,
  type HostedReferencePage,
  validateReleasedReportProjection,
  validateSimulationCaseProfileProjection,
  validateSimulationFirstTimeResponse,
  validateSimulationForgotPasswordResponse,
  validateSimulationLoginResponse,
  validateSimulationSetPasswordResponse,
  validateUploadBytesReceipt,
  validateUploadStageDescriptor,
  validateRequestResponseUploadStageDescriptor,
  validateRequestResponseUploadAttachmentView,
  validateVerificationReportList,
  validateVoidResponse,
  validateWellbeingArticles,
} from '../contracts/runtimeValidators';
import {
  AUTHORITY_NOTICE_VERSION,
  CONSENT_NOTICE_VERSION,
  type AccountType,
  type ApplicationFormData,
  type ApplicationListQuery,
  type AuthClaimRecoveryRequest,
  type AuthClaimRecoveryResponse,
  type AuthLoginPayload,
  type AuthRecoveryConfirmResponse,
  type AuthRecoveryRequestResponse,
  type AuthResendVerificationResponse,
  type AuthSession,
  type AuthSimulationCodeLoginPayload,
  type AuthUserProfile,
  type HostedAccountPreferences,
  type AuthorizedDocumentPreview,
  type AuthorizedReportDownload,
  type CitizenApplication,
  type ClaimActivationResult,
  type CompanyCitizenCreateResponse,
  type CompanyCitizenDetailResponse,
  type CompanyCitizenPage,
  type CompanyCitizensListQuery,
  type CompanyRosterCitizen,
  type CompanyRosterCitizenCreatePayload,
  type CompanyRosterCitizenUpdatePayload,
  type ContactRoutePreference,
  type DashboardSummary,
  type DocumentSlotCode,
  type DocumentSlotDefinition,
  type DocumentUploadPayload,
  type DraftFormSectionId,
  type EvidenceRequestItem,
  type EvidenceRequestResponseView,
  type EvidenceResponseOptions,
  type LanguageCode,
  type PortalNotification,
  type PaymentOrder,
  type PaymentReceipt,
  type PaymentOrderCreateOptions,
  type PaymentOrderStatusSnapshot,
  type PublishedNoticeDescriptor,
  type PublishedWellbeingArticle,
  type ReferenceDataset,
  type ReferenceGeoDistrict,
  type ReferenceGeoDivision,
  type ReferenceOption,
  type ReferenceSetQuery,
  type ReferenceSetResponse,
  type ReleasedReportProjection,
  type SimulatedPaymentOptions,
  type SimulationCaseProfileProjection,
  type SimulationFirstTimeRequest,
  type SimulationFirstTimeResponse,
  type SimulationForgotPasswordResponse,
  type SimulationLoginRequest,
  type SimulationLoginResponse,
  type SimulationSetPasswordRequest,
  type SimulationSetPasswordResponse,
  type UploadStageDescriptor,
  type RequestResponseUploadStageDescriptor,
  type RequestResponseUploadAttachment,
  type UploadAttachmentView,
  type VerificationReport,
} from '../contracts/types';
import { devSandboxServer } from '../devSandbox/sandboxServer';

declare const __OWBD_DEV_SESSION_BRIDGE__: boolean | undefined;

const DEV_BRIDGE_ACTIVE =
  typeof __OWBD_DEV_SESSION_BRIDGE__ !== 'undefined' && __OWBD_DEV_SESSION_BRIDGE__;

const SANDBOX_ENABLED =
  (typeof __OWBD_DEV_SESSION_BRIDGE__ === 'undefined' || __OWBD_DEV_SESSION_BRIDGE__) &&
  appConfig.useDevSandbox;

function isSupabaseEdgeApiBaseUrl(url: string): boolean {
  return /\.supabase\.co(\/|$)/i.test(url);
}

/**
 * Strictly in-memory mapping from active bearer token to authoritative Citizen workspace context
 * (`INDIVIDUAL` | `COMPANY`), derived exclusively from verified session/A78 responses.
 */
const sessionAccountContextRegistry = new Map<string, AccountType>();

export function registerSessionAccountContext(
  session: Pick<AuthSession, 'accessToken' | 'accountContext' | 'user'> | null | undefined
): void {
  if (!session?.accessToken) return;
  const ctx = session.accountContext ?? session.user?.accountType;
  if (ctx === 'INDIVIDUAL' || ctx === 'COMPANY') {
    sessionAccountContextRegistry.set(session.accessToken, ctx);
  }
}

export function getRegisteredSessionAccountContext(
  accessToken: string | null | undefined
): AccountType | undefined {
  if (!accessToken) return undefined;
  return sessionAccountContextRegistry.get(accessToken);
}

export function clearSessionAccountContext(accessToken?: string | null): void {
  if (accessToken) {
    sessionAccountContextRegistry.delete(accessToken);
    return;
  }
  sessionAccountContextRegistry.clear();
}

subscribeToSessionInvalidation(() => {
  sessionAccountContextRegistry.clear();
});

async function simulateLatency(signal?: AbortSignal): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, 65);
    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new DOMException('Request aborted', 'AbortError'));
        },
        { once: true }
      );
    }
  });
}

async function runSandboxOperation<T>(
  contract: ApiOperationContract,
  fn: () => T,
  signal?: AbortSignal
): Promise<T> {
  await simulateLatency(signal);
  try {
    return fn();
  } catch (err) {
    if (err instanceof ApiClientError) {
      const reason = detectSessionInvalidationFromError(contract, err.shape);
      if (reason) {
        notifySessionInvalidated(reason);
      }
    }
    throw err;
  }
}

async function persistSandboxHttpOnlyCookie(session: AuthSession): Promise<void> {
  if (!DEV_BRIDGE_ACTIVE || !appConfig.useDevSandbox || typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    await fetch('/__dev_sandbox/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        sessionId: session.sessionId,
        accessToken: session.accessToken,
        expiresAt: session.expiresAt,
        ...(session.authMode ? { authMode: session.authMode } : {}),
        ...(session.authTransport ? { authTransport: session.authTransport } : {}),
        user: session.user,
      }),
    });
  } catch {
    // Non-browser / unit test environment without Vite middleware
  }
}

async function clearSandboxHttpOnlyCookie(): Promise<void> {
  if (!DEV_BRIDGE_ACTIVE || !appConfig.useDevSandbox || typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    await fetch('/__dev_sandbox/session', {
      method: 'DELETE',
      credentials: 'include',
    });
  } catch {
    // Non-browser / unit test environment without Vite middleware
  }
}

async function readSandboxHttpOnlyCookie(signal?: AbortSignal): Promise<AuthSession | null> {
  if (!DEV_BRIDGE_ACTIVE || !appConfig.useDevSandbox || typeof window === 'undefined' || typeof fetch !== 'function') return null;
  try {
    const res = await fetch('/__dev_sandbox/session', {
      method: 'GET',
      credentials: 'include',
      signal,
    });
    if (!res.ok) {
      if (res.status === 403) {
        throw new ApiClientError({
          code: 'SESSION_REVOKED',
          message: 'Your session was revoked. Please sign in again.',
          operationId: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId,
          statusCode: 403,
        });
      }
      return null;
    }
    const payload = (await res.json()) as {
      authenticated?: boolean;
      reason?: 'REVOKED' | 'EXPIRED';
      session?: AuthSession | null;
    };
    if (!payload?.authenticated || !payload.session) {
      if (payload?.reason === 'REVOKED') {
        throw new ApiClientError({
          code: 'SESSION_REVOKED',
          message: 'Your session was revoked. Please sign in again.',
          operationId: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId,
          statusCode: 403,
        });
      }
      if (payload?.reason === 'EXPIRED') {
        throw new ApiClientError({
          code: 'SESSION_EXPIRED',
          message: 'Your session has expired. Please sign in again.',
          operationId: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId,
          statusCode: 401,
        });
      }
      return null;
    }
    devSandboxServer.restoreSessionRecord(payload.session);
    return payload.session;
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    if (
      (error instanceof DOMException && error.name === 'AbortError') ||
      (error instanceof Error && error.name === 'AbortError')
    ) {
      throw error;
    }
    return null;
  }
}

export function composeDashboardSummaryFromApplications(
  applications: readonly CitizenApplication[],
  roster: readonly CompanyRosterCitizen[] | undefined,
  operationId: string
): DashboardSummary {
  let activeCount = 0;
  let draftCount = 0;
  let pendingPaymentCount = 0;
  let evidenceRequiredCount = 0;
  let releasedReportCount = 0;

  for (const app of applications) {
    if (app.status === 'DRAFT') {
      draftCount += 1;
    }
    if (app.status === 'SUBMITTED_PENDING_PAYMENT') {
      pendingPaymentCount += 1;
    }
    if (app.status === 'EVIDENCE_REQUESTED' || app.status === 'REOPENED_FOR_CORRECTION') {
      evidenceRequiredCount += 1;
    }
    if (app.status === 'REPORT_RELEASED') {
      releasedReportCount += 1;
    }
    if (app.status !== 'CANCELLED' && app.status !== 'REPORT_RELEASED') {
      activeCount += 1;
    }
  }

  const candidate: DashboardSummary = {
    totalApplications: applications.length,
    activeCount,
    draftCount,
    pendingPaymentCount,
    evidenceRequiredCount,
    releasedReportCount,
    ...(roster !== undefined
      ? {
          rosterCitizenCount: roster.length,
          claimedCitizenCount: roster.filter((c) => c.claimStatus === 'CLAIMED').length,
        }
      : {}),
  };

  return validateDashboardSummary(candidate, operationId);
}

export function mapReleasedProjectionToVerificationReport(
  projection: ReleasedReportProjection,
  app?: CitizenApplication
): VerificationReport {
  const summaryEn =
    projection.explanationEn?.trim() || projection.outcome?.trim() || projection.reportReference;
  const summaryBn = projection.explanationBn?.trim() || summaryEn;
  const applicantNameEn = app?.formData.fm02.fm02_full_name_en?.trim() || projection.reportReference;
  const applicantNameBn = app?.formData.fm02.fm02_full_name_bn?.trim() || applicantNameEn;

  return {
    reportId: projection.reportId,
    applicationId: projection.applicationId,
    applicationCode: app?.applicationCode ?? projection.reportReference,
    applicantNameEn,
    applicantNameBn,
    version: projection.version,
    status: projection.status,
    issuedAt: projection.releasedAt,
    officeOrigin: 'SERBIA_OFFICE',
    verificationSummaryEn: summaryEn,
    verificationSummaryBn: summaryBn,
    ...(projection.explanationSr ? { verificationSummarySr: projection.explanationSr } : {}),
    findings: [],
    ...(projection.withdrawalReason
      ? {
          withdrawalNoticeEn: projection.withdrawalReason,
          withdrawalNoticeBn: projection.withdrawalReason,
          withdrawalNoticeSr: projection.withdrawalReason,
        }
      : {}),
    downloadToken: projection.fileId ?? projection.reportId,
    ...(projection.fileId ? { fileId: projection.fileId } : {}),
  };
}

const CANONICAL_FM06_DOCUMENT_SLOTS: readonly DocumentSlotDefinition[] = [
  { slotCode: 'DOC_PASSPORT_BIO', required: true, acceptedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'], maxSizeMb: 5 },
  { slotCode: 'DOC_NID', required: true, acceptedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'], maxSizeMb: 5 },
  { slotCode: 'DOC_PHOTO', required: true, acceptedMimeTypes: ['image/jpeg', 'image/png'], maxSizeMb: 2 },
  { slotCode: 'DOC_JOB_OFFER', required: true, acceptedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'], maxSizeMb: 5 },
  { slotCode: 'DOC_POLICE_CLEARANCE', required: true, acceptedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'], maxSizeMb: 5 },
  { slotCode: 'DOC_TRADE_CERT', required: false, acceptedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'], maxSizeMb: 5 },
  { slotCode: 'DOC_POA', required: false, acceptedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'], maxSizeMb: 5 },
  { slotCode: 'DOC_SUPPORTING', required: false, acceptedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'], maxSizeMb: 5 },
];

async function fetchHostedReferenceOptionsRaw(
  set: string,
  parentId: string | undefined,
  signal: AbortSignal | undefined,
  options?: { baseUrlOverride?: string }
): Promise<{ en: HostedReferenceOption[]; bn: HostedReferenceOption[] }> {
  const scopedSetContract: ApiOperationContract = {
    ...CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
    path: '/reference/:set',
    authoritativePath: '/reference/:set',
    authRequired: false,
    authMechanism: 'NONE',
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiredPermissions: [],
  };
  const invalid = () =>
    new ApiClientError({
      code: 'UNEXPECTED_RESPONSE',
      operationId: scopedSetContract.operationId,
      statusCode: 502,
      message: 'A62 returned an inconsistent catalog snapshot.',
    });
  const read = async (language: 'EN' | 'BN', version?: string): Promise<HostedReferenceOption[]> => {
    let cursor: string | undefined;
    let total: number | undefined;
    let snapshotVersion = version;
    const seenCodes = new Set<string>();
    const seenCursors = new Set<string>();
    const items: HostedReferenceOption[] = [];
    do {
      // Do not attach a bearer token to these specifically public reference sets.
      const page: HostedReferencePage = await executeRemoteHttpRequest<HostedReferencePage>({
        contract: scopedSetContract,
        baseUrlOverride: options?.baseUrlOverride,
        pathParams: { set },
        query: { locale: language, parent: parentId, limit: '50', cursor, version },
        signal,
        responseValidator: validateHostedReferencePage,
      });
      total ??= page.total;
      if (total !== page.total) throw invalid();
      for (const item of page.items) {
        snapshotVersion ??= item.version;
        if (
          item.set !== set ||
          item.version !== snapshotVersion ||
          seenCodes.has(item.code) ||
          (parentId && item.parentCode !== parentId)
        ) {
          throw invalid();
        }
        seenCodes.add(item.code);
        items.push(item);
      }
      cursor = page.nextCursor;
      if (
        items.length > total ||
        (!cursor && items.length !== total) ||
        (cursor && (items.length >= total || seenCursors.has(cursor)))
      ) {
        throw invalid();
      }
      if (cursor) seenCursors.add(cursor);
    } while (cursor);
    return items;
  };
  const en = await read('EN');
  const bn = await read('BN', en[0]?.version);
  return { en, bn };
}

function buildEvidenceResponseViewFromApplication(
  app: CitizenApplication,
  expectedApplicationId: string,
  expectedRequestId: string,
  operationId: string
): EvidenceRequestResponseView {
  const matched = app.evidenceRequests.find((request) => request.requestId === expectedRequestId);
  const responseVersion = matched?.version ?? matched?.revision;
  if (
    app.applicationId !== expectedApplicationId ||
    !matched ||
    matched.applicationId !== expectedApplicationId ||
    matched.status === 'OPEN' ||
    typeof responseVersion !== 'number' ||
    !Number.isSafeInteger(responseVersion) ||
    responseVersion < 1
  ) {
    throw new ApiClientError({
      code: 'UNEXPECTED_RESPONSE',
      message: 'A27 response does not confirm the submitted state of the requested evidence request.',
      operationId,
      statusCode: 502,
    });
  }

  return {
    requestId: matched.requestId,
    applicationId: matched.applicationId,
    status: matched.status,
    version: responseVersion,
    ...(matched.respondedAt !== undefined ? { respondedAt: matched.respondedAt } : {}),
    ...(matched.applicantResponseNote !== undefined
      ? { applicantResponseNote: matched.applicantResponseNote }
      : {}),
    updatedCase: app,
  };
}

function createHostedBlobUrl(blob: Blob, operationId: string): string {
  if (typeof URL.createObjectURL !== 'function') throw new ApiClientError({
    code: 'UNAVAILABLE', message: 'Secure file viewing is unavailable in this browser.', operationId, statusCode: 503,
  });
  return URL.createObjectURL(blob);
}

async function fetchHostedFile(
  accessToken: string | null, fileId: string, purpose: 'INTAKE' | 'REPORT',
  signal?: AbortSignal, options?: { baseUrlOverride?: string }
): Promise<{ blob: Blob; filename: string; mimeType: string; expiresAt: string }> {
  const contract = CITIZEN_API_OPERATIONS.DOC_GET_AUTHORIZED_PREVIEW;
  const operationId = contract.operationId;
  const base = (options?.baseUrlOverride ?? appConfig.apiBaseUrl).trim().replace(/\/+$/, '');
  const grant = await executeRemoteHttpRequest({
    contract, baseUrlOverride: options?.baseUrlOverride, accessToken,
    accountContext: getRegisteredSessionAccountContext(accessToken), pathParams: { fileId },
    body: { purpose, requestKey: createIdempotencyKey('file-grant') }, signal,
    responseValidator: (raw, opId) => validateHostedFileGrant(raw, opId, fileId, base),
  });
  assertSafeRemoteRequestOrigin(grant.url, { authRequired: true, hasBearerToken: Boolean(accessToken), operationId });
  const headers: Record<string, string> = { Accept: grant.mimeType, 'x-client-info': 'owbd-citizen/' + appConfig.appVersion };
  if (accessToken) headers.Authorization = 'Bearer ' + accessToken;
  if (appConfig.supabaseAnonKey) headers.apikey = appConfig.supabaseAnonKey;
  const context = getRegisteredSessionAccountContext(accessToken);
  if (context) headers['x-owbd-context'] = context;
  const response = await fetch(grant.url, { method: 'GET', headers, credentials: 'omit', redirect: 'error', signal });
  if (!response.ok) {
    let raw: unknown = {};
    try { raw = await response.json(); } catch { /* Non-JSON error response. */ }
    const error = normalizeApiErrorEnvelope(raw, response.status, operationId);
    const reason = detectSessionInvalidationFromError(contract, error);
    if (reason) notifySessionInvalidated(reason);
    throw new ApiClientError(error);
  }
  const blob = await response.blob();
  if (!blob.size || blob.size > 10 * 1024 * 1024 || (blob.type && blob.type.split(';')[0] !== grant.mimeType)) {
    throw new ApiClientError({ code: 'UNEXPECTED_RESPONSE', message: 'A71 returned an invalid file.', operationId, statusCode: 502 });
  }
  return { blob: blob.type === grant.mimeType ? blob : new Blob([blob], { type: grant.mimeType }),
    filename: grant.filename, mimeType: grant.mimeType, expiresAt: grant.expiresAt };
}

export const citizenApi = {
  async getReferenceDatasets(
    signal?: AbortSignal,
    locale?: LanguageCode,
    _accessToken?: string | null,
    options?: { baseUrlOverride?: string }
  ): Promise<ReferenceDataset> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
        () => devSandboxServer.getReferenceDatasets(),
        signal
      );
    }
    const opId = CITIZEN_API_OPERATIONS.REF_GET_DATASETS.operationId;
    const [divRaw, distRaw, natRaw] = await Promise.all([
      fetchHostedReferenceOptionsRaw('project_division', undefined, signal, options),
      fetchHostedReferenceOptionsRaw('project_district', undefined, signal, options),
      fetchHostedReferenceOptionsRaw('project_country', undefined, signal, options),
    ]);
    const mergedDivisions = mergeHostedReferenceLocales(divRaw.en, divRaw.bn, opId);
    const mergedDistricts = mergeHostedReferenceLocales(distRaw.en, distRaw.bn, opId);
    const districtParents = new Map(distRaw.en.map((row) => [row.code, row.parentCode]));
    const nationalities: ReferenceOption[] = mergeHostedReferenceLocales(natRaw.en, natRaw.bn, opId);

    const divisions: ReferenceGeoDivision[] = mergedDivisions.map((d) => ({
      code: d.code,
      nameEn: d.labelEn,
      nameBn: d.labelBn,
    }));
    const districts: ReferenceGeoDistrict[] = mergedDistricts.map((d) => ({
      code: d.code,
      divisionCode: districtParents.get(d.code) ?? '',
      nameEn: d.labelEn,
      nameBn: d.labelBn,
    }));

    // Trades and Serbia employer cities remain unpublished on A62: return empty arrays
    // (never fabricate fallback options) so FM05 renders its explicit localized unavailable state.
    return validateReferenceDataset(
      {
        divisions,
        districts,
        upazilas: [],
        nationalities,
        trades: [],
        serbiaCities: [],
        documentSlots: CANONICAL_FM06_DOCUMENT_SLOTS,
      },
      opId
    );
  },

  async getReferenceSet(
    query: ReferenceSetQuery,
    accessToken?: string | null,
    signal?: AbortSignal,
    options?: { baseUrlOverride?: string }
  ): Promise<ReferenceSetResponse> {
    const locale = query.locale ?? 'en';
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
        () => devSandboxServer.getReferenceSet(accessToken, query.set, query.parentId, locale),
        signal
      );
    }
    // Live-verified public A62 catalog names on owbd-api-candidate v20; never invent unverified catalog names.
    const supported: Partial<Record<ReferenceSetQuery['set'], string>> = {
      divisions: 'project_division',
      districts: 'project_district',
      nationalities: 'project_country',
      paymentChannels: 'payment_channel',
      paymentMethods: 'payment_method',
    };
    const set = supported[query.set];
    const scopedSetContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
      path: '/reference/:set',
      authoritativePath: '/reference/:set',
      authRequired: false,
      authMechanism: 'NONE',
      authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
      requiredPermissions: [],
    };
    const invalid = () =>
      new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        operationId: scopedSetContract.operationId,
        statusCode: 502,
        message: 'A62 returned an inconsistent catalog snapshot.',
      });
    if (!set) {
      throw new ApiClientError({
        code: 'UNAVAILABLE',
        operationId: scopedSetContract.operationId,
        statusCode: 503,
        message: 'No authoritative reference catalog mapping is available for this set.',
      });
    }
    const { en, bn } = await fetchHostedReferenceOptionsRaw(set, query.parentId, signal, options);
    return {
      set: query.set,
      parentId: query.parentId,
      locale,
      items: mergeHostedReferenceLocales(en, bn, scopedSetContract.operationId),
    };
  },

  async getWellbeingContent(
    signal?: AbortSignal,
    locale?: LanguageCode,
    options?: { baseUrlOverride?: string }
  ): Promise<readonly PublishedWellbeingArticle[]> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
        () => devSandboxServer.getWellbeingArticles(),
        signal
      );
    }
    return executeRemoteHttpRequest<readonly PublishedWellbeingArticle[]>({
      contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
      baseUrlOverride: options?.baseUrlOverride,
      query: { locale: locale === 'bn' ? 'BN' : 'EN' },
      signal,
      responseValidator: validateWellbeingArticles,
    });
  },

  /**
   * Resolves live published legal NOTICE descriptors (consent & company authority versions)
   * directly from GET /help?locale=EN|BN so finalize (A08) and company onboarding (OW13-A04)
   * never assume hardcoded notice versions remotely.
   */
  async getPublishedNotices(
    signal?: AbortSignal,
    locale?: LanguageCode,
    options?: { baseUrlOverride?: string }
  ): Promise<readonly PublishedNoticeDescriptor[]> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return [
        {
          contentId: 'sandbox-consent-notice',
          title: 'Application consent declaration',
          category: 'NOTICE',
          status: 'PUBLISHED',
          locale: locale === 'bn' ? 'BN' : 'EN',
          version: CONSENT_NOTICE_VERSION,
          versionToken: CONSENT_NOTICE_VERSION,
        },
        {
          contentId: 'sandbox-authority-notice',
          title: 'Citizen representation authority acknowledgement',
          category: 'NOTICE',
          status: 'PUBLISHED',
          locale: locale === 'bn' ? 'BN' : 'EN',
          version: AUTHORITY_NOTICE_VERSION,
          versionToken: AUTHORITY_NOTICE_VERSION,
        },
      ];
    }
    const helpPage = await executeRemoteHttpRequest({
      contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
      baseUrlOverride: options?.baseUrlOverride,
      query: { locale: locale === 'bn' ? 'BN' : 'EN' },
      signal,
      responseValidator: validateHostedHelpResponse,
    });
    return extractPublishedNoticeDescriptors(helpPage.items);
  },

  async resolvePublishedNoticeVersion(
    kind: 'CONSENT' | 'AUTHORITY',
    signal?: AbortSignal,
    locale?: LanguageCode,
    options?: { baseUrlOverride?: string }
  ): Promise<PublishedNoticeDescriptor | null> {
    const notices = await citizenApi.getPublishedNotices(signal, locale, options);
    return resolvePublishedNoticeVersion(notices, kind);
  },

  async login(payload: AuthLoginPayload): Promise<AuthSession> {
    const identifier = (payload.identifier || payload.email || '').trim();
    if (SANDBOX_ENABLED) {
      const session = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_LOGIN,
        () => devSandboxServer.login(identifier, payload.password)
      );
      registerSessionAccountContext(session);
      await persistSandboxHttpOnlyCookie(session);
      return session;
    }
    // When direct Supabase Managed Auth is configured (or apiBaseUrl points to Supabase Edge Functions
    // where /auth/v1/token does not exist), route through managedAuthClient cleanly.
    if (
      appConfig.managedAuthReady &&
      (!appConfig.apiBaseUrl ||
        isSupabaseEdgeApiBaseUrl(appConfig.apiBaseUrl) ||
        identifier.includes('@') ||
        /^(\+880|0)1[3-9]\d{8}$/.test(identifier))
    ) {
      const session = await managedAuthClient.signInWithPassword(identifier, payload.password);
      registerSessionAccountContext(session);
      return session;
    }
    const session = await executeRemoteHttpRequest<AuthSession>({
      contract: CITIZEN_API_OPERATIONS.AUTH_LOGIN,
      body: {
        identifier,
        ...(identifier.includes('@') ? { email: identifier } : {}),
        password: payload.password,
      },
      responseValidator: validateAuthSession,
    });
    registerSessionAccountContext(session);
    return session;
  },

  async loginWithSimulationCode(
    payload: AuthSimulationCodeLoginPayload,
    options?: { baseUrlOverride?: string }
  ): Promise<AuthSession> {
    const code = (payload.loginCode ?? '').trim();
    const contract = SIMULATION_BACKEND_CONTRACTS.AUTH_SIMULATION_CODE_LOGIN;
    if (!isValidSimulationLoginCode(code)) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid 6-digit login code.',
        operationId: contract.operationId,
        statusCode: 400,
        fieldErrors: { loginCode: 'validation.simulationCodeFormat' },
      });
    }
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      const session = await runSandboxOperation(
        contract,
        () => devSandboxServer.loginWithSimulationCode(code)
      );
      registerSessionAccountContext(session);
      await persistSandboxHttpOnlyCookie(session);
      return session;
    }
    const exchange = await executeRemoteHttpRequest<{ accessToken: string; refreshToken: string }>({
      contract,
      baseUrlOverride: options?.baseUrlOverride,
      body: { loginCode: code },
      responseValidator: (raw, operationId) => {
        const session = (raw as { session?: { access_token?: unknown; refresh_token?: unknown } } | null)?.session;
        if (!session || typeof session.access_token !== 'string' || !session.access_token ||
            typeof session.refresh_token !== 'string' || !session.refresh_token) {
          throw new ApiClientError({ code: 'UNEXPECTED_RESPONSE', message: 'Invalid simulation session exchange.',
            operationId, statusCode: 502 });
        }
        return { accessToken: session.access_token, refreshToken: session.refresh_token };
      },
    });
    // Reuse managed Auth /user and A78 projection; never trust browser-local
    // identities or derive permissions from the six-digit code.
    let session: AuthSession | null;
    try {
      session = await managedAuthClient.getSession(exchange.accessToken);
      if (!session || session.user.accountType !== 'INDIVIDUAL' || !session.user.accountActivated) {
        throw new ApiClientError({ code: 'UNAUTHORIZED', message: 'Ineligible Citizen simulation account.',
          operationId: contract.operationId, statusCode: 401 });
      }
    } catch (error) {
      await managedAuthClient.logout(exchange.accessToken).catch(() => undefined);
      throw error;
    }
    const taggedSession: AuthSession = {
      ...session,
      refreshToken: exchange.refreshToken,
      authMode: 'SIMULATION_CODE',
    };
    registerSessionAccountContext(taggedSession);
    return taggedSession;
  },

  async simulationFirstTime(
    payload: SimulationFirstTimeRequest,
    options?: {
      baseUrlOverride?: string;
      allowCandidateSimulation?: boolean;
      signal?: AbortSignal;
    }
  ): Promise<SimulationFirstTimeResponse> {
    const contract = SIMULATION_BACKEND_CONTRACTS.SIM_FIRST_TIME;
    const normalizedPhone = normalizeBangladeshPhone(payload.phone ?? '');
    const normalizedCode = normalizeSimulationLoginCode(payload.code ?? '');
    if (!normalizedPhone) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid Bangladesh mobile number.',
        operationId: contract.operationId,
        statusCode: 422,
        fieldErrors: { phone: 'validation.phoneFormat' },
      });
    }
    if (!isValidSimulationLoginCode(normalizedCode)) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid 6-digit login code.',
        operationId: contract.operationId,
        statusCode: 422,
        fieldErrors: { code: 'validation.simulationCodeFormat' },
      });
    }
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        contract,
        () => devSandboxServer.simulationFirstTime(normalizedPhone, normalizedCode),
        options?.signal
      );
    }
    return executeRemoteHttpRequest<SimulationFirstTimeResponse>({
      contract,
      baseUrlOverride: options?.baseUrlOverride,
      allowCandidateSimulation: options?.allowCandidateSimulation,
      body: { phone: normalizedPhone, code: normalizedCode },
      signal: options?.signal,
      responseValidator: validateSimulationFirstTimeResponse,
    });
  },

  async simulationSetPassword(
    payload: SimulationSetPasswordRequest,
    options?: {
      phone?: string;
      caseId?: string;
      baseUrlOverride?: string;
      allowCandidateSimulation?: boolean;
      signal?: AbortSignal;
      fetchImpl?: typeof fetch;
    }
  ): Promise<{ response: SimulationSetPasswordResponse; session: AuthSession }> {
    const contract = SIMULATION_BACKEND_CONTRACTS.SIM_SET_PASSWORD;
    const setupToken = (payload.setupToken ?? '').trim();
    if (!setupToken) {
      throw new ApiClientError({
        code: 'UNAVAILABLE',
        message: 'Password setup session has expired. Verify your phone number and login code again.',
        operationId: contract.operationId,
        statusCode: 401,
      });
    }
    const policy = validateSimulationPasswordPolicy(payload.password, payload.confirmPassword);
    if (!policy.valid) {
      throw new ApiClientError({
        code: policy.code ?? 'PASSWORD_POLICY',
        message:
          policy.code === 'PASSWORD_MISMATCH'
            ? 'Passwords do not match.'
            : 'Password must be 8 characters to 72 UTF-8 bytes with no control characters.',
        operationId: contract.operationId,
        statusCode: 422,
        fieldErrors:
          policy.code === 'PASSWORD_MISMATCH'
            ? { confirmPassword: 'validation.passwordMismatch' }
            : { password: 'validation.simulationPasswordPolicy' },
      });
    }
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      const result = await runSandboxOperation(
        contract,
        () =>
          devSandboxServer.simulationSetPassword({
            setupToken,
            password: payload.password,
            confirmPassword: payload.confirmPassword,
          }),
        options?.signal
      );
      registerSessionAccountContext(result.session);
      await persistSandboxHttpOnlyCookie(result.session);
      return result;
    }
    const response = await executeRemoteHttpRequest<SimulationSetPasswordResponse>({
      contract,
      baseUrlOverride: options?.baseUrlOverride,
      allowCandidateSimulation: options?.allowCandidateSimulation,
      body: {
        setupToken,
        password: payload.password,
        confirmPassword: payload.confirmPassword,
      },
      signal: options?.signal,
      responseValidator: validateSimulationSetPasswordResponse,
    });
    const session = await managedAuthClient.establishSessionFromSimulationTokens(response.session, {
      caseId: response.caseId ?? options?.caseId,
      phone: options?.phone,
      operationId: contract.operationId,
      baseUrlOverride: options?.baseUrlOverride,
      allowCandidateSimulation: options?.allowCandidateSimulation,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    });
    registerSessionAccountContext(session);
    return { response, session };
  },

  async simulationLogin(
    payload: SimulationLoginRequest,
    options?: {
      baseUrlOverride?: string;
      allowCandidateSimulation?: boolean;
      signal?: AbortSignal;
      fetchImpl?: typeof fetch;
    }
  ): Promise<{ response: SimulationLoginResponse; session: AuthSession }> {
    const contract = SIMULATION_BACKEND_CONTRACTS.SIM_LOGIN;
    const normalizedPhone = normalizeBangladeshPhone(payload.phone ?? '');
    if (!normalizedPhone) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid Bangladesh mobile number.',
        operationId: contract.operationId,
        statusCode: 422,
        fieldErrors: { phone: 'validation.phoneFormat' },
      });
    }
    if (!payload.password || !payload.password.trim()) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Enter your password.',
        operationId: contract.operationId,
        statusCode: 422,
        fieldErrors: { password: 'validation.required' },
      });
    }
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      const result = await runSandboxOperation(
        contract,
        () =>
          devSandboxServer.simulationLogin({
            phone: normalizedPhone,
            password: payload.password,
          }),
        options?.signal
      );
      registerSessionAccountContext(result.session);
      await persistSandboxHttpOnlyCookie(result.session);
      return result;
    }
    const response = await executeRemoteHttpRequest<SimulationLoginResponse>({
      contract,
      baseUrlOverride: options?.baseUrlOverride,
      allowCandidateSimulation: options?.allowCandidateSimulation,
      body: { phone: normalizedPhone, password: payload.password },
      signal: options?.signal,
      responseValidator: validateSimulationLoginResponse,
    });
    const session = await managedAuthClient.establishSessionFromSimulationTokens(response.session, {
      caseId: response.caseId,
      phone: normalizedPhone,
      operationId: contract.operationId,
      baseUrlOverride: options?.baseUrlOverride,
      allowCandidateSimulation: options?.allowCandidateSimulation,
      signal: options?.signal,
      fetchImpl: options?.fetchImpl,
    });
    registerSessionAccountContext(session);
    return { response, session };
  },

  async simulationForgotPassword(options?: {
    baseUrlOverride?: string;
    allowCandidateSimulation?: boolean;
    signal?: AbortSignal;
  }): Promise<SimulationForgotPasswordResponse> {
    const contract = SIMULATION_BACKEND_CONTRACTS.SIM_FORGOT_PASSWORD;
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        contract,
        () => devSandboxServer.simulationForgotPassword(),
        options?.signal
      );
    }
    return executeRemoteHttpRequest<SimulationForgotPasswordResponse>({
      contract,
      baseUrlOverride: options?.baseUrlOverride,
      allowCandidateSimulation: options?.allowCandidateSimulation,
      body: {},
      signal: options?.signal,
      responseValidator: validateSimulationForgotPasswordResponse,
    });
  },

  async getSimulationCaseProfile(
    accessToken: string | null,
    caseId: string,
    signal?: AbortSignal,
    options?: {
      baseUrlOverride?: string;
      allowCandidateSimulation?: boolean;
    }
  ): Promise<SimulationCaseProfileProjection> {
    const contract = SIMULATION_BACKEND_CONTRACTS.SIM_GET_CASE_PROFILE;
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        contract,
        () => devSandboxServer.getSimulationCaseProfile(accessToken, caseId),
        signal
      );
    }
    return executeRemoteHttpRequest<SimulationCaseProfileProjection>({
      contract,
      baseUrlOverride: options?.baseUrlOverride,
      allowCandidateSimulation: options?.allowCandidateSimulation,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken) ?? 'INDIVIDUAL',
      pathParams: { caseId },
      signal,
      responseValidator: (raw, opId) =>
        validateSimulationCaseProfileProjection(raw, opId, caseId),
    });
  },

  async register(
    payload: {
      accountType: AccountType;
      fullNameEn: string;
      fullNameBn: string;
      email: string;
      phone: string;
      password: string;
      companyName?: string;
      companyRegNumber?: string;
      representativeTitle?: string;
    },
    idempotencyKey: string
  ): Promise<{ userId: string; verificationRequired: boolean; devOtpHint?: string }> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_REGISTER,
        () => devSandboxServer.register(payload)
      );
    }
    if (appConfig.managedAuthReady) {
      return managedAuthClient.signUp(payload);
    }
    return executeRemoteHttpRequest({
      contract: CITIZEN_API_OPERATIONS.AUTH_REGISTER,
      body: payload,
      idempotencyKey,
      responseValidator: validateAuthRegisterResponse,
    });
  },

  async verifyContact(payload: { email: string; otpCode: string }): Promise<AuthSession> {
    if (SANDBOX_ENABLED) {
      const session = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_VERIFY_CONTACT,
        () => devSandboxServer.verifyContact(payload.email, payload.otpCode)
      );
      registerSessionAccountContext(session);
      await persistSandboxHttpOnlyCookie(session);
      return session;
    }
    if (appConfig.managedAuthReady) {
      const session = await managedAuthClient.verifyContactOtp(payload.email, payload.otpCode);
      registerSessionAccountContext(session);
      return session;
    }
    const session = await executeRemoteHttpRequest<AuthSession>({
      contract: CITIZEN_API_OPERATIONS.AUTH_VERIFY_CONTACT,
      body: payload,
      responseValidator: validateAuthSession,
    });
    registerSessionAccountContext(session);
    return session;
  },

  async resendVerification(
    payload: { email: string },
    idempotencyKey: string
  ): Promise<AuthResendVerificationResponse> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_RESEND_VERIFICATION,
        () => devSandboxServer.resendVerification(payload.email)
      );
    }
    if (appConfig.managedAuthReady) {
      return managedAuthClient.resendVerification(payload.email);
    }
    return executeRemoteHttpRequest<AuthResendVerificationResponse>({
      contract: CITIZEN_API_OPERATIONS.AUTH_RESEND_VERIFICATION,
      body: payload,
      idempotencyKey,
      responseValidator: validateAuthResendVerificationResponse,
    });
  },

  async requestRecovery(payload: { identifier: string }): Promise<AuthRecoveryRequestResponse> {
    const identifier = payload.identifier.trim();
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_REQUEST_RECOVERY,
        () => devSandboxServer.requestRecovery(identifier)
      );
    }
    if (appConfig.managedAuthReady) {
      return managedAuthClient.requestRecovery(identifier);
    }
    return executeRemoteHttpRequest<AuthRecoveryRequestResponse>({
      contract: CITIZEN_API_OPERATIONS.AUTH_REQUEST_RECOVERY,
      body: {
        identifier,
        ...(identifier.includes('@') ? { email: identifier } : {}),
      },
      responseValidator: validateAuthRecoveryRequestResponse,
    });
  },

  async confirmRecovery(
    payload: {
      identifier: string;
      recoveryToken: string;
      recoveryCode: string;
      newPassword: string;
    },
    idempotencyKey: string
  ): Promise<AuthRecoveryConfirmResponse> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY,
        () => devSandboxServer.confirmRecovery(payload, idempotencyKey)
      );
    }
    if (appConfig.managedAuthReady) {
      return managedAuthClient.confirmRecovery(payload);
    }
    return executeRemoteHttpRequest<AuthRecoveryConfirmResponse>({
      contract: CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY,
      body: payload,
      idempotencyKey,
      responseValidator: validateAuthRecoveryConfirmResponse,
    });
  },

  async getSession(
    accessToken?: string | null,
    signal?: AbortSignal
  ): Promise<AuthSession | null> {
    if (SANDBOX_ENABLED) {
      await simulateLatency(signal);
      if (accessToken) {
        const session = devSandboxServer.getSession(accessToken);
        registerSessionAccountContext(session);
        return session;
      }
      const restored = await readSandboxHttpOnlyCookie(signal);
      registerSessionAccountContext(restored);
      return restored;
    }
    if (appConfig.configurationStatus !== 'CONFIGURED_REMOTE') {
      return null;
    }
    // Approved simplified memory-only Managed Auth session lifecycle:
    // - Never store bearer/refresh tokens in localStorage or sessionStorage, and do not assume a BFF.
    // - When an in-memory bearer token is present, verify it via managedAuthClient (/auth/v1/user + A78 + A85).
    // - When no in-memory token is held (e.g. cold browser reload), fail closed to unauthenticated (null) cleanly.
    if (appConfig.managedAuthReady || isSupabaseEdgeApiBaseUrl(appConfig.apiBaseUrl)) {
      if (!accessToken) {
        return null;
      }
      const session = await managedAuthClient.getSession(accessToken, signal);
      registerSessionAccountContext(session);
      return session;
    }
    try {
      const session = await executeRemoteHttpRequest<AuthSession>({
        contract: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION,
        accessToken,
        accountContext: getRegisteredSessionAccountContext(accessToken),
        signal,
        suppressSessionInvalidation: true,
        responseValidator: validateAuthSession,
      });
      registerSessionAccountContext(session);
      return session;
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        (error.shape.code === 'UNAUTHORIZED' || error.shape.code === 'UNAUTHENTICATED')
      ) {
        return null;
      }
      if (error instanceof ApiClientError && error.shape.code === 'SESSION_EXPIRED') {
        return await this.refreshSession(accessToken);
      }
      throw error;
    }
  },

  async refreshSession(
    accessToken?: string | null,
    refreshToken?: string | null
  ): Promise<AuthSession> {
    if (SANDBOX_ENABLED) {
      const refreshed = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION,
        () => devSandboxServer.refreshSession(accessToken)
      );
      clearSessionAccountContext(accessToken);
      registerSessionAccountContext(refreshed);
      await persistSandboxHttpOnlyCookie(refreshed);
      return refreshed;
    }
    if (appConfig.managedAuthReady) {
      if (!refreshToken) {
        throw new ApiClientError({
          code: 'SESSION_EXPIRED',
          message: 'Managed Auth refresh requires an active in-memory refresh token.',
          operationId: CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION.operationId,
          statusCode: 401,
        });
      }
      const refreshed = await managedAuthClient.refreshSession(refreshToken);
      clearSessionAccountContext(accessToken);
      registerSessionAccountContext(refreshed);
      return refreshed;
    }
    const refreshed = await executeRemoteHttpRequest<AuthSession>({
      contract: CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      suppressSessionInvalidation: true,
      responseValidator: validateAuthSession,
    });
    clearSessionAccountContext(accessToken);
    registerSessionAccountContext(refreshed);
    return refreshed;
  },

  async claimAndActivateCitizen(
    payload: {
      token?: string;
      claimCode?: string;
      passportNumber?: string;
      email?: string;
      otpCode?: string;
    },
    idempotencyKey: string,
    options?: { baseUrlOverride?: string; accessToken?: string | null }
  ): Promise<ClaimActivationResult> {
    const operationId = CITIZEN_API_OPERATIONS.AUTH_CLAIM_AND_ACTIVATE.operationId;

    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      const claimCode = (payload.token ?? payload.claimCode ?? '').trim().toUpperCase();
      const passportNumber = (payload.passportNumber ?? '').trim().toUpperCase();
      const email = (payload.email ?? '').trim().toLowerCase();
      const otpCode = (payload.otpCode ?? '').trim();
      if (!claimCode || !isValidClaimOrClientReference(claimCode)) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: 'Provide a valid claim code.',
          operationId,
          statusCode: 400,
          fieldErrors: { claimCode: 'validation.required' },
        });
      }
      if (!isValidPassport(passportNumber)) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: 'Provide a valid passport number.',
          operationId,
          statusCode: 400,
          fieldErrors: { passportNumber: 'validation.passportFormat' },
        });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: 'Provide a valid email address.',
          operationId,
          statusCode: 400,
          fieldErrors: { email: 'validation.email' },
        });
      }
      if (!/^\d{6}$/.test(otpCode)) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: 'Provide a 6-digit verification code.',
          operationId,
          statusCode: 400,
          fieldErrors: { otpCode: 'validation.otpFormat' },
        });
      }

      const result = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_CLAIM_AND_ACTIVATE,
        () => devSandboxServer.claimAndActivateCitizen({ claimCode, passportNumber, email, otpCode })
      );
      registerSessionAccountContext(result.session);
      await persistSandboxHttpOnlyCookie(result.session);
      return result;
    }

    // Remote A19 exact contract: preserve exact opaque token bytes (NEVER uppercase or apply CLM- regex).
    // Do NOT substitute unverified claimCode when token is missing.
    const opaqueToken = typeof payload.token === 'string' ? payload.token.trim() : '';
    if (!opaqueToken || opaqueToken.length > 4096 || /\s/.test(opaqueToken)) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Provide a valid opaque activation token.',
        operationId,
        statusCode: 400,
        fieldErrors: { token: 'validation.required' },
      });
    }
    const bearerToken = options?.accessToken?.trim();
    if (!bearerToken) {
      throw new ApiClientError({
        code: 'UNAUTHORIZED',
        message: 'Sign in with your Citizen account before claiming an activation token.',
        operationId,
        statusCode: 401,
      });
    }

    const parsed = await executeRemoteHttpRequest<ClaimActivationResult>({
      contract: CITIZEN_API_OPERATIONS.AUTH_CLAIM_AND_ACTIVATE,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken: bearerToken,
      accountContext: 'INDIVIDUAL',
      body: { token: opaqueToken },
      idempotencyKey,
      responseValidator: (raw, opId): ClaimActivationResult => {
        // Canonical A19 response is AccountView (accountId, revision, status: 'ACTIVE', preferredLanguage, allowedActions).
        if (
          typeof raw === 'object' &&
          raw !== null &&
          !Array.isArray(raw) &&
          'accountId' in raw &&
          !('session' in raw)
        ) {
          const accountView = validateClaimActivationAccountView(raw, opId);
          return { accountView };
        }
        // Backward-compatible legacy { session } response shape
        const legacy = validateClaimActivationResponse(raw, opId);
        return {
          session: legacy.session,
          ...(legacy.claimedApplicationId ? { claimedApplicationId: legacy.claimedApplicationId } : {}),
        };
      },
    });

    if (parsed.session) {
      registerSessionAccountContext(parsed.session);
      return parsed;
    }

    // A19 returns AccountView (never mints a new auth session): refresh authorized workspace projection
    // using the existing managed bearer session when available.
    if (parsed.accountView) {
      let refreshedSession: AuthSession | undefined;
      if (appConfig.managedAuthReady) {
        try {
          const refreshed = await citizenApi.getSession(bearerToken);
          if (refreshed) {
            refreshedSession = {
              ...refreshed,
              user: {
                ...refreshed.user,
                accountActivated: true,
                accountStatus: 'ACTIVE',
                accessScope: 'ACTIVATED',
                allowedActions: parsed.accountView.allowedActions,
              },
            };
            registerSessionAccountContext(refreshedSession);
          }
        } catch {
          // Preserve verified AccountView even if secondary managed refresh is unavailable in isolated tests
        }
      }
      return {
        accountView: parsed.accountView,
        ...(refreshedSession
          ? { session: refreshedSession, refreshedFromManagedSession: true }
          : {}),
      };
    }

    return parsed;
  },

  async recoverClaimActivation(
    payload: AuthClaimRecoveryRequest,
    idempotencyKey: string,
    options?: { baseUrlOverride?: string }
  ): Promise<AuthClaimRecoveryResponse> {
    const trimmedRef = payload.clientReference.trim();
    if (!trimmedRef || !isValidClaimOrClientReference(trimmedRef)) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Provide a valid client or roster reference to request claim activation notice delivery.',
        operationId: CITIZEN_API_OPERATIONS.AUTH_CLAIM_RECOVER.operationId,
        statusCode: 400,
        fieldErrors: { clientReference: 'validation.loginIdentifier' },
      });
    }
    const trimmedPassport = payload.passportNumber?.trim().toUpperCase();
    if (trimmedPassport && !isValidPassport(trimmedPassport)) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Provide a valid passport number format when verifying claim recovery.',
        operationId: CITIZEN_API_OPERATIONS.AUTH_CLAIM_RECOVER.operationId,
        statusCode: 400,
        fieldErrors: { passportNumber: 'validation.passportFormat' },
      });
    }

    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_CLAIM_RECOVER,
        () => devSandboxServer.recoverClaimActivation(payload, idempotencyKey)
      );
    }
    // Exact A18 public contract: strictly `{ clientRef, requestKey }` (`requestKey` injected by httpClient).
    return executeRemoteHttpRequest<AuthClaimRecoveryResponse>({
      contract: CITIZEN_API_OPERATIONS.AUTH_CLAIM_RECOVER,
      baseUrlOverride: options?.baseUrlOverride,
      body: { clientRef: trimmedRef },
      idempotencyKey,
      responseValidator: validateAuthClaimRecoveryResponse,
    });
  },

  async logout(accessToken: string | null): Promise<void> {
    const accountContext = getRegisteredSessionAccountContext(accessToken);
    try {
      if (SANDBOX_ENABLED) {
        devSandboxServer.logout(accessToken);
        await clearSandboxHttpOnlyCookie();
        return;
      }
      if (appConfig.managedAuthReady) {
        await managedAuthClient.logout(accessToken);
        return;
      }
      await executeRemoteHttpRequest<void>({
        contract: CITIZEN_API_OPERATIONS.AUTH_LOGOUT,
        accessToken,
        accountContext,
        suppressSessionInvalidation: true,
        expectVoid: true,
        responseValidator: validateVoidResponse,
      });
    } finally {
      clearSessionAccountContext(accessToken);
    }
  },

  async getDashboardSummary(
    accessToken: string | null,
    signal?: AbortSignal,
    options?: { baseUrlOverride?: string }
  ): Promise<DashboardSummary> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.DASHBOARD_GET_SUMMARY,
        () => devSandboxServer.getDashboardSummary(accessToken),
        signal
      );
    }
    // Compose KPI summary from scoped applications without assuming an unpublished /dashboard/summary route.
    const applications = await citizenApi.listApplications(accessToken, signal, options);
    const accountContext = getRegisteredSessionAccountContext(accessToken);
    let roster: CompanyRosterCitizen[] | undefined;
    if (accountContext === 'COMPANY') {
      try {
        roster = await citizenApi.listCompanyRoster(accessToken, signal, options);
      } catch (err) {
        if (
          err instanceof ApiClientError &&
          (err.shape.statusCode === 404 || err.shape.code === 'NOT_FOUND' || err.shape.code === 'UNAVAILABLE')
        ) {
          roster = undefined;
        } else {
          throw err;
        }
      }
    }
    return composeDashboardSummaryFromApplications(
      applications,
      roster,
      CITIZEN_API_OPERATIONS.DASHBOARD_GET_SUMMARY.operationId
    );
  },

  /** OW13-A05: Authoritative cursor-paginated company citizens list (GET /company/citizens). */
  async listCompanyRosterPage(
    accessToken: string | null,
    signal?: AbortSignal,
    options?: CompanyCitizensListQuery & { baseUrlOverride?: string }
  ): Promise<CompanyCitizenPage> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      let items = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.COMPANY_LIST_ROSTER,
        () => devSandboxServer.listCompanyRoster(accessToken),
        signal
      );
      if (options?.search?.trim()) {
        const needle = options.search.trim().toLowerCase();
        items = items.filter((c) =>
          `${c.fullNameEn} ${c.fullNameBn} ${c.passportNumber} ${c.nidNumber} ${c.claimCode ?? ''}`
            .toLowerCase()
            .includes(needle)
        );
      }
      if (options?.status && options.status !== 'ALL') {
        items = items.filter((c) => c.claimStatus === options.status || c.status === options.status);
      }
      return { items, total: items.length };
    }
    const query: Record<string, string | undefined> = {
      locale: options?.locale === 'bn' ? 'BN' : 'EN',
      ...(options?.search?.trim() ? { search: options.search.trim() } : {}),
      ...(options?.status && options.status !== 'ALL' ? { status: options.status } : {}),
      ...(options?.sort ? { sort: options.sort } : {}),
      ...(options?.limit !== undefined ? { limit: String(options.limit) } : {}),
      ...(options?.cursor ? { cursor: options.cursor } : {}),
    };
    return executeRemoteHttpRequest<CompanyCitizenPage>({
      contract: CITIZEN_API_OPERATIONS.COMPANY_LIST_ROSTER,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken) ?? 'COMPANY',
      baseUrlOverride: options?.baseUrlOverride,
      query,
      signal,
      responseValidator: validateCompanyCitizenPage,
    });
  },

  async listCompanyRoster(
    accessToken: string | null,
    signal?: AbortSignal,
    options?: CompanyCitizensListQuery & { baseUrlOverride?: string }
  ): Promise<CompanyRosterCitizen[]> {
    const page = await citizenApi.listCompanyRosterPage(accessToken, signal, options);
    return [...page.items];
  },

  /**
   * OW13-A06: Authoritative company citizen detail view (GET /company/citizens/:citizenId)
   * returning { citizen: CitizenView, cases: Page<CaseRow> } with separate case pagination.
   */
  async getCompanyRosterCitizenDetailWithCases(
    accessToken: string | null,
    citizenId: string,
    signal?: AbortSignal,
    options?: {
      baseUrlOverride?: string;
      casesCursor?: string;
      casesLimit?: number;
      locale?: LanguageCode;
    }
  ): Promise<CompanyCitizenDetailResponse> {
    const operationId = CITIZEN_API_OPERATIONS.COMPANY_LIST_ROSTER.operationId;
    const trimmedId = citizenId.trim();
    if (!trimmedId) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'A valid citizenId is required.',
        operationId,
        statusCode: 400,
      });
    }
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      const citizen = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.COMPANY_LIST_ROSTER,
        () => devSandboxServer.getCompanyRosterCitizenDetail(accessToken, trimmedId),
        signal
      );
      const apps = devSandboxServer
        .listApplications(accessToken)
        .filter((app) => app.citizenRosterId === trimmedId);
      return {
        citizen,
        cases: {
          items: apps.map((app) => ({
            applicationId: app.applicationId,
            applicationCode: app.applicationCode,
            status: app.status,
            paymentStatus: app.paymentStatus,
            revision: app.revision,
            updatedAt: app.updatedAt,
            createdAt: app.createdAt,
            isLocked: app.isLocked,
          })),
          total: apps.length,
        },
      };
    }
    const detailContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.COMPANY_LIST_ROSTER,
      authoritativeRef: 'OW13-A06-COMPANY-CITIZEN-DETAIL',
      ledgerOperationId: 'OW13-A06',
      method: 'GET',
      path: '/company/citizens/:citizenId',
      authoritativePath: '/company/citizens/:citizenId',
    };
    const query: Record<string, string | undefined> = {
      locale: options?.locale === 'bn' ? 'BN' : 'EN',
      ...(options?.casesCursor ? { casesCursor: options.casesCursor } : {}),
      ...(options?.casesLimit !== undefined ? { casesLimit: String(options.casesLimit) } : {}),
    };
    return executeRemoteHttpRequest<CompanyCitizenDetailResponse>({
      contract: detailContract,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken) ?? 'COMPANY',
      pathParams: { citizenId: trimmedId },
      query,
      signal,
      responseValidator: validateCompanyCitizenDetailResponse,
    });
  },

  async getCompanyRosterCitizenDetail(
    accessToken: string | null,
    citizenId: string,
    signal?: AbortSignal,
    options?: {
      baseUrlOverride?: string;
      casesCursor?: string;
      casesLimit?: number;
      locale?: LanguageCode;
    }
  ): Promise<CompanyRosterCitizen> {
    const detail = await citizenApi.getCompanyRosterCitizenDetailWithCases(
      accessToken,
      citizenId,
      signal,
      options
    );
    return detail.citizen;
  },

  /**
   * OW13-A04 exact contract: POST /company/citizens sends STRICTLY
   * { expectedVersion, authorityConfirmed: true, authorityNoticeVersion, requestKey }
   * with ZERO additional top-level personal fields, requires an explicit authoritative
   * company revision (never defaults to 1), validates { citizen: CitizenView, case: CaseView },
   * and transfers collected applicant details via editable canonical A02 sections
   * (FM03–FM05; FM02 service selection is server-fixed) when a newly created DRAFT case is returned.
   */
  async createCompanyRosterCitizen(
    accessToken: string | null,
    payload: CompanyRosterCitizenCreatePayload,
    idempotencyKey: string,
    options?: {
      baseUrlOverride?: string;
      expectedVersion?: number;
      transferDraftFields?: boolean;
    }
  ): Promise<CompanyCitizenCreateResponse> {
    const operationId = CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN.operationId;
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      const citizen = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN,
        () => devSandboxServer.addCompanyRosterCitizen(accessToken, payload, idempotencyKey)
      );
      return { citizen };
    }
    if (payload.authorityConfirmed !== true) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Company authority confirmation is required before adding a worker to the roster.',
        operationId,
        statusCode: 400,
        fieldErrors: { authorityConfirmed: 'validation.required' },
      });
    }
    const authorityNoticeVersion = (payload.authorityNoticeVersion ?? '').trim();
    if (!authorityNoticeVersion) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Authoritative published authorityNoticeVersion is required.',
        operationId,
        statusCode: 400,
        fieldErrors: { authorityNoticeVersion: 'validation.required' },
      });
    }
    const expectedRevision = options?.expectedVersion ?? payload.expectedVersion;
    if (
      expectedRevision === undefined ||
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 1
    ) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Authoritative company expectedVersion (>= 1) from CompanyView is required.',
        operationId,
        statusCode: 400,
        fieldErrors: { expectedVersion: 'validation.required' },
      });
    }

    const created = await executeRemoteHttpRequest<CompanyCitizenCreateResponse>({
      contract: CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken) ?? 'COMPANY',
      // Exact OW13-A04 request body: strictly NO additional top-level personal properties.
      body: {
        authorityConfirmed: true,
        authorityNoticeVersion,
      },
      expectedRevision,
      idempotencyKey,
      responseValidator: (raw, opId) => validateCompanyCitizenCreateResponse(raw, opId),
    });

    // Transfer collected applicant details via editable canonical A02 sections (FM03-FM05; FM02 is server-fixed)
    // whenever OW13-A04 returns a newly created DRAFT case and applicant fields were supplied.
    const hasApplicantFields = Boolean(
      payload.fullNameEn.trim() ||
        payload.passportNumber.trim() ||
        payload.phone.trim() ||
        payload.email.trim() ||
        payload.tradeCategory.trim()
    );
    if (
      options?.transferDraftFields !== false &&
      created.case &&
      created.case.status === 'DRAFT' &&
      hasApplicantFields
    ) {
      const partialDraft = buildDraftFormDataFromRosterPayload(payload);
      const mergedFormData: ApplicationFormData = {
        fm02: { ...created.case.formData.fm02, ...(partialDraft.fm02 ?? {}) },
        fm03: { ...created.case.formData.fm03, ...(partialDraft.fm03 ?? {}) },
        fm04: { ...created.case.formData.fm04, ...(partialDraft.fm04 ?? {}) },
        fm05: { ...created.case.formData.fm05, ...(partialDraft.fm05 ?? {}) },
        fm07: { ...created.case.formData.fm07 },
      };
      const updatedCase = await citizenApi.saveDraft(
        accessToken,
        created.case.applicationId,
        mergedFormData,
        created.case.revision,
        {
          baseUrlOverride: options?.baseUrlOverride,
          formIds: CANONICAL_DRAFT_FORM_SECTIONS,
        }
      );
      return {
        citizen: created.citizen,
        case: updatedCase,
      };
    }

    return created;
  },

  async addCompanyRosterCitizen(
    accessToken: string | null,
    payload: CompanyRosterCitizenCreatePayload,
    idempotencyKey: string,
    options?: {
      baseUrlOverride?: string;
      expectedVersion?: number;
      transferDraftFields?: boolean;
    }
  ): Promise<CompanyRosterCitizen> {
    const result = await citizenApi.createCompanyRosterCitizen(
      accessToken,
      payload,
      idempotencyKey,
      options
    );
    return result.citizen;
  },

  async updateCompanyRosterCitizen(
    accessToken: string | null,
    citizenId: string,
    payload: CompanyRosterCitizenUpdatePayload,
    _idempotencyKey: string,
    options?: { baseUrlOverride?: string }
  ): Promise<CompanyRosterCitizen> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN,
        () => devSandboxServer.updateCompanyRosterCitizen(accessToken, citizenId, payload)
      );
    }
    throw new ApiClientError({
      code: 'UNAVAILABLE',
      message: 'Company roster profile edits are only supported locally; OW13 defines add, list, and detail endpoints.',
      operationId: CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN.operationId,
      statusCode: 503,
    });
  },

  async listApplications(
    accessToken: string | null,
    signal?: AbortSignal,
    options?: ApplicationListQuery & { baseUrlOverride?: string }
  ): Promise<CitizenApplication[]> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_LIST,
        () => {
          let rows = devSandboxServer.listApplications(accessToken);
          if (options?.status) {
            rows = rows.filter((app) => app.status === options.status);
          }
          if (options?.search?.trim()) {
            const needle = options.search.trim().toLowerCase();
            rows = rows.filter((app) =>
              `${app.applicationCode} ${app.formData.fm02.fm02_full_name_en} ${app.formData.fm03.fm03_passport_number}`
                .toLowerCase()
                .includes(needle)
            );
          }
          return rows;
        },
        signal
      );
    }
    const contract = CITIZEN_API_OPERATIONS.APP_LIST;
    const accountContext = getRegisteredSessionAccountContext(accessToken);
    const indexes: { caseId: string; reference: string }[] = [];
    const seenIds = new Set<string>();
    const seenCursors = new Set<string>();
    let cursor: string | undefined;
    let total: number | undefined;
    const invalidPage = () => new ApiClientError({
      code: 'UNEXPECTED_RESPONSE',
      message: 'Application list snapshot is incomplete or inconsistent.',
      operationId: contract.operationId,
      statusCode: 502,
    });
    do {
      const page = await executeRemoteHttpRequest({
        contract, baseUrlOverride: options?.baseUrlOverride, accessToken, accountContext,
        query: { locale: options?.locale === 'bn' ? 'BN' : 'EN',
          limit: String(Math.min(50, Math.max(1, options?.limit ?? 50))), cursor },
        signal, responseValidator: validateHostedCaseIndexPage,
      });
      total ??= page.total;
      if (total !== page.total) throw invalidPage();
      for (const item of page.items) {
        if (seenIds.has(item.caseId)) throw invalidPage();
        seenIds.add(item.caseId);
        indexes.push(item);
      }
      cursor = page.nextCursor;
      if (seenIds.size > total || (!cursor && seenIds.size !== total) ||
        (cursor && (seenCursors.has(cursor) || seenIds.size >= total))) throw invalidPage();
      if (cursor) seenCursors.add(cursor);
    } while (cursor);
    const items: CitizenApplication[] = [];
    // A16 is a summary. A17 supplies the authoritative detail and allowed actions.
    for (let i = 0; i < indexes.length; i += 6) {
      const batch = await Promise.all(indexes.slice(i, i + 6).map(async (index) => {
        const detail = await citizenApi.getApplicationDetail(accessToken, index.caseId, signal, options);
        if (detail.applicationId !== index.caseId || detail.applicationCode !== index.reference) throw invalidPage();
        return detail;
      }));
      items.push(...batch);
    }
    const search = options?.search?.trim().toLowerCase();
    return items.filter((app) => (!options?.status || app.status === options.status) &&
      (!search || (app.applicationCode + ' ' + app.formData.fm02.fm02_full_name_en + ' ' +
        app.formData.fm03.fm03_passport_number).toLowerCase().includes(search)));
  },

  async getApplicationDetail(
    accessToken: string | null,
    applicationId: string,
    signal?: AbortSignal,
    options?: { baseUrlOverride?: string; locale?: LanguageCode }
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
        () => devSandboxServer.getApplicationDetail(accessToken, applicationId),
        signal
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      query: { locale: options?.locale === 'bn' ? 'BN' : 'EN' },
      signal,
      responseValidator: (raw, opId) => {
        const app = validateCitizenApplication(raw, opId);
        if (app.applicationId !== applicationId) throw new ApiClientError({ code: 'UNEXPECTED_RESPONSE', message: 'Case identity does not match the requested case.', operationId: opId, statusCode: 502 });
        return app;
      },
    });
  },

  /** A07: Authoritative pre-lock application preview snapshot (GET /cases/:applicationId/preview). */
  async getApplicationPreview(
    accessToken: string | null,
    applicationId: string,
    signal?: AbortSignal,
    options?: { baseUrlOverride?: string; locale?: LanguageCode }
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
        () => devSandboxServer.getApplicationDetail(accessToken, applicationId),
        signal
      );
    }
    const previewContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
      authoritativeRef: 'A07-APPLICATION-PREVIEW',
      ledgerOperationId: 'A07',
      method: 'GET',
      path: '/cases/:applicationId/preview',
      authoritativePath: '/cases/:applicationId/preview',
    };
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: previewContract,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      query: { locale: options?.locale === 'bn' ? 'BN' : 'EN' },
      signal,
      responseValidator: (raw, opId) => {
        const app = validateCitizenApplication(raw, opId);
        if (app.applicationId !== applicationId) throw new ApiClientError({ code: 'UNEXPECTED_RESPONSE', message: 'Case identity does not match the requested case.', operationId: opId, statusCode: 502 });
        return app;
      },
    });
  },

  /** A70: Authoritative structured evidence/action requests list (GET /cases/:applicationId/requests). */
  async listCaseRequests(
    accessToken: string | null,
    applicationId: string,
    signal?: AbortSignal,
    options?: { baseUrlOverride?: string; locale?: LanguageCode }
  ): Promise<EvidenceRequestItem[]> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
        () => [...devSandboxServer.getApplicationDetail(accessToken, applicationId).evidenceRequests],
        signal
      );
    }
    const requestsContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
      authoritativeRef: 'A70-CASE-REQUESTS-LIST',
      ledgerOperationId: 'A70',
      method: 'GET',
      path: '/cases/:applicationId/requests',
      authoritativePath: '/cases/:applicationId/requests',
    };
    const items: EvidenceRequestItem[] = [];
    const seen = new Set<string>(), cursors = new Set<string>();
    let cursor: string | undefined, total: number | undefined;
    const invalid = () => new ApiClientError({ code: 'UNEXPECTED_RESPONSE', message: 'A70 request pages are inconsistent.', operationId: requestsContract.operationId, statusCode: 502 });
    do {
      const page = await executeRemoteHttpRequest({
        contract: requestsContract, baseUrlOverride: options?.baseUrlOverride, accessToken,
        accountContext: getRegisteredSessionAccountContext(accessToken),
        pathParams: { applicationId }, query: { locale: options?.locale === 'bn' ? 'BN' : 'EN', limit: '50', cursor }, signal,
        responseValidator: (raw, opId) => {
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid();
          const obj = raw as Record<string, unknown>;
          if (!Number.isSafeInteger(obj.total) || (obj.total as number) < 0 ||
            (obj.nextCursor != null && (typeof obj.nextCursor !== 'string' || !obj.nextCursor))) throw invalid();
          return { items: validateCaseRequestsList(obj, opId, applicationId), total: obj.total as number,
            cursor: typeof obj.nextCursor === 'string' ? obj.nextCursor : undefined };
        },
      });
      total ??= page.total;
      if (total !== page.total) throw invalid();
      for (const item of page.items) { if (seen.has(item.requestId)) throw invalid(); seen.add(item.requestId); items.push(item); }
      cursor = page.cursor;
      if (seen.size > total || (!cursor && seen.size !== total) ||
        (cursor && (!page.items.length || cursors.has(cursor) || seen.size >= total))) throw invalid();
      if (cursor) cursors.add(cursor);
    } while (cursor);
    return items;
  },

  async createDraft(
    accessToken: string | null,
    payload: { citizenRosterId?: string; initialFormData?: Partial<ApplicationFormData> },
    idempotencyKey: string,
    options?: { baseUrlOverride?: string }
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_CREATE_DRAFT,
        () => devSandboxServer.createDraft(accessToken, payload, idempotencyKey)
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_CREATE_DRAFT,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      body: payload,
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });
  },

  async saveDraft(
    accessToken: string | null,
    applicationId: string,
    formData: ApplicationFormData,
    expectedRevision: number,
    options?: {
      baseUrlOverride?: string;
      formId?: DraftFormSectionId;
      formIds?: readonly DraftFormSectionId[];
      contactRoute?: ContactRoutePreference;
      idempotencyKey?: string;
    }
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_SAVE_DRAFT,
        () => devSandboxServer.saveDraft(accessToken, applicationId, formData, expectedRevision)
      );
    }
    const operationId = CITIZEN_API_OPERATIONS.APP_SAVE_DRAFT.operationId;
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Expected record revision is required to save application draft.',
        operationId,
        statusCode: 400,
        fieldErrors: { expectedVersion: 'validation.required' },
      });
    }

    const rawSections: readonly string[] = options?.formId
      ? [options.formId]
      : options?.formIds && options.formIds.length > 0
        ? options.formIds
        : CANONICAL_DRAFT_FORM_SECTIONS;

    const targetSections: DraftFormSectionId[] = [];
    for (const section of rawSections) {
      if (!isCanonicalDraftSectionId(section)) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: `Invalid draft formId "${section}". Only client-editable canonical sections FM03, FM04, and FM05 are permitted on A02; FM02 is fixed by the server.`,
          operationId,
          statusCode: 400,
          fieldErrors: { formId: 'validation.required' },
        });
      }
      targetSections.push(section);
    }

    if (options?.contactRoute !== undefined && !targetSections.includes('FM03')) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'contactRoute is only allowed on FM03 draft updates.',
        operationId,
        statusCode: 400,
        fieldErrors: { contactRoute: 'validation.required' },
      });
    }

    const accountContext = getRegisteredSessionAccountContext(accessToken);
    let currentRevision = expectedRevision;
    let latestApp: CitizenApplication | null = null;

    for (const formId of targetSections) {
      const commandRevision = currentRevision;
      const requestKey =
        targetSections.length === 1 && options?.idempotencyKey
          ? options.idempotencyKey
          : getOrCreateStableDraftRequestKey(applicationId, formId, commandRevision, () =>
              createIdempotencyKey(`draft-${formId}`)
            );
      const draftBody = buildCanonicalA02DraftBody({
        formId,
        formData,
        ...(formId === 'FM03' && options?.contactRoute
          ? { contactRoute: options.contactRoute }
          : {}),
      });
      if (Object.keys(draftBody.fields).length === 0 && !draftBody.contactRoute) {
        continue;
      }
      try {
        const updated = await executeRemoteHttpRequest<CitizenApplication>({
          contract: CITIZEN_API_OPERATIONS.APP_SAVE_DRAFT,
          baseUrlOverride: options?.baseUrlOverride,
          accessToken,
          accountContext,
          pathParams: { applicationId },
          body: draftBody,
          expectedRevision: commandRevision,
          idempotencyKey: requestKey,
          responseValidator: validateCitizenApplication,
        });
        clearStableDraftRequestKey(applicationId, formId, commandRevision);
        currentRevision = updated.revision;
        latestApp = updated;
      } catch (error) {
        // Clear pending command key on non-retryable revision conflict; preserve it on network/lost-response retry.
        if (error instanceof ApiClientError && error.shape.code === 'CONFLICT_REVISION') {
          clearStableDraftRequestKey(applicationId, formId, commandRevision);
        }
        throw error;
      }
    }

    return latestApp ?? citizenApi.getApplicationDetail(
      accessToken,
      applicationId,
      undefined,
      { baseUrlOverride: options?.baseUrlOverride }
    );
  },

  async cancelDraft(
    accessToken: string | null,
    applicationId: string,
    expectedRevision: number,
    idempotencyKey: string,
    options?: { baseUrlOverride?: string }
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_CANCEL_DRAFT,
        () => devSandboxServer.cancelDraft(accessToken, applicationId, expectedRevision)
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_CANCEL_DRAFT,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      expectedRevision,
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });
  },

  async uploadDocument(
    accessToken: string | null,
    applicationId: string,
    slotCode: DocumentSlotCode,
    fileMeta: DocumentUploadPayload,
    expectedRevision: number,
    idempotencyKey: string,
    options?: { baseUrlOverride?: string }
  ): Promise<CitizenApplication> {
    const operationId = CITIZEN_API_OPERATIONS.DOC_UPLOAD.operationId;
    if (!fileMeta.file || fileMeta.file.size <= 0 || fileMeta.fileSizeBytes <= 0) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'A non-empty binary file is required for private document upload.',
        operationId,
        statusCode: 400,
      });
    }

    const sha256 = await computeFileSha256Hex(fileMeta.file);

    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(CITIZEN_API_OPERATIONS.DOC_UPLOAD, () => {
        // Step 1 (A04): Stage upload descriptor
        const rawStage = devSandboxServer.stageDocumentUpload(accessToken, {
          applicationId,
          slotCode,
          fileName: fileMeta.fileName,
          mimeType: fileMeta.mimeType,
          fileSizeBytes: fileMeta.file!.size,
          sha256,
        });
        const stage = validateUploadStageDescriptor(rawStage, operationId);
        if (stage.expectedSha256 !== sha256 || fileMeta.file!.size > stage.maxBytes) {
          throw new ApiClientError({
            code: 'UNEXPECTED_RESPONSE',
            message: 'Staged upload descriptor checksum or size limit does not match local file.',
            operationId,
            statusCode: 502,
          });
        }
        // Step 2: Upload verified binary bytes
        const rawReceipt = devSandboxServer.uploadStagedDocumentBytes(
          accessToken,
          stage.stageId,
          fileMeta.file!,
          sha256
        );
        const receipt = validateUploadBytesReceipt(rawReceipt, operationId);
        if (receipt.sha256 !== sha256 || receipt.bytesReceived !== fileMeta.file!.size) {
          throw new ApiClientError({
            code: 'UNEXPECTED_RESPONSE',
            message: 'Staged binary upload receipt did not confirm exact byte count and SHA-256.',
            operationId,
            statusCode: 502,
          });
        }
        // Step 3 (A05): Attach staged upload to application with revision & idempotency
        const attached = devSandboxServer.attachStagedDocument(
          accessToken,
          stage.stageId,
          {
            applicationId,
            slotCode,
            sha256,
            expectedRevision,
          },
          idempotencyKey
        );
        return validateCitizenApplication(attached, operationId);
      });
    }

    const accountContext = getRegisteredSessionAccountContext(accessToken);

    // Step 1 (A04): POST /uploads/stage
    const stageContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.DOC_UPLOAD,
      method: 'POST',
      path: '/uploads/stage',
      authoritativePath: '/uploads/stage',
      requiresIdempotency: true,
      requiresRevisionCheck: false,
    };
    const stage = await executeRemoteHttpRequest<UploadStageDescriptor>({
      contract: stageContract,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext,
      body: {
        applicationId,
        slotCode,
        fileName: fileMeta.fileName,
        mimeType: fileMeta.mimeType,
        fileSizeBytes: fileMeta.file.size,
        sha256,
      },
      idempotencyKey: `${idempotencyKey}:stage`,
      responseValidator: validateUploadStageDescriptor,
    });

    if (
      stage.applicationId !== applicationId ||
      stage.slotCode !== slotCode ||
      stage.expectedSha256 !== sha256 ||
      fileMeta.file.size > stage.maxBytes
    ) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'A04 upload stage descriptor does not match target application, slot, size, or SHA-256.',
        operationId,
        statusCode: 502,
      });
    }

    // Step 2: PUT raw binary bytes to approved stage.uploadUrl (redirect: 'error', no silent fallback)
    if (!isApprovedBinaryTransferUrl(stage.uploadUrl)) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'A04 upload target URL is not an approved HTTPS origin.',
        operationId,
        statusCode: 502,
      });
    }
    const byteUploadHeaders: Record<string, string> = {
      ...stage.requiredHeaders,
      'Content-Type': fileMeta.mimeType,
    };
    if (accessToken && !byteUploadHeaders.Authorization) {
      byteUploadHeaders.Authorization = `Bearer ${accessToken}`;
    }
    if (appConfig.supabaseAnonKey && !byteUploadHeaders.apikey) {
      byteUploadHeaders.apikey = appConfig.supabaseAnonKey;
    }

    const putResponse = await fetch(stage.uploadUrl, {
      method: 'PUT',
      headers: byteUploadHeaders,
      credentials: 'omit',
      redirect: 'error',
      body: fileMeta.file,
    });
    if (!putResponse.ok) {
      let errBody: unknown = {};
      try {
        const text = await putResponse.text();
        errBody = text ? JSON.parse(text) : {};
      } catch {
        // Ignore non-JSON storage error body
      }
      throw new ApiClientError(normalizeApiErrorEnvelope(errBody, putResponse.status, operationId));
    }
    const putText = await putResponse.text();
    if (putText.trim()) {
      let parsedReceipt: unknown;
      try {
        parsedReceipt = JSON.parse(putText);
      } catch {
        throw new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'Binary upload endpoint returned non-JSON receipt.',
          operationId,
          statusCode: 502,
        });
      }
      const unwrappedReceipt = unwrapApiResponseEnvelope<unknown>(parsedReceipt, operationId);
      const receipt = validateUploadBytesReceipt(unwrappedReceipt, operationId);
      if (
        receipt.stageId !== stage.stageId ||
        receipt.sha256 !== sha256 ||
        receipt.bytesReceived !== fileMeta.file.size
      ) {
        throw new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'Uploaded byte receipt failed integrity verification.',
          operationId,
          statusCode: 502,
        });
      }
    }

    // Step 3 (A05): POST /uploads/:stageId/attach with revision + idempotency
    const attachContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.DOC_UPLOAD,
      method: 'POST',
      path: '/uploads/:stageId/attach',
      authoritativePath: '/uploads/:stageId/attach',
      requiresIdempotency: true,
      requiresRevisionCheck: true,
    };
    const attachedApp = await executeRemoteHttpRequest<CitizenApplication>({
      contract: attachContract,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext,
      pathParams: { stageId: stage.stageId },
      body: {
        applicationId,
        slotCode,
        sha256,
        fileName: fileMeta.fileName,
        mimeType: fileMeta.mimeType,
        fileSizeBytes: fileMeta.file.size,
      },
      expectedRevision,
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });

    const confirmed = attachedApp.documents.some((d) => d.slotCode === slotCode);
    if (!confirmed) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'A05 attach response did not confirm the attached document slot.',
        operationId,
        statusCode: 502,
      });
    }
    return attachedApp;
  },

  async uploadEvidenceResponseDocument(
    accessToken: string | null,
    requestId: string,
    expectedVersion: number,
    file: File,
    options?: { baseUrlOverride?: string }
  ): Promise<RequestResponseUploadAttachment> {
    const operationId = CITIZEN_API_OPERATIONS.DOC_UPLOAD.operationId;
    if (!file || file.size < 1 || !file.name.trim() || !file.type.trim()) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Choose a non-empty file with a browser-provided file name and MIME type.',
        operationId,
        statusCode: 400,
      });
    }
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'A current request version is required to stage evidence.',
        operationId,
        statusCode: 400,
      });
    }
    const sha256 = await computeFileSha256Hex(file);
    const accountContext = getRegisteredSessionAccountContext(accessToken);
    const stageKey = createIdempotencyKey('evidence-stage');
    const stageContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.DOC_UPLOAD,
      method: 'POST',
      path: '/uploads/stage',
      authoritativePath: '/uploads/stage',
      requiresIdempotency: true,
      requiresRevisionCheck: true,
    };
    const stage = await executeRemoteHttpRequest<RequestResponseUploadStageDescriptor>({
      contract: stageContract,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext,
      body: {
        parentType: 'REQUEST_RESPONSE',
        parentId: requestId,
        expectedVersion,
        fieldId: 'F-0474',
        filename: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        sha256,
      },
      expectedRevision: expectedVersion,
      idempotencyKey: stageKey,
      responseValidator: validateRequestResponseUploadStageDescriptor,
    });
    if (file.size > stage.maxBytes || stage.requiredHeaders.contentType !== file.type) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'A04 stage content type or file size does not match the selected evidence file.',
        operationId,
        statusCode: 502,
      });
    }
    if (!isApprovedBinaryTransferUrl(stage.uploadUrl)) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'A04 upload target URL is not an approved HTTPS origin.',
        operationId,
        statusCode: 502,
      });
    }

    const uploadResponse = await fetch(stage.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': stage.requiredHeaders.contentType },
      credentials: 'omit',
      redirect: 'error',
      body: file,
    });
    if (!uploadResponse.ok) {
      let errorBody: unknown = {};
      try {
        const rawText = await uploadResponse.text();
        errorBody = rawText ? JSON.parse(rawText) : {};
      } catch {
        // A non-JSON storage error is reported through the standard HTTP envelope.
      }
      throw new ApiClientError(normalizeApiErrorEnvelope(errorBody, uploadResponse.status, operationId));
    }

    const attachContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.DOC_UPLOAD,
      method: 'POST',
      path: '/uploads/:stageId/attach',
      authoritativePath: '/uploads/:stageId/attach',
      requiresIdempotency: true,
      requiresRevisionCheck: true,
    };
    const attached = await executeRemoteHttpRequest<UploadAttachmentView>({
      contract: attachContract,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext,
      pathParams: { stageId: stage.stageId },
      expectedRevision: expectedVersion,
      idempotencyKey: createIdempotencyKey('evidence-attach'),
      responseValidator: validateRequestResponseUploadAttachmentView,
    });
    if (
      attached.fieldId !== 'F-0474' ||
      attached.filename !== file.name ||
      attached.mimeType !== file.type ||
      attached.sizeBytes !== file.size ||
      attached.sha256 !== sha256
    ) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'A05 FileView does not confirm the exact request-scoped evidence file.',
        operationId,
        statusCode: 502,
      });
    }
    return {
      ...attached,
      fieldId: 'F-0474',
      parentType: 'REQUEST_RESPONSE',
      parentId: requestId,
    };
  },

  async removeDocument(
    accessToken: string | null,
    applicationId: string,
    documentId: string,
    expectedRevision: number,
    options?: { baseUrlOverride?: string }
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.DOC_REMOVE,
        () =>
          devSandboxServer.removeDocument(
            accessToken,
            applicationId,
            documentId,
            expectedRevision
          )
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.DOC_REMOVE,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { documentId },
      query: { applicationId },
      expectedRevision,
      responseValidator: validateCitizenApplication,
    });
  },

  async getAuthorizedDocumentPreview(
    accessToken: string | null,
    applicationId: string,
    documentId: string,
    signal?: AbortSignal,
    options?: { baseUrlOverride?: string }
  ): Promise<AuthorizedDocumentPreview> {
    const operationId = CITIZEN_API_OPERATIONS.DOC_GET_AUTHORIZED_PREVIEW.operationId;
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.DOC_GET_AUTHORIZED_PREVIEW,
        () => {
          const rawGrant = devSandboxServer.createFileGrant(accessToken, applicationId, documentId);
          const grant = validateFileGrantDescriptor(rawGrant, operationId);
          const { blob, document: doc } = devSandboxServer.fetchFileGrantBytes(
            accessToken,
            grant.grantToken
          );
          if (!blob || blob.size <= 0) {
            throw new ApiClientError({
              code: 'UNEXPECTED_RESPONSE',
              message: 'Authorized document binary payload is empty.',
              operationId,
              statusCode: 502,
            });
          }
          const previewUrl =
            typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
              ? URL.createObjectURL(blob)
              : undefined;
          return validateAuthorizedDocumentPreview(
            {
              documentId: doc.documentId,
              applicationId: grant.applicationId,
              slotCode: doc.slotCode,
              fileName: doc.fileName,
              mimeType: doc.mimeType,
              fileSizeBytes: doc.fileSizeBytes,
              version: doc.version,
              status: doc.status,
              uploadedAt: doc.uploadedAt,
              previewSummary: doc.previewSummary ?? `${doc.fileName} (${doc.mimeType})`,
              grantExpiresAt: grant.expiresAt,
              grantToken: grant.grantToken,
              downloadAllowed: grant.downloadAllowed,
              byteLength: blob.size,
              ...(previewUrl ? { previewUrl } : {}),
            },
            operationId
          );
        },
        signal
      );
    }

    const app = await citizenApi.getApplicationDetail(accessToken, applicationId, signal, options);
    const doc = app.documents.find((item) => item.documentId === documentId);
    if (!doc) throw new ApiClientError({ code: 'NOT_FOUND', message: 'Document is unavailable for this case.', operationId, statusCode: 404 });
    const grant = await fetchHostedFile(accessToken, documentId, 'INTAKE', signal, options);
    if (grant.blob.size !== doc.fileSizeBytes || grant.mimeType !== doc.mimeType ||
      (doc.sha256 && await computeFileSha256Hex(grant.blob) !== doc.sha256)) {
      throw new ApiClientError({ code: 'UNEXPECTED_RESPONSE', message: 'Document bytes do not match the case record.', operationId, statusCode: 502 });
    }
    return validateAuthorizedDocumentPreview({
      documentId, applicationId, slotCode: doc.slotCode, fileName: grant.filename,
      mimeType: grant.mimeType, fileSizeBytes: grant.blob.size, version: doc.version, status: doc.status,
      ...(doc.uploadedAt ? { uploadedAt: doc.uploadedAt } : {}),
      previewSummary: grant.filename, grantExpiresAt: grant.expiresAt, downloadAllowed: true,
      byteLength: grant.blob.size, previewUrl: createHostedBlobUrl(grant.blob, operationId),
    }, operationId);
  },

  async submitApplication(
    accessToken: string | null,
    applicationId: string,
    formData: ApplicationFormData,
    expectedRevision: number,
    idempotencyKey: string,
    options?: {
      baseUrlOverride?: string;
      consentVersion?: string;
      consentAccepted?: boolean;
    }
  ): Promise<CitizenApplication> {
    const operationId = CITIZEN_API_OPERATIONS.APP_SUBMIT.operationId;
    const consentAccepted =
      options?.consentAccepted ??
      Boolean(
        formData.fm07.fm07_accuracy_confirmed &&
          formData.fm07.fm07_terms_accepted &&
          formData.fm07.fm07_privacy_acknowledged
      );
    const consentVersion = (options?.consentVersion ?? CONSENT_NOTICE_VERSION).trim();

    if (consentAccepted !== true || !consentVersion) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Mandatory applicant declarations and consent version are required before finalizing submission.',
        operationId,
        statusCode: 400,
        fieldErrors: { fm07_terms_accepted: 'validation.required' },
      });
    }

    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_SUBMIT,
        () =>
          devSandboxServer.submitApplication(
            accessToken,
            applicationId,
            formData,
            expectedRevision,
            idempotencyKey
          )
      );
    }
    const accountContext = getRegisteredSessionAccountContext(accessToken);
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_SUBMIT,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext,
      pathParams: { applicationId },
      body: {
        consentVersion,
        consentAccepted: true,
      },
      expectedRevision,
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });
  },

  async createPaymentOrder(
    accessToken: string | null,
    applicationId: string,
    idempotencyKey: string,
    options?: PaymentOrderCreateOptions & { baseUrlOverride?: string }
  ): Promise<PaymentOrder> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PAY_CREATE_ORDER,
        () => devSandboxServer.createPaymentOrder(accessToken, applicationId, idempotencyKey)
      );
    }
    const orderBody: Record<string, unknown> = {
      ...(options?.channel ? { channel: options.channel } : {}),
      ...(options?.method ? { method: options.method } : {}),
    };
    return executeRemoteHttpRequest<PaymentOrder>({
      contract: CITIZEN_API_OPERATIONS.PAY_CREATE_ORDER,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      body: orderBody,
      idempotencyKey,
      responseValidator: validatePaymentOrder,
    });
  },

  async executeSimulatedPayment(
    accessToken: string | null,
    paymentId: string,
    outcome: 'SUCCEED' | 'FAIL' | 'EXPIRE' | 'CANCEL',
    idempotencyKey: string,
    options?: SimulatedPaymentOptions & { baseUrlOverride?: string }
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PAY_EXECUTE_SIMULATED,
        () => devSandboxServer.executeSimulatedPayment(accessToken, paymentId, outcome, idempotencyKey)
      );
    }
    if (outcome === 'CANCEL' && options?.attemptId) {
      return citizenApi.cancelPaymentAttempt(accessToken, options.attemptId, idempotencyKey, {
        baseUrlOverride: options.baseUrlOverride,
      });
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.PAY_EXECUTE_SIMULATED,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { paymentId },
      body: {
        outcome,
        ...(options?.channel ? { channel: options.channel } : {}),
        ...(options?.methodGroup ? { methodGroup: options.methodGroup } : {}),
        ...(options?.selectedMethod ? { selectedMethod: options.selectedMethod } : {}),
      },
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });
  },

  /** A11: Cancel an active simulated payment attempt (POST /attempts/:attemptId/cancel). */
  async cancelPaymentAttempt(
    accessToken: string | null,
    attemptId: string,
    idempotencyKey: string,
    options?: { baseUrlOverride?: string }
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PAY_EXECUTE_SIMULATED,
        () => devSandboxServer.executeSimulatedPayment(accessToken, attemptId, 'CANCEL', idempotencyKey)
      );
    }
    const cancelContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.PAY_EXECUTE_SIMULATED,
      authoritativeRef: 'A11-PAYMENT-ATTEMPT-CANCEL',
      ledgerOperationId: 'A11',
      method: 'POST',
      path: '/attempts/:attemptId/cancel',
      authoritativePath: '/attempts/:attemptId/cancel',
      requiresIdempotency: true,
    };
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: cancelContract,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { attemptId },
      body: {},
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });
  },

  /** A12: Retrieve authoritative payment order settlement status (GET /orders/:orderId/status). */
  async getPaymentOrderStatus(
    accessToken: string | null,
    orderId: string,
    signal?: AbortSignal,
    options?: { baseUrlOverride?: string }
  ): Promise<PaymentOrderStatusSnapshot> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PAY_EXECUTE_SIMULATED,
        () => {
          const apps = devSandboxServer.listApplications(accessToken);
          const match = apps.find((a) => a.payment?.paymentId === orderId)?.payment;
          return {
            orderId,
            status: match?.status ?? 'UNPAID',
            receiptNumber: match?.receiptNumber,
            updatedAt: match?.paidAt ?? match?.createdAt,
          };
        },
        signal
      );
    }
    const statusContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.PAY_EXECUTE_SIMULATED,
      authoritativeRef: 'A12-PAYMENT-ORDER-STATUS',
      ledgerOperationId: 'A12',
      method: 'GET',
      path: '/orders/:orderId/status',
      authoritativePath: '/orders/:orderId/status',
      requiresIdempotency: false,
    };
    const snapshot = await executeRemoteHttpRequest<PaymentOrderStatusSnapshot>({
      contract: statusContract,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { orderId },
      signal,
      responseValidator: validatePaymentOrderStatus,
    });
    if (snapshot.orderId !== orderId) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        operationId: statusContract.operationId,
        statusCode: 502,
        message: 'A12 returned a different payment order.',
      });
    }
    return snapshot;
  },

  async getPaymentReceipt(
    accessToken: string | null,
    applicationId: string,
    signal?: AbortSignal,
    options?: { baseUrlOverride?: string; locale?: LanguageCode }
  ): Promise<PaymentReceipt> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(CITIZEN_API_OPERATIONS.PAY_GET_RECEIPT, () => {
        const order = devSandboxServer.getPaymentReceipt(accessToken, applicationId);
        if (!order.receiptNumber || !order.paidAt) throw new ApiClientError({
          code: 'NOT_FOUND', message: 'An issued receipt is unavailable.',
          operationId: CITIZEN_API_OPERATIONS.PAY_GET_RECEIPT.operationId, statusCode: 404,
        });
        const app = devSandboxServer.getApplicationDetail(accessToken, applicationId);
        const tax = order.taxBdt ?? 0;
        return {
          receiptId: order.paymentId,
          receiptRef: order.receiptNumber,
          caseId: applicationId,
          caseRef: app.applicationCode,
          issuedAt: order.paidAt,
          subtotal: order.amountBdt - tax,
          tax,
          total: order.amountBdt,
          currency: order.currency ?? 'BDT',
          status: order.status,
          isSimulated: true as const,
          transactionRef: order.orderReference,
          downloadAllowed: app.allowedActions.includes('VIEW_RECEIPT'),
        };
      }, signal);
    }
    return executeRemoteHttpRequest<PaymentReceipt>({
      contract: CITIZEN_API_OPERATIONS.PAY_GET_RECEIPT,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      query: { locale: options?.locale === 'bn' ? 'BN' : 'EN' },
      signal,
      responseValidator: (raw, opId) => validateHostedPaymentReceipt(raw, opId, applicationId),
    });
  },

  /**
   * V5.4 A27 exact contract: POST /me/requests/{requestId}/response sends
   * { expectedVersion, requestKey, fields: FieldMap<FM08> } and validates RequestView,
   * followed by authorized A17 case readback refresh when RequestView is returned.
   */
  async submitEvidenceRequestResponse(
    accessToken: string | null,
    applicationId: string,
    requestId: string,
    responseNote: string,
    expectedRevision: number,
    idempotencyKey: string,
    options?: EvidenceResponseOptions
  ): Promise<EvidenceRequestResponseView> {
    const operationId = CITIZEN_API_OPERATIONS.EVIDENCE_SUBMIT_RESPONSE.operationId;
    const requestVersion = expectedRevision;
    if (!Number.isSafeInteger(requestVersion) || requestVersion < 1) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Evidence request version is required before submitting a response.',
        operationId,
        statusCode: 400,
        fieldErrors: { expectedVersion: 'validation.required' },
      });
    }
    const responseDocument = options?.responseDocument;
    if (
      responseDocument &&
      (
        responseDocument.parentType !== 'REQUEST_RESPONSE' ||
        responseDocument.parentId !== requestId ||
        responseDocument.fieldId !== 'F-0474' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(responseDocument.fileId) ||
        !Number.isSafeInteger(responseDocument.parentVersion) ||
        responseDocument.parentVersion !== requestVersion
      )
    ) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Evidence response file must be attached to this request at the current version.',
        operationId,
        statusCode: 400,
        fieldErrors: { 'F-0474': 'validation.documentParentMismatch' },
      });
    }
    const trimmedNote = responseNote.trim();
    const unicodeNoteLength = Array.from(trimmedNote).length;
    if (unicodeNoteLength > 2000) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Evidence response note must not exceed 2000 characters.',
        operationId,
        statusCode: 400,
        fieldErrors: { responseNote: 'validation.maxLength' },
      });
    }
    if (!responseDocument && unicodeNoteLength < 3) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Evidence response note must be at least 3 characters.',
        operationId,
        statusCode: 400,
        fieldErrors: { responseNote: 'validation.requiredMin3' },
      });
    }
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      const updatedApp = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.EVIDENCE_SUBMIT_RESPONSE,
        () =>
          devSandboxServer.respondToEvidenceRequest(
            accessToken,
            applicationId,
            requestId,
            responseNote,
            requestVersion,
            idempotencyKey
          )
      );
      return buildEvidenceResponseViewFromApplication(
        updatedApp,
        applicationId,
        requestId,
        operationId
      );
    }

    let fields: Record<string, unknown>;
    try {
      fields = serializeCanonicalFM08Fields({
        responseNote,
        responseDocumentId: options?.responseDocument?.fileId,
      });
    } catch {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Evidence response does not match the canonical FM08 field contract.',
        operationId,
        statusCode: 400,
      });
    }

    const parsed = await executeRemoteHttpRequest<
      | { kind: 'REQUEST_VIEW'; view: EvidenceRequestResponseView }
      | { kind: 'FULL_APP'; app: CitizenApplication }
    >({
      contract: CITIZEN_API_OPERATIONS.EVIDENCE_SUBMIT_RESPONSE,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { requestId },
      body: { fields },
      expectedRevision: requestVersion,
      idempotencyKey,
      responseValidator: (raw, opId) => {
        // Canonical A27 returns RequestView (requestId + status + version/revision, without full formData).
        if (
          typeof raw === 'object' &&
          raw !== null &&
          !Array.isArray(raw) &&
          'requestId' in raw &&
          !('formData' in raw)
        ) {
          const view = validateEvidenceRequestResponseView(raw, opId, requestId);
          if (view.applicationId !== applicationId || view.status === 'OPEN') {
            throw new ApiClientError({
              code: 'UNEXPECTED_RESPONSE',
              message: 'A27 response does not confirm the requested case and submitted evidence.',
              operationId: opId,
              statusCode: 502,
            });
          }
          return { kind: 'REQUEST_VIEW' as const, view };
        }
        const app = validateCitizenApplication(raw, opId);
        if (app.applicationId !== applicationId) {
          throw new ApiClientError({
            code: 'UNEXPECTED_RESPONSE',
            message: 'A27 response belongs to another case.',
            operationId: opId,
            statusCode: 502,
          });
        }
        return { kind: 'FULL_APP' as const, app };
      },
    });

    if (parsed.kind === 'FULL_APP') {
      return buildEvidenceResponseViewFromApplication(
        parsed.app,
        applicationId,
        requestId,
        operationId
      );
    }

    // Refresh authoritative case projection via A17 GET /cases/{applicationId} after RequestView confirmation.
    const refreshedCase = await citizenApi.getApplicationDetail(
      accessToken,
      parsed.view.applicationId || applicationId,
      undefined,
      { baseUrlOverride: options?.baseUrlOverride }
    );
    if (refreshedCase.applicationId !== applicationId) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'A17 refresh returned another case.',
        operationId,
        statusCode: 502,
      });
    }
    return { ...parsed.view, updatedCase: refreshedCase };
  },

  async respondToEvidenceRequest(
    accessToken: string | null,
    applicationId: string,
    requestId: string,
    responseNote: string,
    expectedRevision: number,
    idempotencyKey: string,
    options?: EvidenceResponseOptions
  ): Promise<CitizenApplication> {
    const result = await citizenApi.submitEvidenceRequestResponse(
      accessToken,
      applicationId,
      requestId,
      responseNote,
      expectedRevision,
      idempotencyKey,
      options
    );
    return result.updatedCase!;
  },

  async resubmitReopenedCorrection(
    accessToken: string | null,
    applicationId: string,
    formData: ApplicationFormData,
    expectedRevision: number,
    correctionNote: string | undefined,
    idempotencyKey: string,
    options?: {
      baseUrlOverride?: string;
      formIds?: readonly DraftFormSectionId[];
      consentVersion?: string;
      consentAccepted?: boolean;
    }
  ): Promise<CitizenApplication> {
    const operationId = CITIZEN_API_OPERATIONS.CORRECTION_SUBMIT_REOPENED.operationId;
    const consentAccepted =
      options?.consentAccepted ??
      Boolean(
        formData.fm07.fm07_accuracy_confirmed &&
          formData.fm07.fm07_terms_accepted &&
          formData.fm07.fm07_privacy_acknowledged
      );
    const consentVersion = (options?.consentVersion ?? CONSENT_NOTICE_VERSION).trim();

    const submittedCorrectionNote = correctionNote?.trim() ?? '';
    const existingComments = (formData.fm05.fm05_application_comments ?? '').trim();
    const mergedComments = [existingComments, submittedCorrectionNote]
      .filter((value, index, all) => value && all.indexOf(value) === index)
      .join('\n');
    if (mergedComments.length > 2000) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Correction comments exceed the canonical 2,000-character limit.',
        operationId,
        statusCode: 400,
        fieldErrors: { fm05_application_comments: 'validation.maxLength' },
      });
    }
    const correctionFormData: ApplicationFormData = {
      ...formData,
      fm05: {
        ...formData.fm05,
        fm05_application_comments: mergedComments || formData.fm05.fm05_application_comments,
      },
    };

    if (consentAccepted !== true || !consentVersion) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Mandatory declarations and consent version are required before resubmitting corrections.',
        operationId,
        statusCode: 400,
        fieldErrors: { fm07_terms_accepted: 'validation.required' },
      });
    }

    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.CORRECTION_SUBMIT_REOPENED,
        () =>
          devSandboxServer.resubmitReopenedCorrection(
            accessToken,
            applicationId,
            formData,
            expectedRevision,
            correctionNote,
            idempotencyKey
          )
      );
    }
    // Citizen reopened-correction resubmission executes strictly through canonical Citizen endpoints:
    // A02 PATCH /cases/:applicationId/draft (FM03-FM05 only; FM02 is server-fixed, never FM07) -> A07 GET /cases/:applicationId/preview -> A08 POST /cases/:applicationId/finalize
    // Never invokes Admin-only A56/A57 routes. The correction note is saved through canonical FM05 field F-0267.
    const editableSections =
      options?.formIds && options.formIds.length > 0
        ? options.formIds
        : CANONICAL_DRAFT_FORM_SECTIONS;

    await citizenApi.saveDraft(
      accessToken,
      applicationId,
      correctionFormData,
      expectedRevision,
      {
        baseUrlOverride: options?.baseUrlOverride,
        formIds: submittedCorrectionNote && !editableSections.includes('FM05')
          ? [...editableSections, 'FM05']
          : editableSections,
      }
    );
    const previewApp = await citizenApi.getApplicationPreview(
      accessToken,
      applicationId,
      undefined,
      { baseUrlOverride: options?.baseUrlOverride }
    );
    return citizenApi.submitApplication(
      accessToken,
      applicationId,
      correctionFormData,
      previewApp.revision,
      idempotencyKey,
      {
        baseUrlOverride: options?.baseUrlOverride,
        consentVersion,
        consentAccepted: true,
      }
    );
  },

  /** A80: Retrieve released verification report projection for a case (GET /cases/:applicationId/released-report). */
  async getReleasedReport(
    accessToken: string | null,
    applicationId: string,
    signal?: AbortSignal,
    options?: { baseUrlOverride?: string; locale?: LanguageCode }
  ): Promise<ReleasedReportProjection | null> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REPORT_GET_AUTHORIZED_VIEW,
        () => {
          const app = devSandboxServer.getApplicationDetail(accessToken, applicationId);
          const rep =
            app.reports.find((r) => r.status === 'RELEASED') ??
            app.reports[app.reports.length - 1];
          if (!rep) return null;
          return {
            reportId: rep.reportId,
            applicationId: rep.applicationId,
            reportReference: rep.applicationCode,
            version: rep.version,
            status: rep.status,
            releasedAt: rep.issuedAt,
            withdrawn: rep.status === 'WITHDRAWN' || rep.status === 'REVOKED',
            withdrawalReason: rep.withdrawalNoticeEn,
            fileId: rep.fileId,
            explanationEn: rep.verificationSummaryEn,
            explanationBn: rep.verificationSummaryBn,
            explanationSr: rep.verificationSummarySr,
          };
        },
        signal
      );
    }
    return executeRemoteHttpRequest<ReleasedReportProjection | null>({
      contract: CITIZEN_API_OPERATIONS.REPORT_GET_AUTHORIZED_VIEW,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      query: { locale: options?.locale === 'bn' ? 'BN' : 'EN' },
      signal,
      responseValidator: (raw, opId) => validateReleasedReportProjection(raw, opId, applicationId),
    });
  },

  async listReports(
    accessToken: string | null,
    signal?: AbortSignal,
    options?: { baseUrlOverride?: string; locale?: LanguageCode }
  ): Promise<VerificationReport[]> {
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REPORT_LIST,
        () => devSandboxServer.listReports(accessToken),
        signal
      );
    }
    // Always reconcile against authoritative A80 per-case released-report projections;
    // never trust stale or conflicting embedded `app.reports` entries over A80.
    const applications = await citizenApi.listApplications(accessToken, signal, options);
    const collected: VerificationReport[] = [];
    for (const app of applications) {
      if (
        app.status !== 'REPORT_RELEASED' &&
        !app.allowedActions.includes('VIEW_REPORT') &&
        app.reports.length === 0
      ) {
        continue;
      }
      const projection = await citizenApi.getReleasedReport(
        accessToken,
        app.applicationId,
        signal,
        options
      );
      if (projection) {
        collected.push(mapReleasedProjectionToVerificationReport(projection, app));
      }
    }
    return validateVerificationReportList(collected, CITIZEN_API_OPERATIONS.REPORT_LIST.operationId);
  },

  async getAuthorizedReportView(
    accessToken: string | null,
    reportId: string,
    signal?: AbortSignal,
    options?: { applicationId?: string; baseUrlOverride?: string }
  ): Promise<AuthorizedReportDownload> {
    const operationId = CITIZEN_API_OPERATIONS.REPORT_GET_AUTHORIZED_VIEW.operationId;
    if (SANDBOX_ENABLED && !options?.baseUrlOverride) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REPORT_GET_AUTHORIZED_VIEW,
        () => devSandboxServer.getAuthorizedReportView(accessToken, reportId),
        signal
      );
    }
    const targetApplicationId = options?.applicationId?.trim();
    if (!targetApplicationId) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'An authoritative applicationId is required to retrieve a released verification report.',
        operationId,
        statusCode: 400,
      });
    }
    // Step 1 (A80): GET /cases/:applicationId/released-report
    const projection = await citizenApi.getReleasedReport(
      accessToken,
      targetApplicationId,
      signal,
      options
    );
    if (!projection || projection.reportId !== reportId) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'No matching released verification report is available for this application.',
        operationId,
        statusCode: 404,
      });
    }
    if (projection.withdrawn || projection.status !== 'RELEASED') {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Only actively released verification reports may be downloaded.',
        operationId,
        statusCode: 403,
      });
    }

    if (!projection.fileId) throw new ApiClientError({
      code: 'UNAVAILABLE', message: 'The released report artifact is unavailable.', operationId, statusCode: 503,
    });
    const grant = await fetchHostedFile(accessToken, projection.fileId, 'REPORT', signal, options);
    if (projection.contentHash && await computeFileSha256Hex(grant.blob) !== projection.contentHash) {
      throw new ApiClientError({ code: 'UNEXPECTED_RESPONSE', message: 'Report bytes do not match the released artifact.', operationId, statusCode: 502 });
    }
    const mappedReport = mapReleasedProjectionToVerificationReport(projection);
    return validateAuthorizedReportDownload({
      report: mappedReport, grantExpiresAt: grant.expiresAt,
      contentText: mappedReport.verificationSummaryEn,
      downloadUrl: createHostedBlobUrl(grant.blob, operationId),
      mimeType: grant.mimeType, fileName: grant.filename,
    }, operationId);
  },

  async listNotifications(
    accessToken: string | null,
    signal?: AbortSignal,
    language: LanguageCode = 'en'
  ): Promise<PortalNotification[]> {
    if (SANDBOX_ENABLED) {
      const items = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.NOTIF_LIST,
        () => devSandboxServer.listNotifications(accessToken),
        signal
      );
      return items.map((item) => ({
        notificationId: item.notificationId,
        createdAt: item.createdAt,
        read: item.read,
        title: selectLocalizedText(language, { en: item.titleEn, bn: item.titleBn, sr: item.titleSr }),
        body: selectLocalizedText(language, { en: item.bodyEn, bn: item.bodyBn, sr: item.bodySr }),
        englishFallback:
          isSerbianMissingBackendTranslation(language, item.titleSr) ||
          isSerbianMissingBackendTranslation(language, item.bodySr),
        actionPath: item.actionPath,
      }));
    }
    const contract = CITIZEN_API_OPERATIONS.NOTIF_LIST;
    const items: PortalNotification[] = [];
    const seenIds = new Set<string>();
    const seenCursors = new Set<string>();
    let cursor: string | undefined;
    let expectedTotal: number | undefined;
    do {
      const page = await executeRemoteHttpRequest({
        contract,
        accessToken,
        accountContext: getRegisteredSessionAccountContext(accessToken),
        query: { locale: language === 'bn' ? 'BN' : 'EN', limit: '50', cursor },
        signal,
        responseValidator: validateHostedNoticePage,
      });
      const invalidPage = () =>
        new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'Notice snapshot is incomplete or inconsistent.',
          operationId: contract.operationId,
          statusCode: 502,
        });
      expectedTotal ??= page.total;
      if (page.total !== expectedTotal) throw invalidPage();
      for (const item of page.items) {
        if (seenIds.has(item.noticeId)) throw invalidPage();
        seenIds.add(item.noticeId);
        items.push({
          notificationId: item.noticeId,
          createdAt: item.createdAt,
          read: Boolean(item.readAt),
          title: item.title,
          body: item.body,
          englishFallback: language === 'sr',
        });
      }
      cursor = page.nextCursor;
      if (
        items.length > expectedTotal ||
        (!cursor && items.length !== expectedTotal) ||
        (cursor && (items.length >= expectedTotal || seenCursors.has(cursor)))
      ) {
        throw invalidPage();
      }
      if (cursor) seenCursors.add(cursor);
    } while (cursor);
    return items;
  },

  async markNotificationRead(accessToken: string | null, notificationId: string): Promise<void> {
    if (SANDBOX_ENABLED) {
      await runSandboxOperation(CITIZEN_API_OPERATIONS.NOTIF_MARK_READ, () =>
        devSandboxServer.markNotificationRead(accessToken, notificationId)
      );
      return;
    }
    const requestKey = createIdempotencyKey('notice-read');
    await executeRemoteHttpRequest<void>({
      contract: CITIZEN_API_OPERATIONS.NOTIF_MARK_READ,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { notificationId },
      body: { requestKey },
      idempotencyKey: requestKey,
      responseValidator: (raw, operationId) =>
        validateNoticeReadConfirmation(raw, operationId, notificationId),
    });
  },

  async markAllNotificationsRead(
    accessToken: string | null,
    language: LanguageCode = 'en'
  ): Promise<void> {
    if (SANDBOX_ENABLED) {
      await runSandboxOperation(CITIZEN_API_OPERATIONS.NOTIF_MARK_ALL_READ, () =>
        devSandboxServer.markAllNotificationsRead(accessToken)
      );
      return;
    }
    // A66 is per notice; take a complete authorized snapshot before mutating it.
    const snapshot = await citizenApi.listNotifications(accessToken, undefined, language);
    for (const item of snapshot) {
      if (!item.read) await citizenApi.markNotificationRead(accessToken, item.notificationId);
    }
  },

  async readProfilePreferences(
    accessToken: string | null,
    signal?: AbortSignal
  ): Promise<HostedAccountPreferences> {
    const contract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.PROFILE_UPDATE,
      operationId: 'A85',
      ledgerOperationId: 'A85',
      method: 'GET',
      requiresIdempotency: false,
      requiresRevisionCheck: false,
    };
    return executeRemoteHttpRequest({
      contract,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      signal,
      responseValidator: validateHostedAccountPreferences,
    });
  },

  async updateProfile(
    accessToken: string | null,
    payload: {
      fullNameEn?: string;
      fullNameBn?: string;
      phone?: string;
      preferredLanguage?: LanguageCode;
      representativeTitle?: string;
    },
    hosted?: { user: AuthUserProfile; before: HostedAccountPreferences; requestKey: string }
  ): Promise<AuthUserProfile> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(CITIZEN_API_OPERATIONS.PROFILE_UPDATE, () =>
        devSandboxServer.updateProfile(accessToken, payload)
      );
    }
    const contract = CITIZEN_API_OPERATIONS.PROFILE_UPDATE;
    // A20 cannot update managed identity or verified contacts. Those require their own verified flow.
    const language =
      payload.preferredLanguage === 'en' ? 'EN' : payload.preferredLanguage === 'bn' ? 'BN' : null;
    if (
      !hosted ||
      !language ||
      !hosted.before.allowedActions.includes('A20') ||
      (hosted.user.clientReference && hosted.before.clientRef !== hosted.user.clientReference) ||
      (payload.fullNameEn !== undefined && payload.fullNameEn !== hosted.user.fullNameEn) ||
      (payload.fullNameBn !== undefined && payload.fullNameBn !== hosted.user.fullNameBn) ||
      (payload.phone !== undefined && payload.phone !== hosted.user.phone) ||
      (payload.representativeTitle !== undefined &&
        payload.representativeTitle !== hosted.user.representativeTitle)
    ) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        operationId: contract.operationId,
        statusCode: 422,
        message: 'Only an authorized EN/BN preference change is supported by A20.',
      });
    }
    const updated = await executeRemoteHttpRequest({
      contract,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      body: { preferredLanguage: language },
      idempotencyKey: hosted.requestKey,
      expectedRevision: hosted.before.revision,
      responseValidator: validateHostedAccountPreferences,
    });
    const readback = await citizenApi.readProfilePreferences(accessToken);
    confirmHostedPreferenceWrite(hosted.before, updated, readback, language, contract.operationId);
    return { ...hosted.user, preferredLanguage: language === 'BN' ? 'bn' : 'en' };
  },
};

