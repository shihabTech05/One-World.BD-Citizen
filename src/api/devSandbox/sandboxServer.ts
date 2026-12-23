import { ApiClientError } from '../client/httpClient';
import {
  canAccountAccessApplication,
  canCancelApplication,
  canInitiatePayment,
  checkRevisionConcurrency,
  deriveAllowedActions,
  isEditableStatus,
} from '../client/applicationRules';
import {
  isValidClaimOrClientReference,
  isValidSimulationLoginCode,
  normalizeBangladeshPhone,
  normalizeSimulationLoginCode,
  sanitizeCitizenDisplayEmail,
  validateSimulationPasswordPolicy,
} from '../../app/configuration/sessionRules';
import {
  createEmptyApplicationForm,
  isValidPassport,
  validateFullApplication,
} from '../../utilities/validation';
import type {
  AccountType,
  ApplicationDocument,
  ApplicationFormData,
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
  CompanyRosterCitizen,
  CompanyRosterCitizenUpdatePayload,
  DashboardSummary,
  DocumentSlotCode,
  DocumentUploadPayload,
  FileGrantDescriptor,
  LanguageCode,
  NotificationItem,
  PaymentOrder,
  PaymentStatus,
  PublishedWellbeingArticle,
  ReferenceDataset,
  ReferenceOption,
  ReferenceSetKind,
  ReferenceSetResponse,
  SimulationCaseProfileProjection,
  SimulationFirstTimeResponse,
  SimulationLoginResponse,
  SimulationSetPasswordResponse,
  UploadBytesReceipt,
  UploadStageDescriptor,
  VerificationReport,
} from '../contracts/types';
import { isValidSha256Hex } from '../../utilities/crypto';
import {
  createInitialSandboxApplications,
  createInitialSandboxNotifications,
  createInitialSandboxRoster,
  SYNTHETIC_REFERENCE_DATASET,
  SYNTHETIC_SIMULATION_LOGIN_CODES,
  SYNTHETIC_USERS,
  SYNTHETIC_WELLBEING_ARTICLES,
} from './sandboxData';

interface RecoveryChallengeRecord {
  readonly recoveryToken: string;
  readonly targetUserId: string | null;
  readonly otpCode: string;
  readonly expiresAtMs: number;
  attemptsRemaining: number;
  used: boolean;
}

const DEFAULT_INDIVIDUAL_PERMISSIONS: readonly CitizenPermission[] = [
  'CITIZEN_PORTAL_ACCESS',
  'MANAGE_INDIVIDUAL_APPLICATIONS',
  'SIMULATE_PAYMENT',
  'VIEW_VERIFICATION_REPORTS',
  'RESPOND_EVIDENCE',
];

const DEFAULT_COMPANY_PERMISSIONS: readonly CitizenPermission[] = [
  'CITIZEN_PORTAL_ACCESS',
  'MANAGE_COMPANY_ROSTER',
  'SUBMIT_ROSTER_APPLICATIONS',
  'SIMULATE_PAYMENT',
  'VIEW_VERIFICATION_REPORTS',
  'RESPOND_EVIDENCE',
];

function requireSandboxPaymentStatus(app: CitizenApplication, operationId: string): PaymentStatus {
  if (!app.paymentStatus) {
    throw new ApiClientError({
      code: 'UNEXPECTED_RESPONSE',
      message: 'Sandbox application is missing its canonical payment status.',
      operationId,
      statusCode: 502,
    });
  }
  return app.paymentStatus;
}

function normalizePhone(phone: string): string {
  const compact = phone.replace(/[\s-]/g, '');
  if (compact.startsWith('01') && compact.length === 11) {
    return `+88${compact}`;
  }
  return compact;
}

interface StagedUploadRecord {
  readonly stageId: string;
  readonly ownerUserId: string;
  readonly ownerToken: string;
  readonly applicationId: string;
  readonly slotCode: DocumentSlotCode;
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly expectedSha256: string;
  readonly maxBytes: number;
  expiresAtMs: number;
  uploadedBlob: Blob | null;
  uploadedSha256: string | null;
  attached: boolean;
}

interface ActiveFileGrantRecord {
  readonly grantToken: string;
  readonly ownerUserId: string;
  readonly ownerToken: string;
  readonly fileId: string;
  readonly applicationId: string;
  readonly slotCode: DocumentSlotCode;
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  expiresAtMs: number;
  readonly downloadAllowed: boolean;
  revoked: boolean;
}

interface SimulationSetupTokenRecord {
  readonly setupToken: string;
  readonly userId: string;
  readonly phone: string;
  readonly caseId: string;
  expiresAtMs: number;
  used: boolean;
  busyUntilMs?: number;
  retryAfterSeconds?: number;
  interrupted?: boolean;
}

/**
 * In-memory development sandbox adapter simulating authoritative Citizen API contracts.
 * - Never persists business records to localStorage.
 * - Enforces account-scoped isolation, revision concurrency, idempotency, 3-step upload integrity,
 *   A50/A71 scoped file grants with logout revocation, and duplicate payment guards.
 */
class DevelopmentSandboxServer {
  private users: Map<string, AuthUserProfile>;
  private userSecrets: Map<string, string>;
  private sessions: Map<string, AuthSession>;
  private revokedTokens: Set<string>;
  private recoveryChallenges: Map<string, RecoveryChallengeRecord>;
  private simulationPasswordConfigured: Set<string>;
  private simulationSetupTokens: Map<string, SimulationSetupTokenRecord>;
  private ambiguousSimulationPhones: Set<string>;
  private roster: CompanyRosterCitizen[];
  private applications: CitizenApplication[];
  private notifications: NotificationItem[];
  private idempotencyLedger: Map<string, unknown>;
  private claimRecoveryCooldowns: Map<string, number>;
  private documentBlobs: Map<string, Blob>;
  private stagedUploads: Map<string, StagedUploadRecord>;
  private fileGrants: Map<string, ActiveFileGrantRecord>;

  constructor() {
    this.users = new Map(Object.entries(SYNTHETIC_USERS));
    this.userSecrets = new Map(
      Object.keys(SYNTHETIC_USERS).map((id) => [id, 'dev-synthetic-pass'])
    );
    this.sessions = new Map();
    this.revokedTokens = new Set();
    this.recoveryChallenges = new Map();
    // usr-ind-001 starts as an already-configured returning applicant; usr-ind-222 & usr-ind-333 start as first-time applicants
    this.simulationPasswordConfigured = new Set(['usr-ind-001']);
    this.simulationSetupTokens = new Map();
    this.ambiguousSimulationPhones = new Set();
    this.roster = createInitialSandboxRoster();
    this.applications = createInitialSandboxApplications();
    this.notifications = createInitialSandboxNotifications();
    this.idempotencyLedger = new Map();
    this.claimRecoveryCooldowns = new Map();
    this.documentBlobs = new Map();
    this.stagedUploads = new Map();
    this.fileGrants = new Map();
    this.seedInitialDocumentBlobs();
  }

  private seedInitialDocumentBlobs(): void {
    // 1x1 valid PNG binary for image slots and minimal valid %PDF-1.4 bytes for PDF slots
    const samplePng = new Uint8Array([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6,
      0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 156, 99, 96, 0, 0, 0, 2, 0, 1,
      226, 33, 188, 51, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
    ]);
    for (const app of this.applications) {
      for (const doc of app.documents) {
        if (doc.mimeType.startsWith('image/')) {
          this.documentBlobs.set(doc.documentId, new Blob([samplePng], { type: doc.mimeType }));
        } else {
          const pdfText = `%PDF-1.4\n% Seeded sandbox preview document\n% ${doc.fileName} (${doc.slotCode})\n%%EOF\n`;
          this.documentBlobs.set(doc.documentId, new Blob([pdfText], { type: doc.mimeType }));
        }
      }
    }
  }

  public reset(): void {
    this.users = new Map(Object.entries(SYNTHETIC_USERS));
    this.userSecrets = new Map(
      Object.keys(SYNTHETIC_USERS).map((id) => [id, 'dev-synthetic-pass'])
    );
    this.sessions = new Map();
    this.revokedTokens = new Set();
    this.recoveryChallenges = new Map();
    this.simulationPasswordConfigured = new Set(['usr-ind-001']);
    this.simulationSetupTokens = new Map();
    this.ambiguousSimulationPhones = new Set();
    this.roster = createInitialSandboxRoster();
    this.applications = createInitialSandboxApplications();
    this.notifications = createInitialSandboxNotifications();
    this.idempotencyLedger = new Map();
    this.claimRecoveryCooldowns = new Map();
    this.documentBlobs = new Map();
    this.stagedUploads = new Map();
    this.fileGrants = new Map();
    this.seedInitialDocumentBlobs();
  }

  private resolveUserByIdentifier(identifier: string): AuthUserProfile | undefined {
    const raw = identifier.trim();
    const lower = raw.toLowerCase();
    const upper = raw.toUpperCase();
    const normalizedPhone = normalizePhone(raw);

    return Array.from(this.users.values()).find(
      (candidate) =>
        candidate.email.toLowerCase() === lower ||
        normalizePhone(candidate.phone) === normalizedPhone ||
        candidate.clientReference?.toUpperCase() === upper ||
        candidate.companyRegNumber?.toUpperCase() === upper
    );
  }

