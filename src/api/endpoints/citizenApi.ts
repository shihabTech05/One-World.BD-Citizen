import { appConfig } from '../../app/configuration/env';
import {
  detectSessionInvalidationFromError,
  executeRemoteHttpRequest,
  notifySessionInvalidated,
  ApiClientError,
} from '../client/httpClient';
import { CITIZEN_API_OPERATIONS, type ApiOperationContract } from '../contracts/operations';
import type {
  AccountType,
  ApplicationFormData,
  AuthLoginPayload,
  AuthRecoveryConfirmResponse,
  AuthRecoveryRequestResponse,
  AuthResendVerificationResponse,
  AuthSession,
  AuthUserProfile,
  CitizenApplication,
  CompanyRosterCitizen,
  DashboardSummary,
  DocumentSlotCode,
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
  async getReferenceDatasets(signal?: AbortSignal): Promise<ReferenceDataset> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
        () => devSandboxServer.getReferenceDatasets(),
        signal
      );
    }
    return executeRemoteHttpRequest<ReferenceDataset>({
      contract: CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
      signal,
    });
  },

  async getWellbeingContent(signal?: AbortSignal): Promise<readonly PublishedWellbeingArticle[]> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
        () => devSandboxServer.getWellbeingArticles(),
        signal
      );
    }
    return executeRemoteHttpRequest<readonly PublishedWellbeingArticle[]>({
      contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
      signal,
    });
  },

  async login(payload: AuthLoginPayload): Promise<AuthSession> {
    const identifier = (payload.identifier || payload.email || '').trim();
    if (appConfig.useDevSandbox) {
      const session = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_LOGIN,
        () => devSandboxServer.login(identifier, payload.password)
      );
      await persistSandboxHttpOnlyCookie(session);
      return session;
    }
    return executeRemoteHttpRequest<AuthSession>({
      contract: CITIZEN_API_OPERATIONS.AUTH_LOGIN,
      body: {
        identifier,
        ...(identifier.includes('@') ? { email: identifier } : {}),
        password: payload.password,
      },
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
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_REGISTER,
        () => devSandboxServer.register(payload)
      );
    }
    return executeRemoteHttpRequest({
      contract: CITIZEN_API_OPERATIONS.AUTH_REGISTER,
      body: payload,
      idempotencyKey,
    });
  },

  async verifyContact(payload: { email: string; otpCode: string }): Promise<AuthSession> {
    if (appConfig.useDevSandbox) {
      const session = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_VERIFY_CONTACT,
        () => devSandboxServer.verifyContact(payload.email, payload.otpCode)
      );
      await persistSandboxHttpOnlyCookie(session);
      return session;
    }
    return executeRemoteHttpRequest<AuthSession>({
      contract: CITIZEN_API_OPERATIONS.AUTH_VERIFY_CONTACT,
      body: payload,
    });
  },

  async resendVerification(
    payload: { email: string },
    idempotencyKey: string
  ): Promise<AuthResendVerificationResponse> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_RESEND_VERIFICATION,
        () => devSandboxServer.resendVerification(payload.email)
      );
    }
    return executeRemoteHttpRequest<AuthResendVerificationResponse>({
      contract: CITIZEN_API_OPERATIONS.AUTH_RESEND_VERIFICATION,
      body: payload,
      idempotencyKey,
    });
  },

  async requestRecovery(payload: { identifier: string }): Promise<AuthRecoveryRequestResponse> {
    const identifier = payload.identifier.trim();
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_REQUEST_RECOVERY,
        () => devSandboxServer.requestRecovery(identifier)
      );
    }
    return executeRemoteHttpRequest<AuthRecoveryRequestResponse>({
      contract: CITIZEN_API_OPERATIONS.AUTH_REQUEST_RECOVERY,
      body: {
        identifier,
        ...(identifier.includes('@') ? { email: identifier } : {}),
      },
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
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY,
        () => devSandboxServer.confirmRecovery(payload, idempotencyKey)
      );
    }
    return executeRemoteHttpRequest<AuthRecoveryConfirmResponse>({
      contract: CITIZEN_API_OPERATIONS.AUTH_CONFIRM_RECOVERY,
      body: payload,
      idempotencyKey,
    });
  },

  async getSession(
    accessToken?: string | null,
    signal?: AbortSignal
  ): Promise<AuthSession | null> {
    if (appConfig.useDevSandbox) {
      await simulateLatency(signal);
      if (accessToken) {
        return devSandboxServer.getSession(accessToken);
      }
      return readSandboxHttpOnlyCookie(signal);
    }
    if (appConfig.configurationStatus !== 'CONFIGURED_REMOTE') {
      return null;
    }
    try {
      return await executeRemoteHttpRequest<AuthSession>({
        contract: CITIZEN_API_OPERATIONS.AUTH_GET_SESSION,
        accessToken,
        signal,
        suppressSessionInvalidation: true,
      });
    } catch (error) {
      if (error instanceof ApiClientError && error.shape.code === 'UNAUTHORIZED') {
        return null;
      }
      throw error;
    }
  },

  async refreshSession(accessToken?: string | null): Promise<AuthSession> {
    if (appConfig.useDevSandbox) {
      const refreshed = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION,
        () => devSandboxServer.refreshSession(accessToken)
      );
      await persistSandboxHttpOnlyCookie(refreshed);
      return refreshed;
    }
    return executeRemoteHttpRequest<AuthSession>({
      contract: CITIZEN_API_OPERATIONS.AUTH_REFRESH_SESSION,
      accessToken,
      suppressSessionInvalidation: true,
    });
  },

  async claimAndActivateCitizen(
    payload: { claimCode: string; passportNumber: string; email: string; otpCode: string },
    idempotencyKey: string
  ): Promise<{ session: AuthSession; claimedApplicationId?: string }> {
    if (appConfig.useDevSandbox) {
      const result = await runSandboxOperation(
        CITIZEN_API_OPERATIONS.AUTH_CLAIM_AND_ACTIVATE,
        () => devSandboxServer.claimAndActivateCitizen(payload)
      );
      await persistSandboxHttpOnlyCookie(result.session);
      return result;
    }
    return executeRemoteHttpRequest({
      contract: CITIZEN_API_OPERATIONS.AUTH_CLAIM_AND_ACTIVATE,
      body: payload,
      idempotencyKey,
    });
  },

  async logout(accessToken: string | null): Promise<void> {
    if (appConfig.useDevSandbox) {
      devSandboxServer.logout(accessToken);
      await clearSandboxHttpOnlyCookie();
      return;
    }
    await executeRemoteHttpRequest<void>({
      contract: CITIZEN_API_OPERATIONS.AUTH_LOGOUT,
      accessToken,
      suppressSessionInvalidation: true,
    });
  },

  async getDashboardSummary(
    accessToken: string | null,
    signal?: AbortSignal
  ): Promise<DashboardSummary> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.DASHBOARD_GET_SUMMARY,
        () => devSandboxServer.getDashboardSummary(accessToken),
        signal
      );
    }
    return executeRemoteHttpRequest<DashboardSummary>({
      contract: CITIZEN_API_OPERATIONS.DASHBOARD_GET_SUMMARY,
      accessToken,
      signal,
    });
  },

  async listCompanyRoster(
    accessToken: string | null,
    signal?: AbortSignal
  ): Promise<CompanyRosterCitizen[]> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.COMPANY_LIST_ROSTER,
        () => devSandboxServer.listCompanyRoster(accessToken),
        signal
      );
    }
    return executeRemoteHttpRequest<CompanyRosterCitizen[]>({
      contract: CITIZEN_API_OPERATIONS.COMPANY_LIST_ROSTER,
      accessToken,
      signal,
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
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN,
        () => devSandboxServer.addCompanyRosterCitizen(accessToken, payload, idempotencyKey)
      );
    }
    return executeRemoteHttpRequest<CompanyRosterCitizen>({
      contract: CITIZEN_API_OPERATIONS.COMPANY_ADD_ROSTER_CITIZEN,
      accessToken,
      body: payload,
      idempotencyKey,
    });
  },

  async listApplications(
    accessToken: string | null,
    signal?: AbortSignal
  ): Promise<CitizenApplication[]> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_LIST,
        () => devSandboxServer.listApplications(accessToken),
        signal
      );
    }
    return executeRemoteHttpRequest<CitizenApplication[]>({
      contract: CITIZEN_API_OPERATIONS.APP_LIST,
      accessToken,
      signal,
    });
  },

  async getApplicationDetail(
    accessToken: string | null,
    applicationId: string,
    signal?: AbortSignal
  ): Promise<CitizenApplication> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
        () => devSandboxServer.getApplicationDetail(accessToken, applicationId),
        signal
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
      accessToken,
      pathParams: { applicationId },
      signal,
    });
  },

  async createDraft(
    accessToken: string | null,
    payload: { citizenRosterId?: string; initialFormData?: Partial<ApplicationFormData> },
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_CREATE_DRAFT,
        () => devSandboxServer.createDraft(accessToken, payload, idempotencyKey)
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_CREATE_DRAFT,
      accessToken,
      body: payload,
      idempotencyKey,
    });
  },

  async saveDraft(
    accessToken: string | null,
    applicationId: string,
    formData: ApplicationFormData,
    expectedRevision: number
  ): Promise<CitizenApplication> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_SAVE_DRAFT,
        () => devSandboxServer.saveDraft(accessToken, applicationId, formData, expectedRevision)
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_SAVE_DRAFT,
      accessToken,
      pathParams: { applicationId },
      body: { formData },
      expectedRevision,
    });
  },

  async cancelDraft(
    accessToken: string | null,
    applicationId: string,
    expectedRevision: number,
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.APP_CANCEL_DRAFT,
        () => devSandboxServer.cancelDraft(accessToken, applicationId, expectedRevision)
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.APP_CANCEL_DRAFT,
      accessToken,
      pathParams: { applicationId },
      expectedRevision,
      idempotencyKey,
    });
  },

  async uploadDocument(
    accessToken: string | null,
    applicationId: string,
    slotCode: DocumentSlotCode,
    fileMeta: { fileName: string; mimeType: string; fileSizeBytes: number },
    expectedRevision: number,
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (appConfig.useDevSandbox) {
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
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.DOC_UPLOAD,
      accessToken,
      pathParams: { applicationId, slotCode },
      body: fileMeta,
      expectedRevision,
      idempotencyKey,
    });
  },

  async removeDocument(
    accessToken: string | null,
    applicationId: string,
    documentId: string,
    expectedRevision: number
  ): Promise<CitizenApplication> {
    if (appConfig.useDevSandbox) {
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
      pathParams: { applicationId, documentId },
      expectedRevision,
    });
  },

  async submitApplication(
    accessToken: string | null,
    applicationId: string,
    formData: ApplicationFormData,
    expectedRevision: number,
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (appConfig.useDevSandbox) {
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
      pathParams: { applicationId },
      body: { formData },
      expectedRevision,
      idempotencyKey,
    });
  },

  async createPaymentOrder(
    accessToken: string | null,
    applicationId: string,
    idempotencyKey: string
  ): Promise<PaymentOrder> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PAY_CREATE_ORDER,
        () => devSandboxServer.createPaymentOrder(accessToken, applicationId, idempotencyKey)
      );
    }
    return executeRemoteHttpRequest<PaymentOrder>({
      contract: CITIZEN_API_OPERATIONS.PAY_CREATE_ORDER,
      accessToken,
      pathParams: { applicationId },
      idempotencyKey,
    });
  },

  async executeSimulatedPayment(
    accessToken: string | null,
    paymentId: string,
    outcome: 'SUCCEED' | 'FAIL' | 'EXPIRE' | 'CANCEL',
    idempotencyKey: string
  ): Promise<CitizenApplication> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PAY_EXECUTE_SIMULATED,
        () => devSandboxServer.executeSimulatedPayment(accessToken, paymentId, outcome, idempotencyKey)
      );
    }
    return executeRemoteHttpRequest<CitizenApplication>({
      contract: CITIZEN_API_OPERATIONS.PAY_EXECUTE_SIMULATED,
      accessToken,
      pathParams: { paymentId },
      body: { outcome },
      idempotencyKey,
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
    if (appConfig.useDevSandbox) {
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
      pathParams: { applicationId, requestId },
      body: { responseNote },
      expectedRevision,
      idempotencyKey,
    });
  },

  async listReports(
    accessToken: string | null,
    signal?: AbortSignal
  ): Promise<VerificationReport[]> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.REPORT_LIST,
        () => devSandboxServer.listReports(accessToken),
        signal
      );
    }
    return executeRemoteHttpRequest<VerificationReport[]>({
      contract: CITIZEN_API_OPERATIONS.REPORT_LIST,
      accessToken,
      signal,
    });
  },

  async listNotifications(
    accessToken: string | null,
    signal?: AbortSignal
  ): Promise<NotificationItem[]> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.NOTIF_LIST,
        () => devSandboxServer.listNotifications(accessToken),
        signal
      );
    }
    return executeRemoteHttpRequest<NotificationItem[]>({
      contract: CITIZEN_API_OPERATIONS.NOTIF_LIST,
      accessToken,
      signal,
    });
  },

  async markNotificationRead(
    accessToken: string | null,
    notificationId: string
  ): Promise<NotificationItem> {
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.NOTIF_MARK_READ,
        () => devSandboxServer.markNotificationRead(accessToken, notificationId)
      );
    }
    return executeRemoteHttpRequest<NotificationItem>({
      contract: CITIZEN_API_OPERATIONS.NOTIF_MARK_READ,
      accessToken,
      pathParams: { notificationId },
    });
  },

  async markAllNotificationsRead(accessToken: string | null): Promise<void> {
    if (appConfig.useDevSandbox) {
      await runSandboxOperation(
        CITIZEN_API_OPERATIONS.NOTIF_MARK_ALL_READ,
        () => devSandboxServer.markAllNotificationsRead(accessToken)
      );
      return;
    }
    await executeRemoteHttpRequest<void>({
      contract: CITIZEN_API_OPERATIONS.NOTIF_MARK_ALL_READ,
      accessToken,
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
    if (appConfig.useDevSandbox) {
      return runSandboxOperation(
        CITIZEN_API_OPERATIONS.PROFILE_UPDATE,
        () => devSandboxServer.updateProfile(accessToken, payload)
      );
    }
    return executeRemoteHttpRequest<AuthUserProfile>({
      contract: CITIZEN_API_OPERATIONS.PROFILE_UPDATE,
      accessToken,
      body: payload,
    });
  },
};
