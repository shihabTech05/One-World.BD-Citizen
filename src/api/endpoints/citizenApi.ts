import { appConfig } from '../../app/configuration/env';
import { executeRemoteHttpRequest } from '../client/httpClient';
import { CITIZEN_API_OPERATIONS } from '../contracts/operations';
import type {
  AccountType,
  ApplicationFormData,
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

export const citizenApi = {
  async getReferenceDatasets(signal?: AbortSignal): Promise<ReferenceDataset> {
    if (appConfig.useDevSandbox) {
      await simulateLatency(signal);
      return devSandboxServer.getReferenceDatasets();
    }
    return executeRemoteHttpRequest<ReferenceDataset>({
      contract: CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
      signal,
    });
  },

  async getWellbeingContent(signal?: AbortSignal): Promise<readonly PublishedWellbeingArticle[]> {
    if (appConfig.useDevSandbox) {
      await simulateLatency(signal);
      return devSandboxServer.getWellbeingArticles();
    }
    return executeRemoteHttpRequest<readonly PublishedWellbeingArticle[]>({
      contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
      signal,
    });
  },

  async login(payload: { email: string; password: string }): Promise<AuthSession> {
    if (appConfig.useDevSandbox) {
      await simulateLatency();
      return devSandboxServer.login(payload.email, payload.password);
    }
    return executeRemoteHttpRequest<AuthSession>({
      contract: CITIZEN_API_OPERATIONS.AUTH_LOGIN,
      body: payload,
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
      await simulateLatency();
      return devSandboxServer.register(payload);
    }
    return executeRemoteHttpRequest({
      contract: CITIZEN_API_OPERATIONS.AUTH_REGISTER,
      body: payload,
      idempotencyKey,
    });
  },

  async verifyContact(payload: { email: string; otpCode: string }): Promise<AuthSession> {
    if (appConfig.useDevSandbox) {
      await simulateLatency();
      return devSandboxServer.verifyContact(payload.email, payload.otpCode);
    }
    return executeRemoteHttpRequest<AuthSession>({
      contract: CITIZEN_API_OPERATIONS.AUTH_VERIFY_CONTACT,
      body: payload,
    });
  },

  async requestRecovery(payload: { email: string }): Promise<{ accepted: boolean }> {
    if (appConfig.useDevSandbox) {
      await simulateLatency();
      return devSandboxServer.requestRecovery(payload.email);
    }
    return executeRemoteHttpRequest({
      contract: CITIZEN_API_OPERATIONS.AUTH_REQUEST_RECOVERY,
      body: payload,
    });
  },

  async claimAndActivateCitizen(
    payload: { claimCode: string; passportNumber: string; email: string; otpCode: string },
    idempotencyKey: string
  ): Promise<{ session: AuthSession; claimedApplicationId?: string }> {
    if (appConfig.useDevSandbox) {
      await simulateLatency();
      return devSandboxServer.claimAndActivateCitizen(payload);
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
      return;
    }
    await executeRemoteHttpRequest<void>({
      contract: CITIZEN_API_OPERATIONS.AUTH_LOGOUT,
      accessToken,
    });
  },

  async getDashboardSummary(
    accessToken: string | null,
    signal?: AbortSignal
  ): Promise<DashboardSummary> {
    if (appConfig.useDevSandbox) {
      await simulateLatency(signal);
      return devSandboxServer.getDashboardSummary(accessToken);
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
      await simulateLatency(signal);
      return devSandboxServer.listCompanyRoster(accessToken);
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
      await simulateLatency();
      return devSandboxServer.addCompanyRosterCitizen(accessToken, payload, idempotencyKey);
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
      await simulateLatency(signal);
      return devSandboxServer.listApplications(accessToken);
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
      await simulateLatency(signal);
      return devSandboxServer.getApplicationDetail(accessToken, applicationId);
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
      await simulateLatency();
      return devSandboxServer.createDraft(accessToken, payload, idempotencyKey);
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
      await simulateLatency();
      return devSandboxServer.saveDraft(accessToken, applicationId, formData, expectedRevision);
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
      await simulateLatency();
      return devSandboxServer.cancelDraft(accessToken, applicationId, expectedRevision);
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
      await simulateLatency();
      return devSandboxServer.uploadDocument(
        accessToken,
        applicationId,
        slotCode,
        fileMeta,
        expectedRevision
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
      await simulateLatency();
      return devSandboxServer.removeDocument(
        accessToken,
        applicationId,
        documentId,
        expectedRevision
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
      await simulateLatency();
      return devSandboxServer.submitApplication(
        accessToken,
        applicationId,
        formData,
        expectedRevision,
        idempotencyKey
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
      await simulateLatency();
      return devSandboxServer.createPaymentOrder(accessToken, applicationId, idempotencyKey);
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
      await simulateLatency();
      return devSandboxServer.executeSimulatedPayment(accessToken, paymentId, outcome, idempotencyKey);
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
      await simulateLatency();
      return devSandboxServer.respondToEvidenceRequest(
        accessToken,
        applicationId,
        requestId,
        responseNote,
        expectedRevision,
        idempotencyKey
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
      await simulateLatency(signal);
      return devSandboxServer.listReports(accessToken);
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
      await simulateLatency(signal);
      return devSandboxServer.listNotifications(accessToken);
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
      await simulateLatency();
      return devSandboxServer.markNotificationRead(accessToken, notificationId);
    }
    return executeRemoteHttpRequest<NotificationItem>({
      contract: CITIZEN_API_OPERATIONS.NOTIF_MARK_READ,
      accessToken,
      pathParams: { notificationId },
    });
  },

  async markAllNotificationsRead(accessToken: string | null): Promise<void> {
    if (appConfig.useDevSandbox) {
      await simulateLatency();
      devSandboxServer.markAllNotificationsRead(accessToken);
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
      await simulateLatency();
      return devSandboxServer.updateProfile(accessToken, payload);
    }
    return executeRemoteHttpRequest<AuthUserProfile>({
      contract: CITIZEN_API_OPERATIONS.PROFILE_UPDATE,
      accessToken,
      body: payload,
    });
  },
};
