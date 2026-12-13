export interface AcceptanceMatrixRow {
  readonly requirementId: string;
  readonly journeyId: string;
  readonly screenId: string;
  readonly formId: string;
  readonly fieldIds: string;
  readonly componentIds: string;
  readonly operationId: string;
  readonly authorizedAccountType: 'PUBLIC' | 'INDIVIDUAL' | 'COMPANY' | 'INDIVIDUAL | COMPANY';
  readonly implementationFile: string;
  readonly frontendStatus: 'IMPLEMENTED';
  readonly apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED' | 'AWAITING_LIVE_BACKEND_URL';
}

export const CITIZEN_ACCEPTANCE_MATRIX: readonly AcceptanceMatrixRow[] = [
  {
    requirementId: 'C01',
    journeyId: 'J01-PUBLIC-DISCOVERY',
    screenId: 'SCR-PUB-HOME',
    formId: 'N/A',
    fieldIds: 'N/A',
    componentIds: 'PublicLayout, PageHeader, InfoCard',
    operationId: 'OW_CIT_PUBLIC_001',
    authorizedAccountType: 'PUBLIC',
    implementationFile: 'src/features/public/PublicHomePage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C02',
    journeyId: 'J02-MANAGED-AUTH',
    screenId: 'SCR-AUTH-LOGIN / SCR-AUTH-REGISTER / SCR-AUTH-RECOVERY',
    formId: 'FM01-AUTH',
    fieldIds: 'email, password, accountType, fullNameEn, fullNameBn, phone, otpCode',
    componentIds: 'TextInput, RadioGroup, ConfirmDialog',
    operationId: 'OW_CIT_AUTH_001..006',
    authorizedAccountType: 'PUBLIC',
    implementationFile: 'src/features/authentication/LoginPage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C03',
    journeyId: 'J03-INDIVIDUAL-DASHBOARD',
    screenId: 'SCR-IND-DASH',
    formId: 'N/A',
    fieldIds: 'N/A',
    componentIds: 'PortalLayout, MetricCard, ApplicationCard, DataTable, StatusChip',
    operationId: 'OW_CIT_DASH_001, OW_CIT_APP_001',
    authorizedAccountType: 'INDIVIDUAL',
    implementationFile: 'src/features/individual/IndividualDashboardPage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C04',
    journeyId: 'J04-COMPANY-ROSTER-DASHBOARD',
    screenId: 'SCR-COMP-DASH / SCR-COMP-ROSTER',
    formId: 'FM-ROSTER',
    fieldIds: 'fullNameEn, fullNameBn, passportNumber, nidNumber, phone, email, tradeCategory',
    componentIds: 'PortalLayout, MetricCard, DataTable, StatusChip, ConfirmDialog',
    operationId: 'OW_CIT_COMP_001, OW_CIT_COMP_002',
    authorizedAccountType: 'COMPANY',
    implementationFile: 'src/features/company/CompanyDashboardPage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C05 / C06 / C08 / C09',
    journeyId: 'J05-UNIFIED-APPLICATION-WIZARD',
    screenId: 'SCR-APP-WIZARD',
    formId: 'FM02..FM07',
    fieldIds: 'fm02_*, fm03_*, fm04_*, fm05_*, fm07_*',
    componentIds: 'WizardStepper, TextInput, NumericInput, DateInput, PhoneInput, SelectInput, AddressSelector, DocumentUploader, ConfirmDialog',
    operationId: 'OW_CIT_REF_001, OW_CIT_APP_003..006',
    authorizedAccountType: 'INDIVIDUAL | COMPANY',
    implementationFile: 'src/features/applications/ApplicationWizardPage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C07',
    journeyId: 'J06-DOCUMENT-MANAGEMENT',
    screenId: 'SCR-APP-WIZARD-FM06',
    formId: 'FM06',
    fieldIds:
      'DOC_PASSPORT_BIO, DOC_NID, DOC_PHOTO, DOC_JOB_OFFER, DOC_POLICE_CLEARANCE, DOC_TRADE_CERT, DOC_POA, DOC_SUPPORTING',
    componentIds: 'DocumentUploader, DocumentPreviewDialog, StatusChip',
    operationId: 'OW_CIT_DOC_001..003 (A04-A06, A50/A71)',
    authorizedAccountType: 'INDIVIDUAL | COMPANY',
    implementationFile: 'src/design-system/components/DocumentUploader.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C10',
    journeyId: 'J07-SIMULATED-PAYMENT',
    screenId: 'SCR-PAY-CHECKOUT / SCR-PAY-RECEIPT',
    formId: 'FM-SIM-PAY',
    fieldIds: 'simulationOutcome, idempotencyKey (BDT 1,000 + BDT 100 = BDT 1,100)',
    componentIds: 'PaymentSummaryCard, ReceiptViewer, ConfirmDialog, StatusChip',
    operationId: 'OW_CIT_PAY_001..003 (A09-A14)',
    authorizedAccountType: 'INDIVIDUAL | COMPANY',
    implementationFile: 'src/features/payments/PaymentPage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C11',
    journeyId: 'J08-ACTIVATION-CITIZEN-CLAIM',
    screenId: 'SCR-AUTH-ACTIVATE',
    formId: 'FM-CLAIM',
    fieldIds: 'claimCode, passportNumber, email, otpCode',
    componentIds: 'TextInput, SuccessState, ErrorState',
    operationId: 'OW_CIT_CLAIM_001..002 (A18/A19)',
    authorizedAccountType: 'PUBLIC',
    implementationFile: 'src/features/authentication/ActivateClaimPage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C12',
    journeyId: 'J09-APPLICATION-TRACKING',
    screenId: 'SCR-APP-DETAIL',
    formId: 'N/A',
    fieldIds: 'N/A',
    componentIds: 'LifecycleTimeline, StatusChip, InfoCard, DocumentPreviewDialog',
    operationId: 'OW_CIT_APP_002 (A17)',
    authorizedAccountType: 'INDIVIDUAL | COMPANY',
    implementationFile: 'src/features/tracking/ApplicationDetailPage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C13',
    journeyId: 'J10-EVIDENCE-CORRECTIONS',
    screenId: 'SCR-APP-EVIDENCE / SCR-APP-WIZARD (REOPENED)',
    formId: 'FM-EVIDENCE / FM02..FM07',
    fieldIds: 'applicantResponseNote, replacementDocuments, reopenedCorrectionPayload',
    componentIds: 'DocumentUploader, ConfirmDialog, StatusChip',
    operationId: 'OW_CIT_EVD_001 (A26-A28), OW_CIT_EVD_002 (A56/A57)',
    authorizedAccountType: 'INDIVIDUAL | COMPANY',
    implementationFile: 'src/features/tracking/EvidenceResponsePage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C14',
    journeyId: 'J11-VERIFICATION-REPORTS',
    screenId: 'SCR-REPORTS',
    formId: 'N/A',
    fieldIds: 'N/A',
    componentIds: 'ReportViewer, DataTable, StatusChip, EmptyState',
    operationId: 'OW_CIT_RPT_001, OW_CIT_RPT_002',
    authorizedAccountType: 'INDIVIDUAL | COMPANY',
    implementationFile: 'src/features/reports/ReportsPage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C15',
    journeyId: 'J12-NOTIFICATIONS',
    screenId: 'SCR-NOTIFICATIONS',
    formId: 'N/A',
    fieldIds: 'N/A',
    componentIds: 'NotificationList, EmptyState',
    operationId: 'OW_CIT_NTF_001..003',
    authorizedAccountType: 'INDIVIDUAL | COMPANY',
    implementationFile: 'src/features/notifications/NotificationsPage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C16',
    journeyId: 'J13-PROFILE-SETTINGS',
    screenId: 'SCR-PROFILE',
    formId: 'FM-PROFILE',
    fieldIds: 'fullNameEn, fullNameBn, phone, preferredLanguage',
    componentIds: 'TextInput, PhoneInput, SelectInput, SuccessState',
    operationId: 'OW_CIT_PRF_001',
    authorizedAccountType: 'INDIVIDUAL | COMPANY',
    implementationFile: 'src/features/profile/ProfilePage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
  {
    requirementId: 'C17',
    journeyId: 'J14-WELLBEING-GUIDANCE',
    screenId: 'SCR-WELLBEING / SCR-GUIDANCE',
    formId: 'N/A',
    fieldIds: 'N/A',
    componentIds: 'Accordion, InfoCard, PageHeader',
    operationId: 'OW_CIT_PUBLIC_001',
    authorizedAccountType: 'PUBLIC',
    implementationFile: 'src/features/wellbeing/WellbeingPage.tsx',
    frontendStatus: 'IMPLEMENTED',
    apiIntegrationStatus: 'CONTRACT_WIRED_DEV_SANDBOX_VERIFIED',
  },
] as const;

export interface B01AcceptanceRow {
  readonly requirementId: 'CIT-01' | 'CIT-02' | 'CIT-03' | 'CIT-04' | 'CIT-05' | 'CIT-06';
  readonly title: string;
  readonly frontendStatus: 'COMPLETE_VERIFIED';
  readonly hostedAcceptanceStatus: 'PARTIAL_PUBLIC_VERIFIED' | 'BLOCKED_BY_BACKEND_RELEASE';
  readonly verifiedEvidence: string;
  readonly backendDependency: string;
}

export const B01_ACCEPTANCE_MATRIX: readonly B01AcceptanceRow[] = [
  {
    requirementId: 'CIT-01',
    title: 'Authoritative API mapping',
    frontendStatus: 'COMPLETE_VERIFIED',
    hostedAcceptanceStatus: 'PARTIAL_PUBLIC_VERIFIED',
    verifiedEvidence:
      'All 36 Citizen operations (35 original + A18 claim recovery) reconciled in src/api/contracts/operations.ts with ledger IDs (A01-A86/OW13), transport kind, permissions, live-verified /help (A61 EN/BN 200 OK; SR 422), /reference/options (A62 403 FORBIDDEN on acceptance v3), /auth/v1/* (A73-A77), A18 public clientRef + requestKey contract, and client-reference auth gateway dependency.',
    backendDependency:
      'Production owbd-api Edge Function returns HTTP 404 NOT_FOUND on kxnwyeqyutuedowmrjll (re-verified 2026-12-13); /help?locale=SR returns 422 VALIDATION_FAILED; /reference/options returns 403 FORBIDDEN on acceptance v3; 34 non-public routes await production owbd-api release, A18 candidate mismatch fix, and client-reference login gateway.',
  },
  {
    requirementId: 'CIT-02',
    title: 'API request and response contracts',
    frontendStatus: 'COMPLETE_VERIFIED',
    hostedAcceptanceStatus: 'PARTIAL_PUBLIC_VERIFIED',
    verifiedEvidence:
      'Deep runtime DTO, nested FM02-FM07, foreign-key reference, ownership invariant, void/204-rejection, and { data, meta, requestId } envelope validators cover 100% of applicable remote API operations in citizenApi.ts & httpClient.ts; zero raw err.message renders in UI; live contract tests pass against owbd-api-acceptance v3 (contractVersion 1.1 EN/BN 200 OK, 422 VALIDATION_FAILED, 403 FORBIDDEN) and owbd-api-candidate v15 (OPTIONS CORS allowlist + 401 UNAUTHENTICATED).',
    backendDependency:
      'Authenticated write/read response DTOs and SR locale content support await production owbd-api deployment and active managed Auth session.',
  },
  {
    requirementId: 'CIT-03',
    title: 'Managed authentication',
    frontendStatus: 'COMPLETE_VERIFIED',
    hostedAcceptanceStatus: 'BLOCKED_BY_BACKEND_RELEASE',
    verifiedEvidence:
      'Supabase Managed Auth adapter (A73/A74/A75/A77) enforces fail-closed JWT exp verification, strictly requires backend-signed app_metadata.account_type (INDIVIDUAL/COMPANY, never defaulting to INDIVIDUAL), requires app_metadata.company_id for COMPANY accounts, removes all user_metadata authorization fallbacks, enforces Individual/Company ownership & permission isolation, and strips dev sandbox artifacts from production bundles.',
    backendDependency:
      '0 active Citizen managed Auth users on kxnwyeqyutuedowmrjll, no publishable VITE_SUPABASE_ANON_KEY handed off, no production owbd-api A78 projection, and no client-reference lookup gateway.',
  },
  {
    requirementId: 'CIT-04',
    title: 'Session persistence and security',
    frontendStatus: 'COMPLETE_VERIFIED',
    hostedAcceptanceStatus: 'BLOCKED_BY_BACKEND_RELEASE',
    verifiedEvidence:
      'In-memory bearer token lifecycle (zero localStorage/sessionStorage token storage), reconciled Managed Auth vs first-party HttpOnly cookie gateway routing in citizenApi.getSession, server-side global logout revocation (/auth/v1/logout?scope=global) with explicit revocation-failure warnings, fail-closed ownership/permission guards, proactive refresh, and BroadcastChannel cross-tab sync (SIGNED_OUT/EXPIRED/REVOKED).',
    backendDependency:
      'Live hosted session persistence across browser reload without client-side token storage requires an authorized first-party HttpOnly cookie gateway/BFF plus active managed Auth users and deployed production owbd-api.',
  },
  {
    requirementId: 'CIT-05',
    title: 'Account recovery and activation',
    frontendStatus: 'COMPLETE_VERIFIED',
    hostedAcceptanceStatus: 'BLOCKED_BY_BACKEND_RELEASE',
    verifiedEvidence:
      'Anti-enumeration recovery (A74), expired/invalid link & token replay protection, post-recovery login, A19 claim activation, and A18 public clientRef + requestKey claim recovery with runtime validators, idempotency keys, and cooldown timers verified in unit and E2E browser tests.',
    backendDependency:
      'A18 has a confirmed contract mismatch in owbd-api-candidate v15 (Rev08 authenticated caseId helper vs approved public clientRef + requestKey); real recovery/activation delivery requires production owbd-api and active managed Auth delivery.',
  },
  {
    requirementId: 'CIT-06',
    title: 'Production API connectivity',
    frontendStatus: 'COMPLETE_VERIFIED',
    hostedAcceptanceStatus: 'BLOCKED_BY_BACKEND_RELEASE',
    verifiedEvidence:
      'Strict HTTPS validation, automatic service-role JWT & secret key rejection, CORS-compliant credentialsMode, build-time & CI public deployment security gates, runnable release gate CLI (verify:release-gate) separating uncertified previews from certified-production releases, and fail-closed CI blocking when mandatory hosted checks are BLOCKED, SKIPPED, or FAIL.',
    backendDependency:
      'Production owbd-api Edge Function is not deployed (HTTP 404 NOT_FOUND); VITE_API_BASE_URL, VITE_SUPABASE_URL, and publishable VITE_SUPABASE_ANON_KEY must be supplied once production release is live.',
  },
] as const;

export type ReleaseGateTestState = 'PASS' | 'FAIL' | 'BLOCKED' | 'SKIPPED';

export interface ReleaseGateEvaluation {
  readonly completeHostedAcceptanceAllowed: boolean;
  readonly overallStatus: 'ACCEPTED' | 'BLOCKED_PENDING_HOSTED_BACKEND' | 'FAILED';
  readonly blockingReasons: readonly string[];
}

/**
 * Enforces Fix 08 release-gate honesty: complete B01 functional acceptance can NEVER be claimed
 * while any mandatory hosted check is FAIL, BLOCKED, or SKIPPED.
 */
export function evaluateB01ReleaseGate(results: {
  readonly localUnitAndSecurity: ReleaseGateTestState;
  readonly hostedPublicHelpContract: ReleaseGateTestState;
  readonly hostedProductionApiAvailability: ReleaseGateTestState;
  readonly hostedManagedAuthFlows: ReleaseGateTestState;
  readonly hostedSessionRestoreAndLogout: ReleaseGateTestState;
}): ReleaseGateEvaluation {
  const entries = Object.entries(results) as [string, ReleaseGateTestState][];
  const failed = entries.filter(([, state]) => state === 'FAIL').map(([name]) => name);
  if (failed.length > 0) {
    return {
      completeHostedAcceptanceAllowed: false,
      overallStatus: 'FAILED',
      blockingReasons: failed.map((name) => `Mandatory check failed: ${name}`),
    };
  }
  const notPassed = entries.filter(([, state]) => state !== 'PASS');
  if (notPassed.length > 0) {
    return {
      completeHostedAcceptanceAllowed: false,
      overallStatus: 'BLOCKED_PENDING_HOSTED_BACKEND',
      blockingReasons: notPassed.map(([name, state]) => `${name} is ${state}`),
    };
  }
  return {
    completeHostedAcceptanceAllowed: true,
    overallStatus: 'ACCEPTED',
    blockingReasons: [],
  };
}
