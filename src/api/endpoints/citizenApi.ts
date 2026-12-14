import { appConfig } from '../../app/configuration/env';
import { isValidClaimOrClientReference } from '../../app/configuration/sessionRules';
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
import { CITIZEN_API_OPERATIONS, type ApiOperationContract } from '../contracts/operations';
import {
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
  validateCitizenApplication,
  validateCitizenApplicationList,
  validateClaimActivationResponse,
  validateCompanyRosterCitizen,
  validateCompanyRosterList,
  validateDashboardSummary,
  validateFileGrantDescriptor,
  validateHostedNoticePage,
  validateNoticeReadConfirmation,
  validatePaymentOrder,
  validateReferenceDataset,
  validateHostedReferencePage,
  mergeHostedReferenceLocales,
  type HostedReferenceOption,
  type HostedReferencePage,
  validateUploadBytesReceipt,
  validateUploadStageDescriptor,
  validateVerificationReportList,
  validateVoidResponse,
  validateWellbeingArticles,
} from '../contracts/runtimeValidators';
import type {
  AccountType,
  ApplicationFormData,
  AuthClaimRecoveryRequest,
  AuthClaimRecoveryResponse,
  AuthLoginPayload,
  AuthRecoveryConfirmResponse,
  AuthRecoveryRequestResponse,
  AuthResendVerificationResponse,
  AuthSession,
  AuthUserProfile,
  HostedAccountPreferences,
  AuthorizedDocumentPreview,
  AuthorizedReportDownload,
  CitizenApplication,
  CompanyRosterCitizen,
  CompanyRosterCitizenUpdatePayload,
  DashboardSummary,
  DocumentSlotCode,
  DocumentUploadPayload,
  FileGrantDescriptor,
  LanguageCode,
  PortalNotification,
  PaymentOrder,
  PublishedWellbeingArticle,
  ReferenceDataset,
  ReferenceSetQuery,
  ReferenceSetResponse,
  UploadStageDescriptor,
  VerificationReport,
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

export const citizenApi = {
  async getReferenceDatasets(
    signal?: AbortSignal,
    locale?: LanguageCode,
    accessToken?: string | null
  ): Promise<ReferenceDataset> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
        () => devSandboxServer.getReferenceDatasets(),
        signal
      );
    }
    return executeRemoteHttpRequest<ReferenceDataset>({
      contract: CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      query: { locale: (locale ?? 'en').toUpperCase() },
      signal,
      responseValidator: validateReferenceDataset,
    });
  },

  async getReferenceSet(
    query: ReferenceSetQuery,
    accessToken?: string | null,
    signal?: AbortSignal
  ): Promise<ReferenceSetResponse> {
    const locale = query.locale ?? 'en';
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
        () => devSandboxServer.getReferenceSet(accessToken, query.set, query.parentId, locale),
        signal
      );
    }
    // Verified public A62 catalog names; do not assume fixture trade/city/document IDs exist in SQL.
    const supported: Partial<Record<ReferenceSetQuery['set'], string>> = {
      divisions: 'project_division',
      districts: 'project_district',
      nationalities: 'project_country',
    };
    const set = supported[query.set];
    const scopedSetContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
      path: '/reference/:set',
      authoritativePath: null,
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
          pathParams: { set },
          query: { locale: language, parent: query.parentId, limit: '50', cursor, version },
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
            (query.parentId && item.parentCode !== query.parentId)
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
    return {
      set: query.set,
      parentId: query.parentId,
      locale,
      items: mergeHostedReferenceLocales(en, bn, scopedSetContract.operationId),
    };
  },

  async getWellbeingContent(
    signal?: AbortSignal,
    locale?: LanguageCode
  ): Promise<readonly PublishedWellbeingArticle[]> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
        () => devSandboxServer.getWellbeingArticles(),
        signal
      );
    }
    return executeRemoteHttpRequest<readonly PublishedWellbeingArticle[]>({
      contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
      query: { locale: locale === 'bn' ? 'BN' : 'EN' },
      signal,
      responseValidator: validateWellbeingArticles,
    });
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
    // Reconciled session restoration:
    // - When Supabase Managed Auth is active (with or without Supabase Edge apiBaseUrl),
    //   always validate via managedAuthClient (/auth/v1/user + A78 /session/access).
    //   Never store bearer tokens in localStorage/sessionStorage or invent a fake cookie service.
    // - When an authoritative first-party HttpOnly cookie gateway is configured (non-Supabase
    //   apiBaseUrl with credentialsMode === 'include'), restore cleanly via cookie-authenticated GET.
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
    payload: { claimCode: string; passportNumber: string; email: string; otpCode: string },
    idempotencyKey: string
  ): Promise<{ session: AuthSession; claimedApplicationId?: string }> {
    if (SANDBOX_ENABLED) {
      const result = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_CLAIM_AND_ACTIVATE,
        () => devSandboxServer.claimAndActivateCitizen(payload)
      );
      registerSessionAccountContext(result.session);
      await persistSandboxHttpOnlyCookie(result.session);
      return result;
    }
    const result = await executeRemoteHttpRequest({
      contract: CITIZEN_API_OPERATIONS.AUTH_CLAIM_AND_ACTIVATE,
      body: payload,
      idempotencyKey,
      responseValidator: validateClaimActivationResponse,
    });
    registerSessionAccountContext(result.session);
    return result;
  },

  async recoverClaimActivation(
    payload: AuthClaimRecoveryRequest,
    idempotencyKey: string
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

    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_CLAIM_RECOVER,
        () => devSandboxServer.recoverClaimActivation(payload, idempotencyKey)
      );
    }
    // Reconciled A18 public contract: clientRef + requestKey (plus optional passportNumber)
    return executeRemoteHttpRequest<AuthClaimRecoveryResponse>({
      contract: CITIZEN_API_OPERATIONS.AUTH_CLAIM_RECOVER,
      body: {
        clientRef: trimmedRef,
        clientReference: trimmedRef,
        requestKey: idempotencyKey,
        ...(trimmedPassport ? { passportNumber: trimmedPassport } : {}),
      },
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
    signal?: AbortSignal
  ): Promise<DashboardSummary> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.DASHBOARD_GET_SUMMARY,
        () => devSandboxServer.getDashboardSummary(accessToken),
        signal
      );
    }
    return executeRemoteHttpRequest<DashboardSummary>({
      contract: CITIZEN_API_OPERATIONS.DASHBOARD_GET_SUMMARY,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      signal,
      responseValidator: validateDashboardSummary,
    });
  },

  async listCompanyRoster(
    accessToken: string | null,
    signal?: AbortSignal
  ): Promise<CompanyRosterCitizen[]> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.COMPANY_LIST_ROSTER,
        () => devSandboxServer.listCompanyRoster(accessToken),
        signal
      );
    }
    return executeRemoteHttpRequest<CompanyRosterCitizen[]>({
      contract: CITIZEN_API_OPERATIONS.COMPANY_LIST_ROSTER,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      signal,
      responseValidator: validateCompanyRosterList,
    });
  },

  async addCompanyRosterCitizen(
    accessToken: string | null,
    payload: {
      fullNameEn: string;
      fullNameBn: string;
      passportNumber: string;
      nidNumber: string;
      phone: string;
      email: string;
      tradeCategory: string;
    },
    idempotencyKey: string
  ): Promise<CompanyRosterCitizen> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN,
        () => devSandboxServer.addCompanyRosterCitizen(accessToken, payload, idempotencyKey)
      );
    }
    return executeRemoteHttpRequest<CompanyRosterCitizen>({
      contract: CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      body: payload,
      idempotencyKey,
      responseValidator: validateCompanyRosterCitizen,
    });
  },

  async updateCompanyRosterCitizen(
    accessToken: string | null,
    citizenId: string,
    payload: CompanyRosterCitizenUpdatePayload,
    idempotencyKey: string
  ): Promise<CompanyRosterCitizen> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN,
        () => devSandboxServer.updateCompanyRosterCitizen(accessToken, citizenId, payload)
      );
    }
    const updateContract: ApiOperationContract = {
      ...CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN,
      method: 'PATCH',
      path: '/company/roster/:citizenId',
      authoritativePath: null,
    };
    return executeRemoteHttpRequest<CompanyRosterCitizen>({
      contract: updateContract,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { citizenId },
      body: payload,
      idempotencyKey,
      responseValidator: validateCompanyRosterCitizen,
    });
  },

  async listApplications(
    accessToken: string | null,
    signal?: AbortSignal
  ): Promise<CitizenApplication[]> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_LIST,
        () => devSandboxServer.listApplications(accessToken),
        signal
      );
    }
    return executeRemoteHttpRequest<CitizenApplication[]>({
      contract: CITIZEN_API_OPERATIONS.APP_LIST,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      signal,
      responseValidator: validateCitizenApplicationList,
    });
  },

  async getApplicationDetail(
    accessToken: string | null,
    applicationId: string,
    signal?: AbortSignal
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
        () => devSandboxServer.getApplicationDetail(accessToken, applicationId),
        signal
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      signal,
      responseValidator: validateCitizenApplication,
    });
  },

  async createDraft(
    accessToken: string | null,
    payload: { citizenRosterId?: string; initialFormData?: Partial<ApplicationFormData> },
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_CREATE_DRAFT,
        () => devSandboxServer.createDraft(accessToken, payload, idempotencyKey)
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_CREATE_DRAFT,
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
    expectedRevision: number
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_SAVE_DRAFT,
        () => devSandboxServer.saveDraft(accessToken, applicationId, formData, expectedRevision)
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_SAVE_DRAFT,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      body: { formData },
      expectedRevision,
      responseValidator: validateCitizenApplication,
    });
  },

  async cancelDraft(
    accessToken: string | null,
    applicationId: string,
    expectedRevision: number,
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_CANCEL_DRAFT,
        () => devSandboxServer.cancelDraft(accessToken, applicationId, expectedRevision)
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_CANCEL_DRAFT,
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
      authoritativePath: null,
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
      authoritativePath: null,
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

  async removeDocument(
    accessToken: string | null,
    applicationId: string,
    documentId: string,
    expectedRevision: number
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED) {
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

    const accountContext = getRegisteredSessionAccountContext(accessToken);

    // Step 1 (A50): POST /files/:fileId/grant
    const grant = await executeRemoteHttpRequest<FileGrantDescriptor>({
      contract: CITIZEN_API_OPERATIONS.DOC_GET_AUTHORIZED_PREVIEW,
      baseUrlOverride: options?.baseUrlOverride,
      accessToken,
      accountContext,
      pathParams: { fileId: documentId },
      body: { applicationId },
      signal,
      responseValidator: validateFileGrantDescriptor,
    });

    if (grant.fileId !== documentId || grant.applicationId !== applicationId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'A50 file grant scope does not match requested document or application.',
        operationId,
        statusCode: 403,
      });
    }

    assertSafeRemoteRequestOrigin(grant.fetchUrl, {
      authRequired: true,
      hasBearerToken: Boolean(accessToken),
      operationId,
    });

    // Step 2 (A71): GET authorized binary bytes from grant.fetchUrl
    const fetchHeaders: Record<string, string> = {
      Accept: grant.mimeType || '*/*',
      'x-client-info': `owbd-citizen/${appConfig.appVersion}`,
    };
    if (accessToken) {
      fetchHeaders.Authorization = `Bearer ${accessToken}`;
    }
    if (appConfig.supabaseAnonKey) {
      fetchHeaders.apikey = appConfig.supabaseAnonKey;
    }

    const byteRes = await fetch(grant.fetchUrl, {
      method: 'GET',
      headers: fetchHeaders,
      credentials: 'omit',
      redirect: 'error',
      signal,
    });
    if (!byteRes.ok) {
      let errBody: unknown = {};
      try {
        const errText = await byteRes.text();
        errBody = errText ? JSON.parse(errText) : {};
      } catch {
        // Ignore non-JSON error
      }
      const normalized = normalizeApiErrorEnvelope(errBody, byteRes.status, operationId);
      const invalidationReason = detectSessionInvalidationFromError(
        CITIZEN_API_OPERATIONS.DOC_GET_AUTHORIZED_PREVIEW,
        normalized
      );
      if (invalidationReason) {
        notifySessionInvalidated(invalidationReason);
      }
      throw new ApiClientError(normalized);
    }

    const blob = await byteRes.blob();
    if (!blob || blob.size <= 0) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'A71 file grant endpoint returned an empty binary stream.',
        operationId,
        statusCode: 502,
      });
    }

    const typedBlob =
      blob.type === grant.mimeType ? blob : new Blob([blob], { type: grant.mimeType });
    const previewUrl =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(typedBlob)
        : undefined;

    return validateAuthorizedDocumentPreview(
      {
        documentId: grant.fileId,
        applicationId: grant.applicationId,
        slotCode: grant.slotCode ?? 'DOC_SUPPORTING',
        fileName: grant.fileName,
        mimeType: grant.mimeType,
        fileSizeBytes: grant.fileSizeBytes || typedBlob.size,
        version: 1,
        status: 'UPLOADED',
        uploadedAt: new Date().toISOString(),
        previewSummary: `${grant.fileName} (${grant.mimeType})`,
        grantExpiresAt: grant.expiresAt,
        grantToken: grant.grantToken,
        downloadAllowed: grant.downloadAllowed,
        byteLength: typedBlob.size,
        ...(previewUrl ? { previewUrl } : {}),
      },
      operationId
    );
  },

  async submitApplication(
    accessToken: string | null,
    applicationId: string,
    formData: ApplicationFormData,
    expectedRevision: number,
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED) {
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
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_SUBMIT,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      body: { formData },
      expectedRevision,
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });
  },

  async createPaymentOrder(
    accessToken: string | null,
    applicationId: string,
    idempotencyKey: string
  ): Promise<PaymentOrder> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PAY_CREATE_ORDER,
        () => devSandboxServer.createPaymentOrder(accessToken, applicationId, idempotencyKey)
      );
    }
    return executeRemoteHttpRequest<PaymentOrder>({
      contract: CITIZEN_API_OPERATIONS.PAY_CREATE_ORDER,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      idempotencyKey,
      responseValidator: validatePaymentOrder,
    });
  },

  async executeSimulatedPayment(
    accessToken: string | null,
    paymentId: string,
    outcome: 'SUCCEED' | 'FAIL' | 'EXPIRE' | 'CANCEL',
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PAY_EXECUTE_SIMULATED,
        () => devSandboxServer.executeSimulatedPayment(accessToken, paymentId, outcome, idempotencyKey)
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.PAY_EXECUTE_SIMULATED,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { paymentId },
      body: { outcome },
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });
  },

  async getPaymentReceipt(
    accessToken: string | null,
    applicationId: string,
    signal?: AbortSignal
  ): Promise<PaymentOrder> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PAY_GET_RECEIPT,
        () => devSandboxServer.getPaymentReceipt(accessToken, applicationId),
        signal
      );
    }
    return executeRemoteHttpRequest<PaymentOrder>({
      contract: CITIZEN_API_OPERATIONS.PAY_GET_RECEIPT,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      signal,
      responseValidator: validatePaymentOrder,
    });
  },

  async respondToEvidenceRequest(
    accessToken: string | null,
    applicationId: string,
    requestId: string,
    responseNote: string,
    expectedRevision: number,
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.EVIDENCE_SUBMIT_RESPONSE,
        () =>
          devSandboxServer.respondToEvidenceRequest(
            accessToken,
            applicationId,
            requestId,
            responseNote,
            expectedRevision,
            idempotencyKey
          )
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.EVIDENCE_SUBMIT_RESPONSE,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId, requestId },
      body: { responseNote },
      expectedRevision,
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });
  },

  async resubmitReopenedCorrection(
    accessToken: string | null,
    applicationId: string,
    formData: ApplicationFormData,
    expectedRevision: number,
    correctionNote: string | undefined,
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED) {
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
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.CORRECTION_SUBMIT_REOPENED,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId },
      body: { formData, correctionNote },
      expectedRevision,
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });
  },

  async listReports(
    accessToken: string | null,
    signal?: AbortSignal
  ): Promise<VerificationReport[]> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REPORT_LIST,
        () => devSandboxServer.listReports(accessToken),
        signal
      );
    }
    return executeRemoteHttpRequest<VerificationReport[]>({
      contract: CITIZEN_API_OPERATIONS.REPORT_LIST,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      signal,
      responseValidator: validateVerificationReportList,
    });
  },

  async getAuthorizedReportView(
    accessToken: string | null,
    reportId: string,
    signal?: AbortSignal
  ): Promise<AuthorizedReportDownload> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REPORT_GET_AUTHORIZED_VIEW,
        () => devSandboxServer.getAuthorizedReportView(accessToken, reportId),
        signal
      );
    }
    return executeRemoteHttpRequest<AuthorizedReportDownload>({
      contract: CITIZEN_API_OPERATIONS.REPORT_GET_AUTHORIZED_VIEW,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { reportId },
      signal,
      responseValidator: validateAuthorizedReportDownload,
    });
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