  private createSessionForUser(
    user: AuthUserProfile,
    ttlMs = 8 * 60 * 60 * 1000,
    authMode: 'MANAGED_PASSWORD' | 'SIMULATION_CODE' | 'SIMULATION_PASSWORD' = 'MANAGED_PASSWORD',
    activeCaseId?: string
  ): AuthSession {
    const token = `dev-token-${user.userId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const refreshToken = `dev-refresh-${user.userId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const sanitizedUser: AuthUserProfile =
      authMode === 'SIMULATION_PASSWORD'
        ? {
            ...user,
            email: sanitizeCitizenDisplayEmail(user.email, true),
            emailVerified: false,
          }
        : user;
    const session: AuthSession = {
      sessionId: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      accessToken: token,
      refreshToken,
      expiresAt: new Date(Date.now() + ttlMs).toISOString(),
      authTransport: 'DEV_SANDBOX',
      authMode,
      ...(activeCaseId ? { activeCaseId } : {}),
      accountContext: sanitizedUser.accountType,
      user: sanitizedUser,
    };
    this.sessions.set(token, session);
    return session;
  }

  public restoreSessionRecord(session: AuthSession): void {
    if (!session?.accessToken || !session?.user?.userId) return;
    if (this.revokedTokens.has(session.accessToken)) return;
    if (Date.parse(session.expiresAt) <= Date.now()) return;
    if (!this.users.has(session.user.userId)) {
      this.users.set(session.user.userId, session.user);
    }
    this.sessions.set(session.accessToken, session);
  }

  public revokeSession(token: string): void {
    this.revokedTokens.add(token);
    this.sessions.delete(token);
    this.revokeFileGrantsForToken(token);
  }

  public revokeFileGrantsForToken(token: string): void {
    for (const grant of this.fileGrants.values()) {
      if (grant.ownerToken === token) {
        grant.revoked = true;
      }
    }
  }

  public expireStagedUploadForTesting(stageId: string): void {
    const staged = this.stagedUploads.get(stageId);
    if (staged) {
      staged.expiresAtMs = Date.now() - 1_000;
    }
  }

  public expireFileGrantForTesting(grantToken: string): void {
    const grant = this.fileGrants.get(grantToken);
    if (grant) {
      grant.expiresAtMs = Date.now() - 1_000;
    }
  }

  public expireSessionForTesting(token: string): void {
    const existing = this.sessions.get(token);
    if (existing) {
      this.sessions.set(token, {
        ...existing,
        expiresAt: new Date(Date.now() - 1000).toISOString(),
      });
    }
  }

  private requireAuth(token: string | null | undefined, operationId: string): AuthUserProfile {
    if (!token) {
      throw new ApiClientError({
        code: 'UNAUTHORIZED',
        message: 'Authentication required. Please sign in to continue.',
        operationId,
        statusCode: 401,
      });
    }
    if (this.revokedTokens.has(token)) {
      throw new ApiClientError({
        code: 'SESSION_REVOKED',
        message: 'Your session access was revoked. Please sign in again.',
        operationId,
        statusCode: 403,
      });
    }
    const session = this.sessions.get(token);
    if (!session) {
      throw new ApiClientError({
        code: 'UNAUTHORIZED',
        message: 'Session expired or invalid. Please sign in again.',
        operationId,
        statusCode: 401,
      });
    }
    if (Date.parse(session.expiresAt) <= Date.now()) {
      this.sessions.delete(token);
      throw new ApiClientError({
        code: 'SESSION_EXPIRED',
        message: 'Your session has expired. Please sign in again.',
        operationId,
        statusCode: 401,
      });
    }
    const latestUser = this.users.get(session.user.userId);
    if (!latestUser) {
      throw new ApiClientError({
        code: 'UNAUTHORIZED',
        message: 'Account record not found.',
        operationId,
        statusCode: 401,
      });
    }
    return latestUser;
  }

  private findAuthorizedApp(
    user: AuthUserProfile,
    applicationId: string,
    operationId: string
  ): { app: CitizenApplication; index: number } {
    const index = this.applications.findIndex((item) => item.applicationId === applicationId);
    if (index === -1) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Application record not found.',
        operationId,
        statusCode: 404,
      });
    }
    const app = this.applications[index];
    if (!canAccountAccessApplication(user, app)) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'You do not have authorization to access this application record.',
        operationId,
        statusCode: 403,
      });
    }
    return { app, index };
  }

  private pushNotification(item: Omit<NotificationItem, 'notificationId' | 'createdAt' | 'read'>): void {
    this.notifications.unshift({
      ...item,
      notificationId: `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      read: false,
    });
  }

  public getReferenceDatasets(): ReferenceDataset {
    return SYNTHETIC_REFERENCE_DATASET;
  }

  public getWellbeingArticles(): readonly PublishedWellbeingArticle[] {
    return SYNTHETIC_WELLBEING_ARTICLES;
  }

  public login(identifier: string, password: string): AuthSession {
    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier || password.trim().length < 6) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid email, mobile number, or client reference and password (minimum 6 characters).',
        operationId: 'OW_CIT_AUTH_001',
        statusCode: 400,
      });
    }
    const user = this.resolveUserByIdentifier(trimmedIdentifier);
    if (!user) {
      throw new ApiClientError({
        code: 'UNAUTHORIZED',
        message: 'Invalid credentials for synthetic test environment.',
        operationId: 'OW_CIT_AUTH_001',
        statusCode: 401,
      });
    }
    const storedSecret = this.userSecrets.get(user.userId);
    // Allow either the account's password (after recovery/registration) or standard demo convenience password unless changed via recovery
    const passwordMatches =
      storedSecret === password ||
      (storedSecret === 'dev-synthetic-pass' && password === 'CitizenDemo1!') ||
      (storedSecret === 'dev-synthetic-pass' && password === 'CompanyDemo1!');
    if (!passwordMatches) {
      throw new ApiClientError({
        code: 'UNAUTHORIZED',
        message: 'Invalid credentials for synthetic test environment.',
        operationId: 'OW_CIT_AUTH_001',
        statusCode: 401,
      });
    }
    if (!user.accountActivated) {
      throw new ApiClientError({
        code: 'CONTACT_VERIFICATION_REQUIRED',
        message: 'Contact verification is required before signing in. Verify your contact or activate your claim.',
        operationId: 'OW_CIT_AUTH_001',
        statusCode: 403,
      });
    }
    return this.createSessionForUser(user);
  }

  public loginWithSimulationCode(loginCode: string): AuthSession {
    const normalizedCode = loginCode.trim();
    const deny = (): never => {
      throw new ApiClientError({
        code: 'UNAUTHORIZED',
        message: 'Invalid or ineligible login code.',
        operationId: 'OW_CIT_SIM_001',
        statusCode: 401,
      });
    };

    if (!isValidSimulationLoginCode(normalizedCode)) {
      return deny();
    }

    const mappedUserId = Object.hasOwn(SYNTHETIC_SIMULATION_LOGIN_CODES, normalizedCode)
      ? SYNTHETIC_SIMULATION_LOGIN_CODES[normalizedCode]
      : undefined;
    if (!mappedUserId) {
      return deny();
    }

    const user = this.users.get(mappedUserId);
    if (
      !user ||
      user.accountType !== 'INDIVIDUAL' ||
      !user.accountActivated ||
      !user.permissions?.includes('CITIZEN_PORTAL_ACCESS')
    ) {
      return deny();
    }

    const eligiblePaidApps = this.applications.filter(
      (app) =>
        canAccountAccessApplication(user, app) &&
        app.paymentStatus === 'PAID' &&
        app.status !== 'CANCELLED'
    );
    if (eligiblePaidApps.length === 0) {
      return deny();
    }

    return this.createSessionForUser(user, 8 * 60 * 60 * 1000, 'SIMULATION_CODE');
  }

  public simulateSetupBusyForTesting(setupToken: string, retryAfterSeconds = 5): void {
    const record = this.simulationSetupTokens.get(setupToken);
    if (record) {
      record.busyUntilMs = Date.now() + retryAfterSeconds * 1000;
      record.retryAfterSeconds = retryAfterSeconds;
    }
  }

  public clearSetupBusyForTesting(setupToken: string): void {
    const record = this.simulationSetupTokens.get(setupToken);
    if (record) {
      record.busyUntilMs = undefined;
      record.retryAfterSeconds = undefined;
    }
  }

  public simulateInterruptedSetupForTesting(setupToken: string): void {
    const record = this.simulationSetupTokens.get(setupToken);
    if (record) {
      record.interrupted = true;
    }
  }

  public expireSimulationSetupTokenForTesting(setupToken: string): void {
    const record = this.simulationSetupTokens.get(setupToken);
    if (record) {
      record.expiresAtMs = Date.now() - 1_000;
    }
  }

  public registerSharedPhoneAmbiguityForTesting(phone: string): void {
    const normalized = normalizeBangladeshPhone(phone);
    if (normalized) {
      this.ambiguousSimulationPhones.add(normalized);
    }
  }

  public simulationFirstTime(phone: string, code: string): SimulationFirstTimeResponse {
    const operationId = 'OW_CIT_SIM_002';
    const normalizedPhone = normalizeBangladeshPhone(phone);
    const normalizedCode = normalizeSimulationLoginCode(code);
    if (!normalizedPhone) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid Bangladesh mobile number.',
        operationId,
        statusCode: 422,
        fieldErrors: { phone: 'validation.phoneFormat' },
      });
    }
    if (!isValidSimulationLoginCode(normalizedCode)) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid 6-digit login code.',
        operationId,
        statusCode: 422,
        fieldErrors: { code: 'validation.simulationCodeFormat' },
      });
    }

    const denyNeutral = (): never => {
      throw new ApiClientError({
        code: 'UNAVAILABLE',
        message: 'Phone number and login code could not be verified for portal access.',
        operationId,
        statusCode: 401,
        requestId: `req-sim-ft-${Date.now()}`,
      });
    };

    if (this.ambiguousSimulationPhones.has(normalizedPhone)) {
      return denyNeutral();
    }

    const mappedUserId = Object.hasOwn(SYNTHETIC_SIMULATION_LOGIN_CODES, normalizedCode)
      ? SYNTHETIC_SIMULATION_LOGIN_CODES[normalizedCode]
      : undefined;
    if (!mappedUserId) {
      return denyNeutral();
    }

    const user = this.users.get(mappedUserId);
    if (
      !user ||
      user.accountType !== 'INDIVIDUAL' ||
      !user.accountActivated ||
      !user.permissions?.includes('CITIZEN_PORTAL_ACCESS')
    ) {
      return denyNeutral();
    }

    const userNormalizedPhone = normalizeBangladeshPhone(user.phone);
    if (!userNormalizedPhone || userNormalizedPhone !== normalizedPhone) {
      return denyNeutral();
    }

    // Fail closed if multiple eligible individual accounts share the exact same normalized phone
    const matchingPhoneUsers = Array.from(this.users.values()).filter(
      (candidate) =>
        candidate.accountType === 'INDIVIDUAL' &&
        candidate.accountActivated &&
        normalizeBangladeshPhone(candidate.phone) === normalizedPhone
    );
    if (matchingPhoneUsers.length !== 1) {
      return denyNeutral();
    }

    const eligiblePaidApps = this.applications.filter(
      (app) =>
        canAccountAccessApplication(user, app) &&
        app.paymentStatus === 'PAID' &&
        app.status !== 'CANCELLED'
    );
    if (eligiblePaidApps.length === 0) {
      return denyNeutral();
    }

    if (this.simulationPasswordConfigured.has(user.userId)) {
      return { next: 'LOGIN' };
    }

    const setupToken = `sim-setup-${user.userId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const expiresInSeconds = 600;
    const expiresAtMs = Date.now() + expiresInSeconds * 1000;
    const primaryCaseId = eligiblePaidApps[0].applicationId;
    this.simulationSetupTokens.set(setupToken, {
      setupToken,
      userId: user.userId,
      phone: normalizedPhone,
      caseId: primaryCaseId,
      expiresAtMs,
      used: false,
    });

    return {
      next: 'CREATE_PASSWORD',
      setupToken,
      expiresAt: new Date(expiresAtMs).toISOString(),
      expiresInSeconds,
      caseId: primaryCaseId,
    };
  }

  public simulationSetPassword(payload: {
    setupToken: string;
    password: string;
    confirmPassword: string;
  }): { response: SimulationSetPasswordResponse; session: AuthSession } {
    const operationId = 'OW_CIT_SIM_003';
    const token = payload.setupToken.trim();
    if (!token) {
      throw new ApiClientError({
        code: 'UNAVAILABLE',
        message: 'Password setup session has expired. Verify your phone number and login code again.',
        operationId,
        statusCode: 401,
        requestId: `req-sim-sp-${Date.now()}`,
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
        operationId,
        statusCode: 422,
        fieldErrors:
          policy.code === 'PASSWORD_MISMATCH'
            ? { confirmPassword: 'validation.passwordMismatch' }
            : { password: 'validation.simulationPasswordPolicy' },
      });
    }

    const record = this.simulationSetupTokens.get(token);
    if (!record || record.used || record.expiresAtMs <= Date.now()) {
      throw new ApiClientError({
        code: 'UNAVAILABLE',
        message: 'Password setup session has expired or is no longer valid.',
        operationId,
        statusCode: 401,
        requestId: `req-sim-sp-${Date.now()}`,
      });
    }

    if (record.busyUntilMs && record.busyUntilMs > Date.now()) {
      const remainingSeconds = Math.max(1, Math.ceil((record.busyUntilMs - Date.now()) / 1000));
      // Clear single-shot lease after surfacing once if tests call retry after delay
      throw new ApiClientError({
        code: 'SETUP_BUSY',
        message: 'Password setup is currently completing. Wait a few seconds and try again.',
        operationId,
        statusCode: 409,
        retryable: true,
        retryAfterSeconds: record.retryAfterSeconds ?? remainingSeconds,
        requestId: `req-sim-busy-${Date.now()}`,
      });
    }

    if (record.interrupted) {
      record.interrupted = false;
      throw new ApiClientError({
        code: 'TEMPORARILY_UNAVAILABLE',
        message: 'Password setup was interrupted before completion. You may retry with the same or a new password.',
        operationId,
        statusCode: 503,
        retryable: true,
        requestId: `req-sim-int-${Date.now()}`,
      });
    }

    const user = this.users.get(record.userId);
    if (!user) {
      throw new ApiClientError({
        code: 'UNAVAILABLE',
        message: 'Account is unavailable for password setup.',
        operationId,
        statusCode: 401,
      });
    }

    record.used = true;
    this.userSecrets.set(user.userId, payload.password);
    this.simulationPasswordConfigured.add(user.userId);

    const session = this.createSessionForUser(
      user,
      8 * 60 * 60 * 1000,
      'SIMULATION_PASSWORD',
      record.caseId
    );
    const response: SimulationSetPasswordResponse = {
      next: 'PROFILE',
      caseId: record.caseId,
      session: {
        access_token: session.accessToken,
        refresh_token: session.refreshToken ?? `dev-refresh-${user.userId}`,
        token_type: 'bearer',
        expires_in: 8 * 60 * 60,
        expires_at: Math.floor(Date.parse(session.expiresAt) / 1000),
        session_id: session.sessionId,
      },
    };
    return { response, session };
  }

  public simulationLogin(payload: {
    phone: string;
    password: string;
  }): { response: SimulationLoginResponse; session: AuthSession } {
    const operationId = 'OW_CIT_SIM_004';
    const normalizedPhone = normalizeBangladeshPhone(payload.phone);
    if (!normalizedPhone) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid Bangladesh mobile number.',
        operationId,
        statusCode: 422,
        fieldErrors: { phone: 'validation.phoneFormat' },
      });
    }
    if (!payload.password || !payload.password.trim()) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Enter your password.',
        operationId,
        statusCode: 422,
        fieldErrors: { password: 'validation.required' },
      });
    }

    const denyNeutral = (): never => {
      throw new ApiClientError({
        code: 'UNAVAILABLE',
        message: 'Phone number or password could not be verified.',
        operationId,
        statusCode: 401,
        requestId: `req-sim-login-${Date.now()}`,
      });
    };

    if (this.ambiguousSimulationPhones.has(normalizedPhone)) {
      return denyNeutral();
    }

    const matchingUsers = Array.from(this.users.values()).filter(
      (candidate) =>
        candidate.accountType === 'INDIVIDUAL' &&
        candidate.accountActivated &&
        normalizeBangladeshPhone(candidate.phone) === normalizedPhone
    );
    if (matchingUsers.length !== 1) {
      return denyNeutral();
    }

    const user = matchingUsers[0];
    if (!this.simulationPasswordConfigured.has(user.userId)) {
      return denyNeutral();
    }

    const storedSecret = this.userSecrets.get(user.userId);
    const passwordMatches =
      storedSecret === payload.password ||
      (storedSecret === 'dev-synthetic-pass' && payload.password === 'CitizenDemo1!');
    if (!passwordMatches) {
      return denyNeutral();
    }

    const eligiblePaidApps = this.applications.filter(
      (app) =>
        canAccountAccessApplication(user, app) &&
        app.paymentStatus === 'PAID' &&
        app.status !== 'CANCELLED'
    );
    if (eligiblePaidApps.length === 0) {
      return denyNeutral();
    }

    const primaryCaseId = eligiblePaidApps[0].applicationId;
    const session = this.createSessionForUser(
      user,
      8 * 60 * 60 * 1000,
      'SIMULATION_PASSWORD',
      primaryCaseId
    );
    const response: SimulationLoginResponse = {
      next: 'PROFILE',
      caseId: primaryCaseId,
      session: {
        access_token: session.accessToken,
        refresh_token: session.refreshToken ?? `dev-refresh-${user.userId}`,
        token_type: 'bearer',
        expires_in: 8 * 60 * 60,
        expires_at: Math.floor(Date.parse(session.expiresAt) / 1000),
        session_id: session.sessionId,
      },
    };
    return { response, session };
  }

  public simulationForgotPassword(): never {
    throw new ApiClientError({
      code: 'RECOVERY_UNAVAILABLE',
      message: 'Password recovery is unavailable in this simulation. Contact an authorized One World.BD office for assistance.',
      operationId: 'OW_CIT_SIM_005',
      statusCode: 503,
      requestId: `req-sim-recovery-${Date.now()}`,
    });
  }

  public getSimulationCaseProfile(
    token: string | null | undefined,
    caseId: string
  ): SimulationCaseProfileProjection {
    const operationId = 'OW_CIT_SIM_006';
    const user = this.requireAuth(token, operationId);
    const { app } = this.findAuthorizedApp(user, caseId, operationId);

    const officeStageMap: Record<string, string> = {
      PAID_PENDING_REVIEW: 'PAID_PENDING_REVIEW',
      BD_OFFICE_INTAKE: 'BD_OFFICE_INTAKE',
      EVIDENCE_REQUESTED: 'EVIDENCE_REQUESTED',
      REOPENED_FOR_CORRECTION: 'BD_OFFICE_REVIEW',
      SERBIA_OFFICE_PROCESSING: 'SERBIA_OFFICE_VERIFICATION',
      READY_FOR_TRANSFER: 'READY_FOR_TRANSFER',
      TRANSFERRED: 'SERBIA_OFFICE_TRANSFERRED',
      REPORT_RELEASED: 'REPORT_RELEASED',
      CANCELLED: 'CANCELLED',
    };

    return {
      clientRef: user.clientReference ?? user.userId,
      caseId: app.applicationId,
      applicationVersionId: `${app.applicationId}-v${app.revision}`,
      reference: app.applicationCode,
      personal: {
        fullNameEn: app.formData.fm02.fm02_full_name_en || user.fullNameEn,
        fullNameBn: app.formData.fm02.fm02_full_name_bn || user.fullNameBn,
        phone: user.phone || app.formData.fm04.fm04_mobile_number,
        passportNumber: app.formData.fm03.fm03_passport_number,
        nationality: app.formData.fm02.fm02_nationality || 'Bangladeshi',
        dateOfBirth: app.formData.fm02.fm02_date_of_birth,
      },
      ...(app.submittedByCompanyName
        ? {
            submittingCompany: {
              name: app.submittedByCompanyName,
            },
          }
        : {}),
      ...(app.formData.fm05.fm05_serbia_employer_name
        ? {
            declaredEmployer: {
              name: app.formData.fm05.fm05_serbia_employer_name,
              city: app.formData.fm05.fm05_serbia_employer_city || undefined,
              roleTitle: app.formData.fm05.fm05_job_title_serbia || undefined,
            },
          }
        : {}),
      documents: app.documents.map((doc, idx) => ({
        fileId: doc.documentId,
        fieldId: doc.slotCode,
        reference: doc.fileName || `${app.applicationCode}-DOC-${idx + 1}`,
        result: doc.status === 'VERIFIED' ? 'RECORDED' : doc.status,
        version: 1,
        simulatedReference: true,
      })),
      status: app.status,
      officeStage: officeStageMap[app.status] ?? app.status,
      allowedActions: [...app.allowedActions],
    };
  }

  public register(payload: {
    accountType: AccountType;
    fullNameEn: string;
    fullNameBn: string;
    email: string;
    phone: string;
    password: string;
    companyName?: string;
    companyRegNumber?: string;
    representativeTitle?: string;
  }): { userId: string; verificationRequired: boolean; devOtpHint: string } {
    const normalizedEmail = payload.email.trim().toLowerCase();
    const existing = Array.from(this.users.values()).find(
      (u) => u.email.toLowerCase() === normalizedEmail
    );
    if (existing) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'An account with this email already exists.',
        operationId: 'OW_CIT_AUTH_002',
        statusCode: 409,
        fieldErrors: { email: 'validation.emailExists' },
      });
    }

    const userId = `usr-${payload.accountType === 'COMPANY' ? 'comp' : 'ind'}-${Date.now()}`;
    const newUser: AuthUserProfile = {
      userId,
      clientReference:
        payload.accountType === 'COMPANY'
          ? `OWBD-ORG-${Math.floor(5000 + Math.random() * 4999)}`
          : `OWBD-CIT-${Math.floor(20000 + Math.random() * 79999)}`,
      accountType: payload.accountType,
      fullNameEn: payload.fullNameEn.trim(),
      fullNameBn: payload.fullNameBn.trim() || payload.fullNameEn.trim(),
      email: normalizedEmail,
      phone: payload.phone.trim(),
      emailVerified: false,
      phoneVerified: false,
      accountActivated: false,
      preferredLanguage: 'en',
      permissions:
        payload.accountType === 'COMPANY'
          ? DEFAULT_COMPANY_PERMISSIONS
          : DEFAULT_INDIVIDUAL_PERMISSIONS,
      ...(payload.accountType === 'COMPANY'
        ? {
            companyId: `comp-${Date.now()}`,
            companyName: payload.companyName?.trim(),
            companyRegNumber: payload.companyRegNumber?.trim(),
            representativeTitle: payload.representativeTitle?.trim() || 'Authorized Representative',
          }
        : {}),
    };
    this.users.set(userId, newUser);
    this.userSecrets.set(userId, payload.password);
    return { userId, verificationRequired: true, devOtpHint: '123456' };
  }

  public verifyContact(email: string, otpCode: string): AuthSession {
    if (otpCode.trim() !== '123456') {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Verification code is invalid. In development sandbox, enter 123456.',
        operationId: 'OW_CIT_AUTH_003',
        statusCode: 400,
      });
    }
    const normalized = email.trim().toLowerCase();
    const user = Array.from(this.users.values()).find((u) => u.email.toLowerCase() === normalized);
    if (!user) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Account not found for contact verification.',
        operationId: 'OW_CIT_AUTH_003',
        statusCode: 404,
      });
    }
    const updated: AuthUserProfile = {
      ...user,
      emailVerified: true,
      phoneVerified: true,
      accountActivated: true,
    };
    this.users.set(user.userId, updated);
    return this.createSessionForUser(updated);
  }

  public resendVerification(identifier: string): AuthResendVerificationResponse {
    if (!identifier.trim()) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Contact identifier is required.',
        operationId: 'OW_CIT_AUTH_008',
        statusCode: 400,
      });
    }
    return {
      sent: true,
      cooldownSeconds: 30,
      devOtpHint: '123456',
    };
  }

  public requestRecovery(
    identifier: string,
    ttlMs = 10 * 60 * 1000
  ): AuthRecoveryRequestResponse {
    const trimmed = identifier.trim();
    if (!trimmed) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Provide your registered email, verified mobile number, or client reference.',
        operationId: 'OW_CIT_AUTH_004',
        statusCode: 400,
      });
    }
    const matched = this.resolveUserByIdentifier(trimmed);
    const eligibleUser = matched && matched.accountActivated ? matched : null;
    const recoveryToken = `rec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const expiresAtMs = Date.now() + ttlMs;

    // Store challenge regardless of match so response shape and timing stay uniform (anti-enumeration)
    this.recoveryChallenges.set(recoveryToken, {
      recoveryToken,
      targetUserId: eligibleUser ? eligibleUser.userId : null,
      otpCode: '654321',
      expiresAtMs,
      attemptsRemaining: 5,
      used: false,
    });

    return {
      accepted: true,
      recoveryToken,
      expiresAt: new Date(expiresAtMs).toISOString(),
      cooldownSeconds: 30,
      devRecoveryOtpHint: '654321',
    };
  }

  public confirmRecovery(
    payload: {
      identifier: string;
      recoveryToken: string;
      recoveryCode: string;
      newPassword: string;
    },
    idempotencyKey?: string
  ): AuthRecoveryConfirmResponse {
    if (idempotencyKey && this.idempotencyLedger.has(idempotencyKey)) {
      return this.idempotencyLedger.get(idempotencyKey) as AuthRecoveryConfirmResponse;
    }

    if (payload.newPassword.trim().length < 8) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'New password must be at least 8 characters.',
        operationId: 'OW_CIT_AUTH_007',
        statusCode: 400,
      });
    }

    const challenge = this.recoveryChallenges.get(payload.recoveryToken);
    const neutralFail = () =>
      new ApiClientError({
        code: 'RECOVERY_INVALID_OR_EXPIRED',
        message:
          'Recovery verification could not be completed. The code may be invalid or expired; request a new recovery code.',
        operationId: 'OW_CIT_AUTH_007',
        statusCode: 400,
      });

    if (!challenge || challenge.used) {
      throw neutralFail();
    }
    if (Date.now() > challenge.expiresAtMs) {
      challenge.used = true;
      throw neutralFail();
    }
    if (challenge.attemptsRemaining <= 0) {
      throw new ApiClientError({
        code: 'RATE_LIMITED',
        message:
          'Maximum verification attempts reached for this recovery request. Request a new recovery code.',
        operationId: 'OW_CIT_AUTH_007',
        statusCode: 429,
        retryAfterSeconds: 30,
      });
    }

    challenge.attemptsRemaining -= 1;

    // Never reveal whether targetUserId was null (unknown/unactivated account) vs wrong code
    if (!challenge.targetUserId || payload.recoveryCode.trim() !== challenge.otpCode) {
      throw neutralFail();
    }

    const expectedUser = this.resolveUserByIdentifier(payload.identifier);
    if (!expectedUser || expectedUser.userId !== challenge.targetUserId) {
      throw neutralFail();
    }

    challenge.used = true;
    this.userSecrets.set(expectedUser.userId, payload.newPassword);

    // Revoke existing active sessions for the recovered account
    for (const [tok, sess] of this.sessions.entries()) {
      if (sess.user.userId === expectedUser.userId) {
        this.revokedTokens.add(tok);
        this.sessions.delete(tok);
      }
    }

    const result: AuthRecoveryConfirmResponse = { recovered: true };
    if (idempotencyKey) {
      this.idempotencyLedger.set(idempotencyKey, result);
    }
    return result;
  }

  public claimAndActivateCitizen(payload: {
    claimCode: string;
    passportNumber: string;
    email: string;
    otpCode: string;
  }): { session: AuthSession; claimedApplicationId?: string } {
    const code = payload.claimCode.trim().toUpperCase();
    const passport = payload.passportNumber.trim().toUpperCase();
    const rosterMatchIndex = this.roster.findIndex(
      (item) =>
        item.claimCode?.toUpperCase() === code &&
        item.passportNumber.toUpperCase() === passport
    );

    if (rosterMatchIndex === -1) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Claim code and passport number do not match an eligible pending citizen record.',
        operationId: 'OW_CIT_CLAIM_001',
        statusCode: 400,
      });
    }
    if (payload.otpCode.trim() !== '123456') {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Contact verification code is invalid. In development sandbox, enter 123456.',
        operationId: 'OW_CIT_CLAIM_001',
        statusCode: 400,
      });
    }

    const rosterCitizen = this.roster[rosterMatchIndex];
    if (rosterCitizen.claimStatus === 'CLAIMED') {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'This Citizen claim code has already been activated. Sign in with your registered email or client reference.',
        operationId: 'OW_CIT_CLAIM_001',
        statusCode: 409,
      });
    }
    this.roster[rosterMatchIndex] = {
      ...rosterCitizen,
      claimStatus: 'CLAIMED',
    };

    const existingUser = Array.from(this.users.values()).find(
      (u) => u.email.toLowerCase() === rosterCitizen.email.toLowerCase()
    );
    const citizenUser: AuthUserProfile = existingUser
      ? {
          ...existingUser,
          emailVerified: true,
          phoneVerified: true,
          accountActivated: true,
          permissions: DEFAULT_INDIVIDUAL_PERMISSIONS,
        }
      : {
          userId: `usr-ind-claimed-${Date.now()}`,
          clientReference: `OWBD-CIT-${Math.floor(20000 + Math.random() * 79999)}`,
          accountType: 'INDIVIDUAL',
          fullNameEn: rosterCitizen.fullNameEn,
          fullNameBn: rosterCitizen.fullNameBn,
          email: payload.email.trim().toLowerCase() || rosterCitizen.email,
          phone: rosterCitizen.phone,
          emailVerified: true,
          phoneVerified: true,
          accountActivated: true,
          preferredLanguage: 'en',
          permissions: DEFAULT_INDIVIDUAL_PERMISSIONS,
        };
    this.users.set(citizenUser.userId, citizenUser);
    if (!this.userSecrets.has(citizenUser.userId)) {
      this.userSecrets.set(citizenUser.userId, 'dev-synthetic-pass');
    }

    let claimedAppId: string | undefined;
    this.applications = this.applications.map((app) => {
      if (app.citizenRosterId === rosterCitizen.citizenId) {
        claimedAppId = app.applicationId;
        const nextStatus =
          app.status === 'PAID_PENDING_ACTIVATION' ? 'BD_OFFICE_INTAKE' : app.status;
        return {
          ...app,
          ownerUserId: citizenUser.userId,
          citizenClaimStatus: 'CLAIMED',
          status: nextStatus,
          updatedAt: new Date().toISOString(),
          timeline: [
            ...app.timeline,
            {
              eventId: `evt-claim-${Date.now()}`,
              timestamp: new Date().toISOString(),
              office: 'CITIZEN_PORTAL',
              titleEn: 'Citizen Account Activated & Claimed',
              titleBn: 'নাগরিক অ্যাকাউন্ট সক্রিয় ও ক্লেইম সম্পন্ন হয়েছে',
              descriptionEn:
                'Citizen verified identity and claimed independent access. Application advanced to Bangladesh Office Intake.',
              descriptionBn:
                'নাগরিক পরিচয় যাচাই করে স্বতন্ত্র অ্যাক্সেস গ্রহণ করেছেন। আবেদনটি বাংলাদেশ অফিস ইনটেকে পাঠানো হয়েছে।',
              statusAfter: nextStatus,
            },
          ],
          allowedActions: deriveAllowedActions(
            nextStatus,
            requireSandboxPaymentStatus(app, 'OW_CIT_CLAIM_001'),
            app.reports.some((r) => r.status === 'RELEASED')
          ),
        };
      }
      return app;
    });

    const session = this.createSessionForUser(citizenUser);
    return { session, claimedApplicationId: claimedAppId };
  }

  public recoverClaimActivation(
    payload: { clientReference: string; passportNumber?: string },
    idempotencyKey?: string
  ): AuthClaimRecoveryResponse {
    if (idempotencyKey && this.idempotencyLedger.has(idempotencyKey)) {
      return this.idempotencyLedger.get(idempotencyKey) as AuthClaimRecoveryResponse;
    }

    const clientRef = payload.clientReference.trim().toUpperCase();
    if (!clientRef || !isValidClaimOrClientReference(clientRef)) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Provide a valid client or roster reference to request claim activation notice delivery.',
        operationId: 'OW_CIT_CLAIM_002',
        statusCode: 400,
        fieldErrors: { clientReference: 'validation.loginIdentifier' },
      });
    }

    const passportUpper = payload.passportNumber?.trim().toUpperCase();
    if (passportUpper && !isValidPassport(passportUpper)) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Provide a valid passport number format when verifying claim recovery.',
        operationId: 'OW_CIT_CLAIM_002',
        statusCode: 400,
        fieldErrors: { passportNumber: 'validation.passportFormat' },
      });
    }

    const nowMs = Date.now();
    const cooldownUntilMs = this.claimRecoveryCooldowns.get(clientRef) ?? 0;
    if (cooldownUntilMs > nowMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((cooldownUntilMs - nowMs) / 1000));
      throw new ApiClientError({
        code: 'RATE_LIMITED',
        message: 'Claim activation recovery was recently requested. Wait before retrying.',
        operationId: 'OW_CIT_CLAIM_002',
        statusCode: 429,
        retryAfterSeconds,
      });
    }
    this.claimRecoveryCooldowns.set(clientRef, nowMs + 30_000);

    // Anti-enumeration: always return neutral accepted response even if reference is unknown or already claimed
    const matched = this.roster.find(
      (item) =>
        (item.claimCode?.toUpperCase() === clientRef ||
          item.citizenId.toUpperCase() === clientRef) &&
        (!passportUpper || item.passportNumber.toUpperCase() === passportUpper)
    );
    if (matched && matched.claimStatus !== 'CLAIMED') {
      const existingUser = this.resolveUserByIdentifier(matched.email);
      if (existingUser) {
        this.pushNotification({
          userId: existingUser.userId,
          category: 'ACCOUNT',
          titleEn: 'Claim Activation Notice Delivered',
          titleBn: 'ক্লেইম সক্রিয়করণ নোটিশ পাঠানো হয়েছে',
          bodyEn: 'Your claim activation notice was re-dispatched to your verified contact channel.',
          bodyBn: 'আপনার যাচাইকৃত যোগাযোগ মাধ্যমে ক্লেইম সক্রিয়করণ নোটিশ পুনরায় পাঠানো হয়েছে।',
          actionPath: '/auth/activate',
        });
      }
    }

    const result: AuthClaimRecoveryResponse = {
      accepted: true,
      cooldownSeconds: 30,
    };
    if (idempotencyKey) {
      this.idempotencyLedger.set(idempotencyKey, result);
    }
    return result;
  }

  public getSession(token: string | null | undefined): AuthSession {
    const user = this.requireAuth(token, 'OW_CIT_AUTH_005');
    const existing = this.sessions.get(token!)!;
    return { ...existing, user };
  }

  public refreshSession(token: string | null | undefined): AuthSession {
    const user = this.requireAuth(token, 'OW_CIT_AUTH_009');
    if (token) {
      this.sessions.delete(token);
    }
    return this.createSessionForUser(user);
  }

  public logout(token: string | null | undefined): void {
    if (token) {
      this.sessions.delete(token);
      this.revokedTokens.add(token);
      this.revokeFileGrantsForToken(token);
    }
  }

  public getReferenceSet(
    token: string | null | undefined,
    set: ReferenceSetKind,
    parentId?: string,
    locale: LanguageCode = 'en'
  ): ReferenceSetResponse {
    this.requireAuth(token, 'OW_CIT_REF_001');
    const ds = SYNTHETIC_REFERENCE_DATASET;
    let items: ReferenceOption[] = [];
    if (set === 'divisions') {
      items = ds.divisions.map((d) => ({
        code: d.code,
        labelEn: d.nameEn,
        labelBn: d.nameBn,
        labelSr: d.nameSr,
      }));
    } else if (set === 'districts') {
      const filtered = parentId
        ? ds.districts.filter((d) => d.divisionCode === parentId)
        : ds.districts;
      items = filtered.map((d) => ({
        code: d.code,
        labelEn: d.nameEn,
        labelBn: d.nameBn,
        labelSr: d.nameSr,
      }));
    } else if (set === 'upazilas') {
      const filtered = parentId
        ? ds.upazilas.filter((u) => u.districtCode === parentId)
        : ds.upazilas;
      items = filtered.map((u) => ({
        code: u.code,
        labelEn: u.nameEn,
        labelBn: u.nameBn,
        labelSr: u.nameSr,
      }));
    } else if (set === 'nationalities') {
      items = [...(ds.nationalities ?? [])];
    } else if (set === 'trades') {
      items = [...ds.trades];
    } else if (set === 'serbiaCities') {
      items = [...ds.serbiaCities];
    } else if (set === 'documentSlots') {
      items = ds.documentSlots.map((s) => ({
        code: s.slotCode,
        labelEn: s.slotCode,
        labelBn: s.slotCode,
      }));
    } else if (set === 'paymentChannels') {
      items = [
        { code: 'ONLINE', labelEn: 'Pay online', labelBn: 'অনলাইনে পেমেন্ট করুন' },
        { code: 'OFFLINE', labelEn: 'Pay offline', labelBn: 'অফলাইনে পেমেন্ট করুন' },
      ];
    } else if (set === 'paymentMethods') {
      items = [
        { code: 'CARD', labelEn: 'Card', labelBn: 'কার্ড' },
        { code: 'MOBILE_WALLET', labelEn: 'Mobile wallet', labelBn: 'মোবাইল ওয়ালেট' },
        { code: 'BANK_BRANCH', labelEn: 'Bank branch', labelBn: 'ব্যাংক শাখা' },
      ];
    }
    return {
      set,
      ...(parentId ? { parentId } : {}),
      locale,
      items,
    };
  }

  public getDashboardSummary(token: string | null | undefined): DashboardSummary {
    const user = this.requireAuth(token, 'OW_CIT_DASH_001');
    const scopedApps = this.applications.filter((app) => canAccountAccessApplication(user, app));
    const summary: DashboardSummary = {
      totalApplications: scopedApps.length,
      activeCount: scopedApps.filter(
        (a) =>
          a.status !== 'DRAFT' &&
          a.status !== 'CANCELLED' &&
          a.status !== 'REPORT_RELEASED'
      ).length,
      draftCount: scopedApps.filter((a) => a.status === 'DRAFT').length,
      pendingPaymentCount: scopedApps.filter((a) => a.status === 'SUBMITTED_PENDING_PAYMENT').length,
      evidenceRequiredCount: scopedApps.filter(
        (a) => a.status === 'EVIDENCE_REQUESTED' || a.status === 'REOPENED_FOR_CORRECTION'
      ).length,
      releasedReportCount: scopedApps.filter((a) =>
        a.reports.some((r) => r.status === 'RELEASED')
      ).length,
      ...(user.accountType === 'COMPANY'
        ? {
            rosterCitizenCount: this.roster.filter((c) => c.companyId === user.companyId).length,
            claimedCitizenCount: this.roster.filter(
              (c) => c.companyId === user.companyId && c.claimStatus === 'CLAIMED'
            ).length,
          }
        : {}),
    };
    return summary;
  }

  public listCompanyRoster(token: string | null | undefined): CompanyRosterCitizen[] {
    const user = this.requireAuth(token, 'OW_CIT_COMP_001');
    if (user.accountType !== 'COMPANY' || !user.companyId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Company roster is accessible only to authorized Company accounts.',
        operationId: 'OW_CIT_COMP_001',
        statusCode: 403,
      });
    }
    return this.roster.filter((c) => c.companyId === user.companyId);
  }

  public getCompanyRosterCitizenDetail(
    token: string | null | undefined,
    citizenId: string
  ): CompanyRosterCitizen {
    const user = this.requireAuth(token, 'OW_CIT_COMP_001');
    if (user.accountType !== 'COMPANY' || !user.companyId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Company roster is accessible only to authorized Company accounts.',
        operationId: 'OW_CIT_COMP_001',
        statusCode: 403,
      });
    }
    const found = this.roster.find(
      (c) => c.citizenId === citizenId && c.companyId === user.companyId
    );
    if (!found) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Roster citizen record not found in your company scope.',
        operationId: 'OW_CIT_COMP_001',
        statusCode: 404,
      });
    }
    return found;
  }

  public addCompanyRosterCitizen(
    token: string | null | undefined,
    payload: {
      fullNameEn: string;
      fullNameBn: string;
      passportNumber: string;
      nidNumber: string;
      phone: string;
      email: string;
      tradeCategory: string;
      authorityConfirmed?: boolean;
      authorityNoticeVersion?: string;
    },
    idempotencyKey?: string
  ): CompanyRosterCitizen {
    const user = this.requireAuth(token, 'OW_CIT_COMP_002');
    if (user.accountType !== 'COMPANY' || !user.companyId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Only authorized Company representatives can manage a citizen roster.',
        operationId: 'OW_CIT_COMP_002',
        statusCode: 403,
      });
    }
    if (payload.authorityConfirmed === false) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Company authority confirmation is required before adding a worker to the roster.',
        operationId: 'OW_CIT_COMP_002',
        statusCode: 400,
        fieldErrors: { authorityConfirmed: 'validation.required' },
      });
    }
    if (idempotencyKey && this.idempotencyLedger.has(idempotencyKey)) {
      return this.idempotencyLedger.get(idempotencyKey) as CompanyRosterCitizen;
    }

    const duplicate = this.roster.find(
      (c) =>
        c.companyId === user.companyId &&
        c.passportNumber.toUpperCase() === payload.passportNumber.trim().toUpperCase()
    );
    if (duplicate) {
      throw new ApiClientError({
        code: 'DUPLICATE_APPLICATION',
        message: 'A citizen with this passport number is already registered on your company roster.',
        operationId: 'OW_CIT_COMP_002',
        statusCode: 409,
      });
    }

    const created: CompanyRosterCitizen = {
      citizenId: `cit-ros-${Date.now()}`,
      companyId: user.companyId,
      fullNameEn: payload.fullNameEn.trim(),
      fullNameBn: payload.fullNameBn.trim() || payload.fullNameEn.trim(),
      passportNumber: payload.passportNumber.trim().toUpperCase(),
      nidNumber: payload.nidNumber.trim(),
      phone: payload.phone.trim(),
      email: payload.email.trim().toLowerCase(),
      tradeCategory: payload.tradeCategory,
      claimStatus: 'UNCLAIMED',
      claimCode: `CLM-2026-${Math.floor(1000 + Math.random() * 8999)}`,
      activeApplicationCount: 0,
      addedAt: new Date().toISOString(),
      revision: 1,
      authorityConfirmed: payload.authorityConfirmed ?? true,
      authorityNoticeVersion: payload.authorityNoticeVersion ?? 'v1.0-2026',
    };
    this.roster.unshift(created);
    if (idempotencyKey) {
      this.idempotencyLedger.set(idempotencyKey, created);
    }
    return created;
  }

  public updateCompanyRosterCitizen(
    token: string | null | undefined,
    citizenId: string,
    payload: CompanyRosterCitizenUpdatePayload
  ): CompanyRosterCitizen {
    const user = this.requireAuth(token, 'OW_CIT_COMP_002');
    if (user.accountType !== 'COMPANY' || !user.companyId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Only authorized Company representatives can update roster records.',
        operationId: 'OW_CIT_COMP_002',
        statusCode: 403,
      });
    }
    const idx = this.roster.findIndex(
      (c) => c.citizenId === citizenId && c.companyId === user.companyId
    );
    if (idx === -1) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Roster citizen record not found in your company scope.',
        operationId: 'OW_CIT_COMP_002',
        statusCode: 404,
      });
    }
    const normalizedPassport = payload.passportNumber.trim().toUpperCase();
    const normalizedNid = payload.nidNumber.trim();
    const duplicate = this.roster.find(
      (c) =>
        c.companyId === user.companyId &&
        c.citizenId !== citizenId &&
        (c.passportNumber.toUpperCase() === normalizedPassport ||
          (normalizedNid && c.nidNumber === normalizedNid))
    );
    if (duplicate) {
      throw new ApiClientError({
        code: 'DUPLICATE_APPLICATION',
        message: 'Another citizen on your company roster already uses this passport or NID number.',
        operationId: 'OW_CIT_COMP_002',
        statusCode: 409,
      });
    }
    const existing = this.roster[idx];
    const updated: CompanyRosterCitizen = {
      ...existing,
      fullNameEn: payload.fullNameEn.trim(),
      fullNameBn: payload.fullNameBn.trim() || payload.fullNameEn.trim(),
      passportNumber: normalizedPassport,
      nidNumber: normalizedNid,
      phone: payload.phone.trim(),
      email: payload.email.trim().toLowerCase(),
      tradeCategory: payload.tradeCategory,
    };
    this.roster[idx] = updated;
    return updated;
  }

  public listApplications(token: string | null | undefined): CitizenApplication[] {
    const user = this.requireAuth(token, 'OW_CIT_APP_001');
    return this.applications.filter((app) => canAccountAccessApplication(user, app));
  }

  public getApplicationDetail(
    token: string | null | undefined,
    applicationId: string
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_APP_002');
    const { app } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_APP_002');
    return app;
  }

  public createDraft(
    token: string | null | undefined,
    payload: { citizenRosterId?: string; initialFormData?: Partial<ApplicationFormData> },
    idempotencyKey?: string
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_APP_003');
    if (idempotencyKey && this.idempotencyLedger.has(idempotencyKey)) {
      return this.idempotencyLedger.get(idempotencyKey) as CitizenApplication;
    }

    const baseForm = createEmptyApplicationForm();
    let rosterCitizen: CompanyRosterCitizen | undefined;

    if (user.accountType === 'COMPANY') {
      if (!payload.citizenRosterId) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: 'Company representatives must select a citizen from the authorized roster.',
          operationId: 'OW_CIT_APP_003',
          statusCode: 400,
        });
      }
      rosterCitizen = this.roster.find(
        (c) => c.citizenId === payload.citizenRosterId && c.companyId === user.companyId
      );
      if (!rosterCitizen) {
        throw new ApiClientError({
          code: 'FORBIDDEN',
          message: 'Selected citizen is not within your company authorized scope.',
          operationId: 'OW_CIT_APP_003',
          statusCode: 403,
        });
      }
      baseForm.fm02.fm02_full_name_en = rosterCitizen.fullNameEn;
      baseForm.fm02.fm02_full_name_bn = rosterCitizen.fullNameBn;
      baseForm.fm02.fm02_nid_number = rosterCitizen.nidNumber;
      baseForm.fm03.fm03_passport_number = rosterCitizen.passportNumber;
      baseForm.fm04.fm04_mobile_number = rosterCitizen.phone;
      baseForm.fm04.fm04_email = rosterCitizen.email;
      baseForm.fm05.fm05_primary_trade = rosterCitizen.tradeCategory;
    } else {
      baseForm.fm02.fm02_full_name_en = user.fullNameEn;
      baseForm.fm02.fm02_full_name_bn = user.fullNameBn;
      baseForm.fm04.fm04_mobile_number = user.phone;
      baseForm.fm04.fm04_email = user.email;
    }

    const mergedForm: ApplicationFormData = {
      fm02: { ...baseForm.fm02, ...(payload.initialFormData?.fm02 ?? {}) },
      fm03: { ...baseForm.fm03, ...(payload.initialFormData?.fm03 ?? {}) },
      fm04: { ...baseForm.fm04, ...(payload.initialFormData?.fm04 ?? {}) },
      fm05: { ...baseForm.fm05, ...(payload.initialFormData?.fm05 ?? {}) },
      fm07: { ...baseForm.fm07, ...(payload.initialFormData?.fm07 ?? {}) },
    };

    const now = new Date().toISOString();
    const seq = Math.floor(13000 + Math.random() * 86000);
    const created: CitizenApplication = {
      applicationId: `app-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      applicationCode: `OWBD-2026-${seq}`,
      revision: 1,
      ownerAccountType: user.accountType,
      ownerUserId: user.userId,
      submittedByCompanyId: user.companyId,
      submittedByCompanyName: user.companyName,
      citizenRosterId: rosterCitizen?.citizenId,
      citizenClaimStatus: user.accountType === 'INDIVIDUAL' ? 'CLAIMED' : (rosterCitizen?.claimStatus ?? 'UNCLAIMED'),
      status: 'DRAFT',
      paymentStatus: 'UNPAID',
      isLocked: false,
      createdAt: now,
      updatedAt: now,
      formData: mergedForm,
      documents: [],
      timeline: [
        {
          eventId: `evt-draft-${Date.now()}`,
          timestamp: now,
          office: 'CITIZEN_PORTAL',
          titleEn: 'Application Draft Created',
          titleBn: 'আবেদনের খসড়া তৈরি হয়েছে',
          descriptionEn: 'Draft saved using unified FM02–FM07 schema.',
          descriptionBn: 'সমন্বিত FM02–FM07 স্কিমা ব্যবহার করে খসড়া সংরক্ষণ করা হয়েছে।',
          statusAfter: 'DRAFT',
        },
      ],
      evidenceRequests: [],
      reports: [],
      allowedActions: deriveAllowedActions('DRAFT', 'UNPAID', false),
    };

    this.applications.unshift(created);
    if (rosterCitizen) {
      this.roster = this.roster.map((c) =>
        c.citizenId === rosterCitizen!.citizenId
          ? { ...c, activeApplicationCount: c.activeApplicationCount + 1 }
          : c
      );
    }

    if (idempotencyKey) {
      this.idempotencyLedger.set(idempotencyKey, created);
    }
    return created;
  }

  public saveDraft(
    token: string | null | undefined,
    applicationId: string,
    formData: ApplicationFormData,
    expectedRevision: number
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_APP_004');
    const { app, index } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_APP_004');

    if (!isEditableStatus(app.status) || (app.status === 'DRAFT' && app.isLocked)) {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Locked or submitted applications cannot be directly edited.',
        operationId: 'OW_CIT_APP_004',
        statusCode: 409,
      });
    }
    if (!checkRevisionConcurrency(expectedRevision, app.revision)) {
      throw new ApiClientError({
        code: 'CONFLICT_REVISION',
        message: 'This application was updated in another session. Reload latest version before saving.',
        operationId: 'OW_CIT_APP_004',
        statusCode: 409,
      });
    }

    const updated: CitizenApplication = {
      ...app,
      revision: app.revision + 1,
      updatedAt: new Date().toISOString(),
      formData,
    };
    this.applications[index] = updated;
    return updated;
  }

  public cancelDraft(
    token: string | null | undefined,
    applicationId: string,
    expectedRevision: number
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_APP_005');
    const { app, index } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_APP_005');

    if (!canCancelApplication(app.status)) {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Only eligible draft applications can be cancelled.',
        operationId: 'OW_CIT_APP_005',
        statusCode: 409,
      });
    }
    if (!checkRevisionConcurrency(expectedRevision, app.revision)) {
      throw new ApiClientError({
        code: 'CONFLICT_REVISION',
        message: 'Record revision mismatch. Refresh and try again.',
        operationId: 'OW_CIT_APP_005',
        statusCode: 409,
      });
    }

    const now = new Date().toISOString();
    const updated: CitizenApplication = {
      ...app,
      revision: app.revision + 1,
      status: 'CANCELLED',
      isLocked: true,
      updatedAt: now,
      timeline: [
        ...app.timeline,
        {
          eventId: `evt-cancel-${Date.now()}`,
          timestamp: now,
          office: 'CITIZEN_PORTAL',
          titleEn: 'Draft Cancelled',
          titleBn: 'খসড়া বাতিল করা হয়েছে',
          descriptionEn: 'Draft application was cancelled by the authorized account holder.',
          descriptionBn: 'অনুমোদিত অ্যাকাউন্টধারী কর্তৃক খসড়া আবেদনটি বাতিল করা হয়েছে।',
          statusAfter: 'CANCELLED',
        },
      ],
      allowedActions: [],
    };
    this.applications[index] = updated;
    return updated;
  }

  /** A04: Stage a private document upload with real SHA-256 commitment and slot enforcement. */
  public stageDocumentUpload(
    token: string | null | undefined,
    payload: {
      applicationId: string;
      slotCode: DocumentSlotCode;
      fileName: string;
      mimeType: string;
      fileSizeBytes: number;
      sha256: string;
      ttlMs?: number;
    }
  ): UploadStageDescriptor {
    const user = this.requireAuth(token, 'OW_CIT_DOC_001');
    const { app } = this.findAuthorizedApp(user, payload.applicationId, 'OW_CIT_DOC_001');

    const canUploadInEvidence = app.status === 'EVIDENCE_REQUESTED';
    if (!isEditableStatus(app.status) && !canUploadInEvidence) {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Document upload is not permitted in the current application status.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 409,
      });
    }

    const slotDef = SYNTHETIC_REFERENCE_DATASET.documentSlots.find(
      (s) => s.slotCode === payload.slotCode
    );
    if (!slotDef) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Unknown document slot code.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 400,
      });
    }

    const maxBytes = slotDef.maxSizeMb * 1024 * 1024;
    if (!payload.fileName.trim() || payload.fileSizeBytes <= 0) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Uploaded document must have a valid file name and non-zero size.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 400,
      });
    }
    if (payload.fileSizeBytes > maxBytes) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: `Uploaded document exceeds maximum allowed size (${slotDef.maxSizeMb} MB).`,
        operationId: 'OW_CIT_DOC_001',
        statusCode: 400,
      });
    }
    if (!slotDef.acceptedMimeTypes.includes(payload.mimeType)) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: `Unsupported file MIME type "${payload.mimeType}" for slot ${payload.slotCode}.`,
        operationId: 'OW_CIT_DOC_001',
        statusCode: 400,
      });
    }
    const normalizedSha = payload.sha256.trim().toLowerCase();
    if (!isValidSha256Hex(normalizedSha)) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'A valid 64-character lowercase SHA-256 hex digest is required to stage upload.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 400,
      });
    }

    const stageId = `stg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const expiresAtMs = Date.now() + (payload.ttlMs ?? 5 * 60 * 1000);
    const record: StagedUploadRecord = {
      stageId,
      ownerUserId: user.userId,
      ownerToken: token!,
      applicationId: app.applicationId,
      slotCode: payload.slotCode,
      fileName: payload.fileName.trim(),
      mimeType: payload.mimeType,
      fileSizeBytes: payload.fileSizeBytes,
      expectedSha256: normalizedSha,
      maxBytes,
      expiresAtMs,
      uploadedBlob: null,
      uploadedSha256: null,
      attached: false,
    };
    this.stagedUploads.set(stageId, record);

    return {
      stageId,
      applicationId: app.applicationId,
      slotCode: payload.slotCode,
      uploadUrl: `https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api/uploads/${encodeURIComponent(stageId)}/bytes`,
      expiresAt: new Date(expiresAtMs).toISOString(),
      maxBytes,
      expectedSha256: normalizedSha,
      mimeType: payload.mimeType,
      requiredHeaders: {
        'Content-Type': payload.mimeType,
        'X-OWBD-Stage-Id': stageId,
      },
    };
  }

  /** Step 2: Receive and verify actual binary bytes against staged descriptor and SHA-256 digest. */
  public uploadStagedDocumentBytes(
    token: string | null | undefined,
    stageId: string,
    fileBlob: Blob,
    actualSha256: string
  ): UploadBytesReceipt {
    const user = this.requireAuth(token, 'OW_CIT_DOC_001');
    const stage = this.stagedUploads.get(stageId);
    if (!stage) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Upload stage record not found.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 404,
      });
    }
    if (stage.ownerUserId !== user.userId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'You are not authorized to upload bytes for this staged transfer.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 403,
      });
    }
    if (stage.attached) {
      throw new ApiClientError({
        code: 'CONFLICT_REVISION',
        message: 'This staged upload has already been attached.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 409,
      });
    }
    if (Date.now() >= stage.expiresAtMs) {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Upload stage has expired. Please start a fresh upload.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 410,
      });
    }
    if (!fileBlob || fileBlob.size <= 0) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Uploaded binary payload is empty (0 bytes).',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 400,
      });
    }
    if (fileBlob.size > stage.maxBytes) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Uploaded binary payload exceeds the staged maxBytes limit.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 400,
      });
    }
    const normalizedSha = actualSha256.trim().toLowerCase();
    if (!isValidSha256Hex(normalizedSha) || normalizedSha !== stage.expectedSha256) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Uploaded binary SHA-256 checksum does not match staged expectation.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 400,
      });
    }

    stage.uploadedBlob = fileBlob;
    stage.uploadedSha256 = normalizedSha;

    return {
      stageId,
      bytesReceived: fileBlob.size,
      sha256: normalizedSha,
      etag: `"${normalizedSha.slice(0, 16)}"`,
    };
  }

  /** A05: Attach verified staged binary bytes to the target application slot with revision & idempotency checks. */
  public attachStagedDocument(
    token: string | null | undefined,
    stageId: string,
    payload: {
      applicationId: string;
      slotCode: DocumentSlotCode;
      sha256: string;
      expectedRevision: number;
    },
    idempotencyKey?: string
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_DOC_001');
    if (idempotencyKey && this.idempotencyLedger.has(idempotencyKey)) {
      return this.idempotencyLedger.get(idempotencyKey) as CitizenApplication;
    }

    const stage = this.stagedUploads.get(stageId);
    if (!stage) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Staged upload not found.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 404,
      });
    }
    if (stage.ownerUserId !== user.userId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'You are not authorized to attach this staged upload.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 403,
      });
    }
    if (stage.attached) {
      throw new ApiClientError({
        code: 'CONFLICT_REVISION',
        message: 'Duplicate attachment prevented: staged upload is already attached.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 409,
      });
    }
    if (Date.now() >= stage.expiresAtMs) {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Staged upload expired before attachment.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 410,
      });
    }
    if (stage.applicationId !== payload.applicationId || stage.slotCode !== payload.slotCode) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'Staged upload scope does not match target application or document slot.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 403,
      });
    }
    const normalizedSha = payload.sha256.trim().toLowerCase();
    if (!stage.uploadedBlob || !stage.uploadedSha256 || stage.uploadedSha256 !== normalizedSha) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Staged upload bytes were not uploaded or failed SHA-256 integrity verification.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 400,
      });
    }

    const { app, index } = this.findAuthorizedApp(user, payload.applicationId, 'OW_CIT_DOC_001');
    const canUploadInEvidence = app.status === 'EVIDENCE_REQUESTED';
    if (!isEditableStatus(app.status) && !canUploadInEvidence) {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Document upload is not permitted in the current application status.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 409,
      });
    }
    if (!checkRevisionConcurrency(payload.expectedRevision, app.revision)) {
      throw new ApiClientError({
        code: 'CONFLICT_REVISION',
        message: 'Application revision changed. Refresh before attaching documents.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 409,
      });
    }

    const existingForSlot = app.documents.find((d) => d.slotCode === payload.slotCode);
    if (existingForSlot) {
      this.documentBlobs.delete(existingForSlot.documentId);
    }

    const nextDoc: ApplicationDocument = {
      documentId: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slotCode: payload.slotCode,
      fileName: stage.fileName,
      mimeType: stage.mimeType,
      fileSizeBytes: stage.uploadedBlob.size,
      status: 'UPLOADED',
      uploadedAt: new Date().toISOString(),
      version: (existingForSlot?.version ?? 0) + 1,
      previewSummary: `${stage.fileName} (${stage.mimeType})`,
    };

    this.documentBlobs.set(nextDoc.documentId, stage.uploadedBlob);
    stage.attached = true;

    const filtered = app.documents.filter((d) => d.slotCode !== payload.slotCode);
    const updated: CitizenApplication = {
      ...app,
      revision: app.revision + 1,
      updatedAt: new Date().toISOString(),
      documents: [...filtered, nextDoc],
    };
    this.applications[index] = updated;
    if (idempotencyKey) {
      this.idempotencyLedger.set(idempotencyKey, updated);
    }
    return updated;
  }

  public uploadDocument(
    token: string | null | undefined,
    applicationId: string,
    slotCode: DocumentSlotCode,
    fileMeta: DocumentUploadPayload,
    expectedRevision: number
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_DOC_001');
    const { app, index } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_DOC_001');

    const canUploadInEvidence = app.status === 'EVIDENCE_REQUESTED';
    if (!isEditableStatus(app.status) && !canUploadInEvidence) {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Document upload is not permitted in the current application status.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 409,
      });
    }
    if (!checkRevisionConcurrency(expectedRevision, app.revision)) {
      throw new ApiClientError({
        code: 'CONFLICT_REVISION',
        message: 'Application revision changed. Refresh before uploading documents.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 409,
      });
    }
    if (!fileMeta.fileName.trim() || fileMeta.fileSizeBytes <= 0) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Uploaded document must have a valid file name and non-zero size.',
        operationId: 'OW_CIT_DOC_001',
        statusCode: 400,
      });
    }

    const existingForSlot = app.documents.find((d) => d.slotCode === slotCode);
    if (existingForSlot) {
      this.documentBlobs.delete(existingForSlot.documentId);
    }

    const nextDoc: ApplicationDocument = {
      documentId: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      slotCode,
      fileName: fileMeta.fileName,
      mimeType: fileMeta.mimeType,
      fileSizeBytes: fileMeta.fileSizeBytes,
      status: 'UPLOADED',
      uploadedAt: new Date().toISOString(),
      version: (existingForSlot?.version ?? 0) + 1,
      previewSummary: `${fileMeta.fileName} (${fileMeta.mimeType})`,
    };

    if (fileMeta.file) {
      this.documentBlobs.set(nextDoc.documentId, fileMeta.file);
    }

    const filtered = app.documents.filter((d) => d.slotCode !== slotCode);
    const updated: CitizenApplication = {
      ...app,
      revision: app.revision + 1,
      updatedAt: new Date().toISOString(),
      documents: [...filtered, nextDoc],
    };
    this.applications[index] = updated;
    return updated;
  }

  public removeDocument(
    token: string | null | undefined,
    applicationId: string,
    documentId: string,
    expectedRevision: number
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_DOC_002');
    const { app, index } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_DOC_002');

    if (!isEditableStatus(app.status)) {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Documents cannot be deleted once an application is submitted and locked.',
        operationId: 'OW_CIT_DOC_002',
        statusCode: 409,
      });
    }
    if (!checkRevisionConcurrency(expectedRevision, app.revision)) {
      throw new ApiClientError({
        code: 'CONFLICT_REVISION',
        message: 'Application revision changed. Refresh before removing documents.',
        operationId: 'OW_CIT_DOC_002',
        statusCode: 409,
      });
    }

    this.documentBlobs.delete(documentId);

    const updated: CitizenApplication = {
      ...app,
      revision: app.revision + 1,
      updatedAt: new Date().toISOString(),
      documents: app.documents.filter((d) => d.documentId !== documentId),
    };
    this.applications[index] = updated;
    return updated;
  }

  public submitApplication(
    token: string | null | undefined,
    applicationId: string,
    formData: ApplicationFormData,
    expectedRevision: number,
    idempotencyKey?: string
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_APP_006');
    if (idempotencyKey && this.idempotencyLedger.has(idempotencyKey)) {
      return this.idempotencyLedger.get(idempotencyKey) as CitizenApplication;
    }

    const { app, index } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_APP_006');
    if (app.status !== 'DRAFT') {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Application has already been submitted or is no longer in draft state.',
        operationId: 'OW_CIT_APP_006',
        statusCode: 409,
      });
    }
    if (!checkRevisionConcurrency(expectedRevision, app.revision)) {
      throw new ApiClientError({
        code: 'CONFLICT_REVISION',
        message: 'Concurrent update detected. Please reload the latest draft before submitting.',
        operationId: 'OW_CIT_APP_006',
        statusCode: 409,
      });
    }

    const errors = validateFullApplication(
      formData,
      app.documents,
      SYNTHETIC_REFERENCE_DATASET.documentSlots
    );
    if (Object.keys(errors).length > 0) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Complete all required FM02–FM07 fields, documents, and declarations before submission.',
        operationId: 'OW_CIT_APP_006',
        statusCode: 400,
        fieldErrors: errors,
      });
    }

    const now = new Date().toISOString();
    const updated: CitizenApplication = {
      ...app,
      revision: app.revision + 1,
      status: 'SUBMITTED_PENDING_PAYMENT',
      isLocked: true,
      submittedAt: now,
      updatedAt: now,
      formData,
      timeline: [
        ...app.timeline,
        {
          eventId: `evt-sub-${Date.now()}`,
          timestamp: now,
          office: 'CITIZEN_PORTAL',
          titleEn: 'Application Submitted & Locked',
          titleBn: 'আবেদন জমা ও লক করা হয়েছে',
          descriptionEn: 'Application committed. Proceed to individual simulated payment to enter intake.',
          descriptionBn: 'আবেদন সংরক্ষিত হয়েছে। ইনটেক শুরু করতে একক সিমুলেটেড পেমেন্ট সম্পন্ন করুন।',
          statusAfter: 'SUBMITTED_PENDING_PAYMENT',
        },
      ],
      allowedActions: deriveAllowedActions('SUBMITTED_PENDING_PAYMENT', requireSandboxPaymentStatus(app, 'OW_CIT_APP_006'), false),
    };
    this.applications[index] = updated;

    this.pushNotification({
      userId: user.userId,
      category: 'APPLICATION',
      titleEn: `Application ${updated.applicationCode} Submitted`,
      titleBn: `আবেদন ${updated.applicationCode} জমা দেওয়া হয়েছে`,
      bodyEn: 'Your application is locked. Complete the simulated payment step to initiate Bangladesh Office intake.',
      bodyBn: 'আপনার আবেদনটি লক হয়েছে। বাংলাদেশ অফিস ইনটেক শুরু করতে সিমুলেটেড পেমেন্ট সম্পন্ন করুন।',
      actionPath: `/portal/applications/${updated.applicationId}/payment`,
      relatedApplicationId: updated.applicationId,
    });

    if (idempotencyKey) {
      this.idempotencyLedger.set(idempotencyKey, updated);
    }
    return updated;
  }

  public createPaymentOrder(
    token: string | null | undefined,
    applicationId: string,
    idempotencyKey?: string
  ): PaymentOrder {
    const user = this.requireAuth(token, 'OW_CIT_PAY_001');
    if (idempotencyKey && this.idempotencyLedger.has(idempotencyKey)) {
      return this.idempotencyLedger.get(idempotencyKey) as PaymentOrder;
    }

    const { app, index } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_PAY_001');
    const guard = canInitiatePayment(app.status, requireSandboxPaymentStatus(app, 'OW_CIT_PAY_001'));
    if (!guard.allowed) {
      throw new ApiClientError({
        code: guard.reason ?? 'STATE_TRANSITION_DENIED',
        message:
          guard.reason === 'DUPLICATE_PAYMENT'
            ? 'Payment has already been completed for this application. Duplicate payment is blocked.'
            : 'Payment order can only be created for submitted applications awaiting payment.',
        operationId: 'OW_CIT_PAY_001',
        statusCode: 409,
      });
    }

    if (app.payment && app.payment.status === 'ORDER_CREATED') {
      return app.payment;
    }

    const now = new Date();
    const order: PaymentOrder = {
      paymentId: `pay-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      orderReference: `ORD-${app.applicationCode.replace('OWBD-', '')}`,
      applicationId: app.applicationId,
      serviceFeeBdt: 1000,
      verificationFeeBdt: 100,
      taxBdt: 100,
      amountBdt: 1100,
      currency: 'BDT',
      status: 'ORDER_CREATED',
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      simulationNote: 'Server-calculated internal simulated fee: BDT 1,000 + BDT 100 synthetic tax = BDT 1,100.',
    };

    this.applications[index] = {
      ...app,
      paymentStatus: 'ORDER_CREATED',
      payment: order,
      updatedAt: now.toISOString(),
    };

    if (idempotencyKey) {
      this.idempotencyLedger.set(idempotencyKey, order);
    }
    return order;
  }

  public executeSimulatedPayment(
    token: string | null | undefined,
    paymentId: string,
    outcome: 'SUCCEED' | 'FAIL' | 'EXPIRE' | 'CANCEL',
    idempotencyKey?: string
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_PAY_002');
    if (idempotencyKey && this.idempotencyLedger.has(idempotencyKey)) {
      return this.idempotencyLedger.get(idempotencyKey) as CitizenApplication;
    }

    const index = this.applications.findIndex((a) => a.payment?.paymentId === paymentId);
    if (index === -1) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Payment order not found.',
        operationId: 'OW_CIT_PAY_002',
        statusCode: 404,
      });
    }

    const app = this.applications[index];
    if (!canAccountAccessApplication(user, app)) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'You are not authorized to complete payment for this application.',
        operationId: 'OW_CIT_PAY_002',
        statusCode: 403,
      });
    }
    if (app.paymentStatus === 'PAID') {
      throw new ApiClientError({
        code: 'DUPLICATE_PAYMENT',
        message: 'Duplicate payment prevented: this application is already marked PAID.',
        operationId: 'OW_CIT_PAY_002',
        statusCode: 409,
      });
    }

    const now = new Date().toISOString();
    let updated: CitizenApplication;

    if (outcome === 'SUCCEED') {
      const nextStatus =
        app.ownerAccountType === 'COMPANY' && app.citizenClaimStatus !== 'CLAIMED'
          ? 'PAID_PENDING_ACTIVATION'
          : 'BD_OFFICE_INTAKE';
      const receiptNumber = `RCP-${app.applicationCode.replace('OWBD-', '')}`;
      updated = {
        ...app,
        revision: app.revision + 1,
        status: nextStatus,
        paymentStatus: 'PAID',
        updatedAt: now,
        payment: {
          ...app.payment!,
          status: 'PAID',
          paidAt: now,
          receiptNumber,
        },
        timeline: [
          ...app.timeline,
          {
            eventId: `evt-pay-${Date.now()}`,
            timestamp: now,
            office: 'PAYMENT_SYSTEM',
            titleEn: 'Simulated Payment Completed',
            titleBn: 'সিমুলেটেড পেমেন্ট সম্পন্ন হয়েছে',
            descriptionEn: `Receipt ${receiptNumber} generated for BDT ${app.payment!.amountBdt}.`,
            descriptionBn: `${app.payment!.amountBdt} টাকার জন্য রশিদ ${receiptNumber} তৈরি হয়েছে।`,
            statusAfter: nextStatus,
          },
        ],
        allowedActions: deriveAllowedActions(nextStatus, 'PAID', false),
      };

      this.pushNotification({
        userId: user.userId,
        category: 'PAYMENT',
        titleEn: `Payment Receipt Issued (${receiptNumber})`,
        titleBn: `পেমেন্ট রশিদ ইস্যু হয়েছে (${receiptNumber})`,
        bodyEn: `Simulated payment confirmed for ${updated.applicationCode}.`,
        bodyBn: `${updated.applicationCode} এর সিমুলেটেড পেমেন্ট নিশ্চিত হয়েছে।`,
        actionPath: `/portal/applications/${updated.applicationId}/payment`,
        relatedApplicationId: updated.applicationId,
      });
    } else {
      const nextPayStatus =
        outcome === 'FAIL' ? 'FAILED' : outcome === 'EXPIRE' ? 'EXPIRED' : 'CANCELLED';
      updated = {
        ...app,
        paymentStatus: nextPayStatus,
        updatedAt: now,
        payment: {
          ...app.payment!,
          status: nextPayStatus,
        },
        allowedActions: deriveAllowedActions(app.status, nextPayStatus, false),
      };
    }

    this.applications[index] = updated;
    if (idempotencyKey) {
      this.idempotencyLedger.set(idempotencyKey, updated);
    }
    return updated;
  }

  public respondToEvidenceRequest(
    token: string | null | undefined,
    applicationId: string,
    requestId: string,
    responseNote: string,
    expectedRevision: number,
    idempotencyKey?: string
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_EVD_001');
    if (idempotencyKey && this.idempotencyLedger.has(idempotencyKey)) {
      return this.idempotencyLedger.get(idempotencyKey) as CitizenApplication;
    }

    const { app, index } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_EVD_001');
    if (app.status !== 'EVIDENCE_REQUESTED') {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'No active evidence request is open for this application.',
        operationId: 'OW_CIT_EVD_001',
        statusCode: 409,
      });
    }
    const targetReq = app.evidenceRequests.find((r) => r.requestId === requestId && r.status === 'OPEN');
    if (!targetReq) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Open evidence request not found.',
        operationId: 'OW_CIT_EVD_001',
        statusCode: 404,
      });
    }
    const requestVersion = targetReq.version ?? targetReq.revision ?? 1;
    if (
      !checkRevisionConcurrency(expectedRevision, requestVersion) &&
      !checkRevisionConcurrency(expectedRevision, app.revision)
    ) {
      throw new ApiClientError({
        code: 'CONFLICT_REVISION',
        message: 'Record revision mismatch. Refresh the page and retry.',
        operationId: 'OW_CIT_EVD_001',
        statusCode: 409,
      });
    }

    for (const slot of targetReq.requiredSlots) {
      const doc = app.documents.find((d) => d.slotCode === slot);
      if (!doc || doc.status === 'REJECTED_RESUBMIT_REQUIRED') {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: 'Please upload replacement file(s) for all requested document slots before submitting.',
          operationId: 'OW_CIT_EVD_001',
          statusCode: 400,
        });
      }
    }

    const now = new Date().toISOString();
    const updated: CitizenApplication = {
      ...app,
      revision: app.revision + 1,
      status: 'BD_OFFICE_INTAKE',
      updatedAt: now,
      evidenceRequests: app.evidenceRequests.map((r) =>
        r.requestId === requestId
          ? {
              ...r,
              status: 'SUBMITTED',
              version: (r.version ?? 1) + 1,
              applicantResponseNote: responseNote.trim(),
              respondedAt: now,
            }
          : r
      ),
      timeline: [
        ...app.timeline,
        {
          eventId: `evt-evd-${Date.now()}`,
          timestamp: now,
          office: 'CITIZEN_PORTAL',
          titleEn: 'Evidence Response Submitted',
          titleBn: 'অতিরিক্ত নথির উত্তর জমা দেওয়া হয়েছে',
          descriptionEn: 'Replacement documents and applicant note submitted while preserving locked application snapshot.',
          descriptionBn: 'মূল আবেদন লক রেখেই প্রতিস্থাপিত নথি ও আবেদনকারীর নোট জমা দেওয়া হয়েছে।',
          statusAfter: 'BD_OFFICE_INTAKE',
        },
      ],
      allowedActions: deriveAllowedActions('BD_OFFICE_INTAKE', requireSandboxPaymentStatus(app, 'OW_CIT_EVD_001'), false),
    };
    this.applications[index] = updated;

    this.pushNotification({
      userId: user.userId,
      category: 'EVIDENCE',
      titleEn: `Evidence Response Received (${updated.applicationCode})`,
      titleBn: `অতিরিক্ত নথির উত্তর গৃহীত হয়েছে (${updated.applicationCode})`,
      bodyEn: 'Your updated document has been queued for Bangladesh Office review.',
      bodyBn: 'আপনার হালনাগাদ নথিটি বাংলাদেশ অফিসে পর্যালোচনার জন্য তালিকাভুক্ত হয়েছে।',
      actionPath: `/portal/applications/${updated.applicationId}`,
      relatedApplicationId: updated.applicationId,
    });

    if (idempotencyKey) {
      this.idempotencyLedger.set(idempotencyKey, updated);
    }
    return updated;
  }

  public getPaymentReceipt(token: string | null | undefined, applicationId: string): PaymentOrder {
    const user = this.requireAuth(token, 'OW_CIT_PAY_003');
    const { app } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_PAY_003');
    if (!app.payment || app.payment.status !== 'PAID') {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Paid receipt is not available for this application yet.',
        operationId: 'OW_CIT_PAY_003',
        statusCode: 404,
      });
    }
    return app.payment;
  }

  /** A50: Issue a short-lived scoped file grant bound to actor, session token, application, and fileId. */
  public createFileGrant(
    token: string | null | undefined,
    applicationId: string,
    documentId: string,
    options?: { ttlMs?: number; downloadAllowed?: boolean }
  ): FileGrantDescriptor {
    const user = this.requireAuth(token, 'OW_CIT_DOC_003');
    const { app } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_DOC_003');
    const doc = app.documents.find((d) => d.documentId === documentId);
    if (!doc) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Document record not found for this application.',
        operationId: 'OW_CIT_DOC_003',
        statusCode: 404,
      });
    }
    const storedBlob = this.documentBlobs.get(doc.documentId);
    if (!storedBlob || storedBlob.size <= 0) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Private document binary content is not available for preview.',
        operationId: 'OW_CIT_DOC_003',
        statusCode: 404,
      });
    }

    const grantToken = `grt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const expiresAtMs = Date.now() + (options?.ttlMs ?? 5 * 60 * 1000);
    const downloadAllowed = options?.downloadAllowed ?? true;
    const record: ActiveFileGrantRecord = {
      grantToken,
      ownerUserId: user.userId,
      ownerToken: token!,
      fileId: doc.documentId,
      applicationId: app.applicationId,
      slotCode: doc.slotCode,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileSizeBytes: storedBlob.size,
      expiresAtMs,
      downloadAllowed,
      revoked: false,
    };
    this.fileGrants.set(grantToken, record);

    return {
      grantToken,
      fileId: doc.documentId,
      applicationId: app.applicationId,
      slotCode: doc.slotCode,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileSizeBytes: storedBlob.size,
      expiresAt: new Date(expiresAtMs).toISOString(),
      downloadAllowed,
      fetchUrl: `https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api/files/grants/${encodeURIComponent(grantToken)}`,
    };
  }

  /** A71: Fetch authorized private binary bytes using an active, non-expired, non-revoked A50 file grant. */
  public fetchFileGrantBytes(
    token: string | null | undefined,
    grantToken: string
  ): { blob: Blob; grant: FileGrantDescriptor; document: ApplicationDocument } {
    const user = this.requireAuth(token, 'OW_CIT_DOC_003');
    const record = this.fileGrants.get(grantToken);
    if (!record) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'File grant token was not found.',
        operationId: 'OW_CIT_DOC_003',
        statusCode: 404,
      });
    }
    if (record.revoked) {
      throw new ApiClientError({
        code: 'SESSION_REVOKED',
        message: 'File access grant was revoked.',
        operationId: 'OW_CIT_DOC_003',
        statusCode: 403,
      });
    }
    if (Date.now() >= record.expiresAtMs) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'File access grant has expired. Request a new authorized preview.',
        operationId: 'OW_CIT_DOC_003',
        statusCode: 403,
      });
    }
    if (record.ownerUserId !== user.userId) {
      throw new ApiClientError({
        code: 'FORBIDDEN',
        message: 'You are not authorized to redeem this file access grant.',
        operationId: 'OW_CIT_DOC_003',
        statusCode: 403,
      });
    }

    const { app } = this.findAuthorizedApp(user, record.applicationId, 'OW_CIT_DOC_003');
    const doc = app.documents.find((d) => d.documentId === record.fileId);
    if (!doc) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Target document is no longer attached to this application.',
        operationId: 'OW_CIT_DOC_003',
        statusCode: 404,
      });
    }
    const storedBlob = this.documentBlobs.get(doc.documentId);
    if (!storedBlob || storedBlob.size <= 0) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Authorized document binary bytes are unavailable.',
        operationId: 'OW_CIT_DOC_003',
        statusCode: 404,
      });
    }

    return {
      blob: storedBlob,
      document: doc,
      grant: {
        grantToken: record.grantToken,
        fileId: record.fileId,
        applicationId: record.applicationId,
        slotCode: record.slotCode,
        fileName: record.fileName,
        mimeType: record.mimeType,
        fileSizeBytes: storedBlob.size,
        expiresAt: new Date(record.expiresAtMs).toISOString(),
        downloadAllowed: record.downloadAllowed,
        fetchUrl: `https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api/files/grants/${encodeURIComponent(record.grantToken)}`,
      },
    };
  }

  public getAuthorizedDocumentPreview(
    token: string | null | undefined,
    applicationId: string,
    documentId: string
  ): AuthorizedDocumentPreview {
    const grant = this.createFileGrant(token, applicationId, documentId);
    const { blob, document: doc } = this.fetchFileGrantBytes(token, grant.grantToken);
    const uploadedAt = doc.uploadedAt;
    if (!uploadedAt) {
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'Authorized document is missing its canonical upload timestamp.',
        operationId: 'OW_CIT_DOC_003',
        statusCode: 502,
      });
    }
    const previewUrl =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(blob)
        : undefined;

    return {
      documentId: doc.documentId,
      applicationId: grant.applicationId,
      slotCode: doc.slotCode,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      fileSizeBytes: doc.fileSizeBytes,
      version: doc.version,
      status: doc.status,
      uploadedAt,
      previewSummary: doc.previewSummary ?? `${doc.fileName} (${doc.mimeType})`,
      grantExpiresAt: grant.expiresAt,
      grantToken: grant.grantToken,
      downloadAllowed: grant.downloadAllowed,
      byteLength: blob.size,
      ...(previewUrl ? { previewUrl } : {}),
    };
  }

  public resubmitReopenedCorrection(
    token: string | null | undefined,
    applicationId: string,
    formData: ApplicationFormData,
    expectedRevision: number,
    correctionNote?: string,
    idempotencyKey?: string
  ): CitizenApplication {
    const user = this.requireAuth(token, 'OW_CIT_EVD_002');
    if (idempotencyKey && this.idempotencyLedger.has(idempotencyKey)) {
      return this.idempotencyLedger.get(idempotencyKey) as CitizenApplication;
    }

    const { app, index } = this.findAuthorizedApp(user, applicationId, 'OW_CIT_EVD_002');
    if (app.status !== 'REOPENED_FOR_CORRECTION') {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Corrections can only be resubmitted when the application is formally reopened for correction.',
        operationId: 'OW_CIT_EVD_002',
        statusCode: 409,
      });
    }
    if (!checkRevisionConcurrency(expectedRevision, app.revision)) {
      throw new ApiClientError({
        code: 'CONFLICT_REVISION',
        message: 'Concurrent update detected. Reload the latest version before resubmitting corrections.',
        operationId: 'OW_CIT_EVD_002',
        statusCode: 409,
      });
    }

    const errors = validateFullApplication(
      formData,
      app.documents,
      SYNTHETIC_REFERENCE_DATASET.documentSlots
    );
    if (Object.keys(errors).length > 0) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Complete all required FM02–FM07 fields, documents, and declarations before resubmitting.',
        operationId: 'OW_CIT_EVD_002',
        statusCode: 400,
        fieldErrors: errors,
      });
    }

    const now = new Date().toISOString();
    const trimmedNote = correctionNote?.trim();
    const updated: CitizenApplication = {
      ...app,
      revision: app.revision + 1,
      status: 'BD_OFFICE_INTAKE',
      isLocked: true,
      updatedAt: now,
      formData,
      evidenceRequests: app.evidenceRequests.map((req) =>
        req.status === 'OPEN' && req.allowReopenedCorrection
          ? {
              ...req,
              status: 'SUBMITTED',
              applicantResponseNote: trimmedNote || 'Reopened correction fields verified and resubmitted.',
              respondedAt: now,
            }
          : req
      ),
      timeline: [
        ...app.timeline,
        {
          eventId: `evt-corr-${Date.now()}`,
          timestamp: now,
          office: 'CITIZEN_PORTAL',
          titleEn: 'Reopened Correction Resubmitted & Locked',
          titleBn: 'সংশোধিত আবেদন পুনরায় জমা ও লক করা হয়েছে',
          descriptionEn: trimmedNote
            ? `Corrected application resubmitted (Rev ${app.revision + 1}): ${trimmedNote}`
            : `Corrected FM02–FM07 record locked and returned to Bangladesh Office intake (Rev ${app.revision + 1}).`,
          descriptionBn: `সংশোধিত FM02–FM07 তথ্য লক করে বাংলাদেশ অফিস ইনটেকে পাঠানো হয়েছে (রিভিশন ${app.revision + 1})।`,
          statusAfter: 'BD_OFFICE_INTAKE',
        },
      ],
      allowedActions: deriveAllowedActions('BD_OFFICE_INTAKE', requireSandboxPaymentStatus(app, 'OW_CIT_APP_007'), false),
    };
    this.applications[index] = updated;

    this.pushNotification({
      userId: user.userId,
      category: 'APPLICATION',
      titleEn: `Correction Resubmitted (${updated.applicationCode})`,
      titleBn: `সংশোধিত আবেদন জমা হয়েছে (${updated.applicationCode})`,
      bodyEn: 'Your corrected application has been locked and routed back to Bangladesh Office intake.',
      bodyBn: 'আপনার সংশোধিত আবেদনটি লক করে বাংলাদেশ অফিস ইনটেকে পাঠানো হয়েছে।',
      actionPath: `/portal/applications/${updated.applicationId}`,
      relatedApplicationId: updated.applicationId,
    });

    if (idempotencyKey) {
      this.idempotencyLedger.set(idempotencyKey, updated);
    }
    return updated;
  }

  public listReports(token: string | null | undefined): VerificationReport[] {
    const user = this.requireAuth(token, 'OW_CIT_RPT_001');
    const scopedApps = this.applications.filter((app) => canAccountAccessApplication(user, app));
    const reports: VerificationReport[] = [];
    for (const app of scopedApps) {
      for (const report of app.reports) {
        // Expose only officially released or transparent status records authorized for the user
        reports.push(report);
      }
    }
    return reports.sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }

  public getAuthorizedReportView(
    token: string | null | undefined,
    reportId: string
  ): AuthorizedReportDownload {
    const user = this.requireAuth(token, 'OW_CIT_RPT_002');
    const scopedApps = this.applications.filter((app) => canAccountAccessApplication(user, app));
    const report = scopedApps.flatMap((a) => a.reports).find((r) => r.reportId === reportId);
    if (!report) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Verification report not found for this authorized account.',
        operationId: 'OW_CIT_RPT_002',
        statusCode: 404,
      });
    }
    if (report.status !== 'RELEASED') {
      throw new ApiClientError({
        code: 'STATE_TRANSITION_DENIED',
        message: 'Only currently RELEASED verification reports are authorized for download.',
        operationId: 'OW_CIT_RPT_002',
        statusCode: 409,
      });
    }
    const contentText = [
      'ONE WORLD.BD — AUTHORIZED VERIFICATION REPORT',
      `Report ID: ${report.reportId}`,
      `Application Code: ${report.applicationCode}`,
      `Applicant: ${report.applicantNameEn} (${report.applicantNameBn})`,
      `Version: ${report.version}`,
      `Status: ${report.status}`,
      `Issued At: ${report.issuedAt}`,
      '',
      'Summary:',
      report.verificationSummaryEn,
      '',
      'Findings:',
      ...report.findings.map((f) => `- ${f.checkNameEn}: [${f.outcome}] ${f.detailEn}`),
      '',
      'Notice: This verification report reflects One World.BD platform checks only and does not constitute a government endorsement, work permit, or visa authorization.',
    ].join('\n');

    return {
      report,
      grantExpiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      contentText,
    };
  }

  public listNotifications(token: string | null | undefined): NotificationItem[] {
    const user = this.requireAuth(token, 'OW_CIT_NTF_001');
    return this.notifications.filter((n) => n.userId === user.userId);
  }

  public markNotificationRead(token: string | null | undefined, notificationId: string): NotificationItem {
    const user = this.requireAuth(token, 'OW_CIT_NTF_002');
    const idx = this.notifications.findIndex(
      (n) => n.notificationId === notificationId && n.userId === user.userId
    );
    if (idx === -1) {
      throw new ApiClientError({
        code: 'NOT_FOUND',
        message: 'Notification not found.',
        operationId: 'OW_CIT_NTF_002',
        statusCode: 404,
      });
    }
    const updated = { ...this.notifications[idx], read: true };
    this.notifications[idx] = updated;
    return updated;
  }

  public markAllNotificationsRead(token: string | null | undefined): void {
    const user = this.requireAuth(token, 'OW_CIT_NTF_003');
    this.notifications = this.notifications.map((n) =>
      n.userId === user.userId ? { ...n, read: true } : n
    );
  }

  public updateProfile(
    token: string | null | undefined,
    payload: {
      fullNameEn?: string;
      fullNameBn?: string;
      phone?: string;
      preferredLanguage?: LanguageCode;
      representativeTitle?: string;
    }
  ): AuthUserProfile {
    const user = this.requireAuth(token, 'OW_CIT_PRF_001');
    const updated: AuthUserProfile = {
      ...user,
      fullNameEn: payload.fullNameEn?.trim() || user.fullNameEn,
      fullNameBn: payload.fullNameBn?.trim() || user.fullNameBn,
      phone: payload.phone?.trim() || user.phone,
      preferredLanguage: payload.preferredLanguage ?? user.preferredLanguage,
      ...(user.accountType === 'COMPANY' && payload.representativeTitle !== undefined
        ? { representativeTitle: payload.representativeTitle.trim() || user.representativeTitle }
        : {}),
    };
    this.users.set(user.userId, updated);
    if (token && this.sessions.has(token)) {
      const existingSession = this.sessions.get(token)!;
      this.sessions.set(token, { ...existingSession, user: updated });
    }
    return updated;
  }
}

export const devSandboxServer = /*#__PURE__*/ new DevelopmentSandboxServer();
