import { appConfig } from '../../app/configuration/env';
import { isValidClaimOrClientReference } from '../../app/configuration/sessionRules';
import { isValidPassport } from '../../utilities/validation';
import {
  detectSessionInvalidationFromError,
  executeRemoteHttpRequest,
  notifySessionInvalidated,
  subscribeToSessionInvalidation,
  ApiClientError,
} from '../client/httpClient';
import { managedAuthClient } from '../client/managedAuthClient';
import { CITIZEN_API_OPERATIONS, type ApiOperationContract } from '../contracts/operations';
import {
  validateAuthClaimRecoveryResponse,
  validateAuthRecoveryConfirmResponse,
  validateAuthRecoveryRequestResponse,
  validateAuthRegisterResponse,
  validateAuthResendVerificationResponse,
  validateAuthSession,
  validateAuthUserProfile,
  validateAuthorizedDocumentPreview,
  validateAuthorizedReportDownload,
  validateCitizenApplication,
  validateCitizenApplicationList,
  validateClaimActivationResponse,
  validateCompanyRosterCitizen,
  validateCompanyRosterList,
  validateDashboardSummary,
  validateNotificationItem,
  validateNotificationList,
  validatePaymentOrder,
  validateReferenceDataset,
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
  AuthorizedDocumentPreview,
  AuthorizedReportDownload,
  CitizenApplication,
  CompanyRosterCitizen,
  DashboardSummary,
  DocumentSlotCode,
  DocumentUploadPayload,
  LanguageCode,
  NotificationItem,
  PaymentOrder,
  PublishedWellbeingArticle,
  ReferenceDataset,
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
      query: locale ? { locale: locale.toUpperCase() } : undefined,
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
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.DOC_UPLOAD,
        () =>
          devSandboxServer.uploadDocument(
            accessToken,
            applicationId,
            slotCode,
            fileMeta,
            expectedRevision
          )
      );
    }

    let requestBody: FormData | Omit<DocumentUploadPayload, 'file'> = {
      fileName: fileMeta.fileName,
      mimeType: fileMeta.mimeType,
      fileSizeBytes: fileMeta.fileSizeBytes,
    };

    if (fileMeta.file && typeof FormData !== 'undefined') {
      const formData = new FormData();
      formData.append('file', fileMeta.file, fileMeta.fileName);
      formData.append('slotCode', slotCode);
      formData.append('fileName', fileMeta.fileName);
      formData.append('mimeType', fileMeta.mimeType);
      formData.append('fileSizeBytes', String(fileMeta.fileSizeBytes));
      requestBody = formData;
    }

    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.DOC_UPLOAD,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId, slotCode },
      body: requestBody,
      expectedRevision,
      idempotencyKey,
      responseValidator: validateCitizenApplication,
    });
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
      pathParams: { applicationId, documentId },
      expectedRevision,
      responseValidator: validateCitizenApplication,
    });
  },

  async getAuthorizedDocumentPreview(
    accessToken: string | null,
    applicationId: string,
    documentId: string,
    signal?: AbortSignal
  ): Promise<AuthorizedDocumentPreview> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.DOC_GET_AUTHORIZED_PREVIEW,
        () => devSandboxServer.getAuthorizedDocumentPreview(accessToken, applicationId, documentId),
        signal
      );
    }
    return executeRemoteHttpRequest<AuthorizedDocumentPreview>({
      contract: CITIZEN_API_OPERATIONS.DOC_GET_AUTHORIZED_PREVIEW,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { applicationId, documentId },
      signal,
      responseValidator: validateAuthorizedDocumentPreview,
    });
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
    signal?: AbortSignal
  ): Promise<NotificationItem[]> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.NOTIF_LIST,
        () => devSandboxServer.listNotifications(accessToken),
        signal
      );
    }
    return executeRemoteHttpRequest<NotificationItem[]>({
      contract: CITIZEN_API_OPERATIONS.NOTIF_LIST,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      signal,
      responseValidator: validateNotificationList,
    });
  },

  async markNotificationRead(
    accessToken: string | null,
    notificationId: string
  ): Promise<NotificationItem> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.NOTIF_MARK_READ,
        () => devSandboxServer.markNotificationRead(accessToken, notificationId)
      );
    }
    return executeRemoteHttpRequest<NotificationItem>({
      contract: CITIZEN_API_OPERATIONS.NOTIF_MARK_READ,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      pathParams: { notificationId },
      responseValidator: validateNotificationItem,
    });
  },

  async markAllNotificationsRead(accessToken: string | null): Promise<void> {
    if (SANDBOX_ENABLED) {
      await runSandboxOperation(
        CITIZEN_API_OPERATIONS.NOTIF_MARK_ALL_READ,
        () => devSandboxServer.markAllNotificationsRead(accessToken)
      );
      return;
    }
    await executeRemoteHttpRequest<void>({
      contract: CITIZEN_API_OPERATIONS.NOTIF_MARK_ALL_READ,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      expectVoid: true,
      responseValidator: validateVoidResponse,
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
    }
  ): Promise<AuthUserProfile> {
    if (SANDBOX_ENABLED) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PROFILE_UPDATE,
        () => devSandboxServer.updateProfile(accessToken, payload)
      );
    }
    return executeRemoteHttpRequest<AuthUserProfile>({
      contract: CITIZEN_API_OPERATIONS.PROFILE_UPDATE,
      accessToken,
      accountContext: getRegisteredSessionAccountContext(accessToken),
      body: payload,
      responseValidator: validateAuthUserProfile,
    });
  },
};
