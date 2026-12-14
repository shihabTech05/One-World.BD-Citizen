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

export type WorkPackagePhase = 'PHASE_01' | 'PHASE_02_B02' | 'PHASE_02_B03';
export type SourceImplementationState = 'COMPLETE';
export type LocalVerificationState = 'PASS_UNIT_AND_BROWSER' | 'PASS_UNIT_VERIFIED';
export type ApiIntegrationState =
  | 'LOCAL_SANDBOX_AND_CONTRACT_WIRED'
  | 'PUBLIC_V3_PARTIAL_PROD_404'
  | 'MANAGED_AUTH_ADAPTER_WIRED_AWAITING_KEYS';
export type HostedAcceptanceState =
  | 'NOT_APPLICABLE_LOCAL_BUILD'
  | 'PARTIAL_PUBLIC_V3_VERIFIED'
  | 'BLOCKED_PRODUCTION_API_404'
  | 'BLOCKED_MANAGED_AUTH_PROVISIONING';
export type ReleaseState = 'UNRELEASED_PENDING_HOSTED_BACKEND' | 'LOCAL_PREVIEW_READY';

export interface V20WorkPackageRow {
  readonly wpId: string;
  readonly phase: WorkPackagePhase;
  readonly title: string;
  readonly implementationFiles: readonly string[];
  readonly sourceImplementation: SourceImplementationState;
  readonly localVerification: LocalVerificationState;
  readonly apiIntegration: ApiIntegrationState;
  readonly hostedAcceptance: HostedAcceptanceState;
  readonly releaseStatus: ReleaseState;
}

/**
 * Citizen V2.0 FINAL — 35 authorized work packages:
 * - Phase 01: 20 work packages (P01-01 .. P01-20)
 * - Phase 02 B02: 4 work packages (B02-01 .. B02-04)
 * - Phase 02 B03: 11 work packages (B03-01 .. B03-11)
 */
export const V20_WORK_PACKAGE_MATRIX: readonly V20WorkPackageRow[] = [
  // Phase 01 (20 Work Packages)
  {
    wpId: 'P01-01',
    phase: 'PHASE_01',
    title: 'Reproducible npm dependency manifest, lockfile, and Node 22 CI workflow',
    implementationFiles: ['package.json', 'package-lock.json', '.github/workflows/citizen-pages.yml'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'NOT_APPLICABLE_LOCAL_BUILD',
    releaseStatus: 'LOCAL_PREVIEW_READY',
  },
  {
    wpId: 'P01-02',
    phase: 'PHASE_01',
    title: 'Centralized MUI design system, tokens, typography, and national branding',
    implementationFiles: ['src/design-system/theme/theme.ts', 'src/design-system/tokens/tokens.ts', 'src/design-system/components/BrandIdentity.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'NOT_APPLICABLE_LOCAL_BUILD',
    releaseStatus: 'LOCAL_PREVIEW_READY',
  },
  {
    wpId: 'P01-03',
    phase: 'PHASE_01',
    title: 'Trilingual localization (EN, BN, SR) with 100% key parity and locale selectors',
    implementationFiles: ['src/localization/i18n.tsx', 'src/localization/en.ts', 'src/localization/bn.ts', 'src/localization/sr.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'PUBLIC_V3_PARTIAL_PROD_404',
    hostedAcceptance: 'PARTIAL_PUBLIC_V3_VERIFIED',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-04',
    phase: 'PHASE_01',
    title: 'Standardized shared MUI FormControls across authentication, profile, roster, and wizard',
    implementationFiles: ['src/design-system/components/FormControls.tsx', 'src/design-system/components/AddressSelector.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'NOT_APPLICABLE_LOCAL_BUILD',
    releaseStatus: 'LOCAL_PREVIEW_READY',
  },
  {
    wpId: 'P01-05',
    phase: 'PHASE_01',
    title: 'React and TypeScript discipline (memoized tables/options, strict types, inline field errors)',
    implementationFiles: ['src/features/individual/IndividualDashboardPage.tsx', 'src/features/company/CompanyDashboardPage.tsx', 'src/features/company/CompanyRosterPage.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'NOT_APPLICABLE_LOCAL_BUILD',
    releaseStatus: 'LOCAL_PREVIEW_READY',
  },
  {
    wpId: 'P01-06',
    phase: 'PHASE_01',
    title: 'Reconciliation of all 36 Citizen API operation identities (A01-A86 + OW13)',
    implementationFiles: ['src/api/contracts/operations.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'PUBLIC_V3_PARTIAL_PROD_404',
    hostedAcceptance: 'PARTIAL_PUBLIC_V3_VERIFIED',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-07',
    phase: 'PHASE_01',
    title: 'Deep runtime DTO, envelope, foreign-key, and preview-URL schema validators',
    implementationFiles: ['src/api/contracts/runtimeValidators.ts', 'src/api/contracts/types.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'PARTIAL_PUBLIC_V3_VERIFIED',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-08',
    phase: 'PHASE_01',
    title: 'Unified translated API error formatting with zero raw err.message UI leaks',
    implementationFiles: ['src/api/contracts/runtimeValidators.ts', 'src/design-system/components/FeedbackStates.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'NOT_APPLICABLE_LOCAL_BUILD',
    releaseStatus: 'LOCAL_PREVIEW_READY',
  },
  {
    wpId: 'P01-09',
    phase: 'PHASE_01',
    title: 'Origin restrictions, HTTPS/redirect enforcement, and multipart FormData request transport',
    implementationFiles: ['src/api/client/httpClient.ts', 'src/app/configuration/env.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-10',
    phase: 'PHASE_01',
    title: 'Supabase Managed Authentication adapter (A73-A77) with password visibility toggle',
    implementationFiles: ['src/api/client/managedAuthClient.ts', 'src/features/authentication/LoginPage.tsx', 'src/features/authentication/RegisterPage.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'MANAGED_AUTH_ADAPTER_WIRED_AWAITING_KEYS',
    hostedAcceptance: 'BLOCKED_MANAGED_AUTH_PROVISIONING',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-11',
    phase: 'PHASE_01',
    title: 'A78 fail-closed account_type and company_id authorization enforcement',
    implementationFiles: ['src/api/client/managedAuthClient.ts', 'src/api/client/applicationRules.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'MANAGED_AUTH_ADAPTER_WIRED_AWAITING_KEYS',
    hostedAcceptance: 'BLOCKED_MANAGED_AUTH_PROVISIONING',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-12',
    phase: 'PHASE_01',
    title: 'Memory-only bearer session restoration and proactive token refresh',
    implementationFiles: ['src/app/providers/AuthProvider.tsx', 'src/app/configuration/sessionRules.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'MANAGED_AUTH_ADAPTER_WIRED_AWAITING_KEYS',
    hostedAcceptance: 'BLOCKED_MANAGED_AUTH_PROVISIONING',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-13',
    phase: 'PHASE_01',
    title: 'Global logout revocation (A77), explicit failure warning, and BroadcastChannel sync',
    implementationFiles: ['src/app/providers/AuthProvider.tsx', 'src/api/client/managedAuthClient.ts', 'src/api/endpoints/citizenApi.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'MANAGED_AUTH_ADAPTER_WIRED_AWAITING_KEYS',
    hostedAcceptance: 'BLOCKED_MANAGED_AUTH_PROVISIONING',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-14',
    phase: 'PHASE_01',
    title: 'Anti-enumeration password recovery and token replay protection (A74)',
    implementationFiles: ['src/features/authentication/RecoveryPage.tsx', 'src/api/endpoints/citizenApi.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'MANAGED_AUTH_ADAPTER_WIRED_AWAITING_KEYS',
    hostedAcceptance: 'BLOCKED_MANAGED_AUTH_PROVISIONING',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-15',
    phase: 'PHASE_01',
    title: 'Citizen claim activation (A19) and public clientRef + requestKey recovery (A18)',
    implementationFiles: ['src/features/authentication/ActivateClaimPage.tsx', 'src/api/endpoints/citizenApi.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-16',
    phase: 'PHASE_01',
    title: 'Individual and Company route guards and cross-account ownership isolation',
    implementationFiles: ['src/app/router/AppRouter.tsx', 'src/api/devSandbox/sandboxServer.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-17',
    phase: 'PHASE_01',
    title: 'Public home corridor portal, wellbeing articles, and pre-departure guidance (A61)',
    implementationFiles: ['src/features/public/PublicHomePage.tsx', 'src/features/wellbeing/WellbeingPage.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'PUBLIC_V3_PARTIAL_PROD_404',
    hostedAcceptance: 'PARTIAL_PUBLIC_V3_VERIFIED',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-18',
    phase: 'PHASE_01',
    title: 'Profile preferences and language synchronization (A20)',
    implementationFiles: ['src/features/profile/ProfilePage.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'P01-19',
    phase: 'PHASE_01',
    title: 'Production bundle asset security and dev-sandbox tree-shake exclusion',
    implementationFiles: ['vite.config.ts', 'scripts/verify-release-gate.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'NOT_APPLICABLE_LOCAL_BUILD',
    releaseStatus: 'LOCAL_PREVIEW_READY',
  },
  {
    wpId: 'P01-20',
    phase: 'PHASE_01',
    title: 'Enforceable release gate CLI and requirement-level acceptance matrix',
    implementationFiles: ['scripts/verify-release-gate.ts', 'src/api/contracts/acceptanceMatrix.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },

  // Phase 02 B02 (4 Work Packages)
  {
    wpId: 'B02-01',
    phase: 'PHASE_02_B02',
    title: 'Individual workspace dashboard, action alerts, KPI cards, and application queue',
    implementationFiles: ['src/features/individual/IndividualDashboardPage.tsx', 'src/features/applications/ApplicationsListPage.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B02-02',
    phase: 'PHASE_02_B02',
    title: 'Company workspace dashboard, isolation notice, roster metrics, and case queue',
    implementationFiles: ['src/features/company/CompanyDashboardPage.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B02-03',
    phase: 'PHASE_02_B02',
    title: 'Company citizen roster management with add-citizen validation and claim codes',
    implementationFiles: ['src/features/company/CompanyRosterPage.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B02-04',
    phase: 'PHASE_02_B02',
    title: 'Authenticated locale-scoped reference datasets (8 divisions, 64 districts, trades, slots)',
    implementationFiles: ['src/api/devSandbox/referenceGeography.ts', 'src/api/endpoints/citizenApi.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },

  // Phase 02 B03 (11 Work Packages)
  {
    wpId: 'B03-01',
    phase: 'PHASE_02_B03',
    title: 'Application draft creation, save, cancellation, and optimistic revision locking (A01-A03)',
    implementationFiles: ['src/features/applications/ApplicationWizardPage.tsx', 'src/api/endpoints/citizenApi.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B03-02',
    phase: 'PHASE_02_B03',
    title: 'FM02 personal identity step with exact calendar age and NID validation',
    implementationFiles: ['src/features/applications/wizard/FM02PersonalStep.tsx', 'src/utilities/validation.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B03-03',
    phase: 'PHASE_02_B03',
    title: 'FM03 passport step with format, non-future issue date, and 6-month expiry checks',
    implementationFiles: ['src/features/applications/wizard/FM03PassportStep.tsx', 'src/utilities/validation.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B03-04',
    phase: 'PHASE_02_B03',
    title: 'FM04 contact and Bangladesh Division/District address selector (V1.2 compliant)',
    implementationFiles: ['src/features/applications/wizard/FM04ContactAddressStep.tsx', 'src/design-system/components/AddressSelector.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B03-05',
    phase: 'PHASE_02_B03',
    title: 'FM05 Serbia employment and trade step with finite numeric salary/experience bounds',
    implementationFiles: ['src/features/applications/wizard/FM05EmploymentStep.tsx', 'src/utilities/validation.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B03-06',
    phase: 'PHASE_02_B03',
    title: 'FM06 real binary private document upload (multipart FormData, MIME/size/0-byte checks)',
    implementationFiles: ['src/design-system/components/DocumentUploader.tsx', 'src/api/endpoints/citizenApi.ts', 'src/api/devSandbox/sandboxServer.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B03-07',
    phase: 'PHASE_02_B03',
    title: 'FM06 authorized document preview with https:/blob: validation and object-URL cleanup',
    implementationFiles: ['src/design-system/components/DocumentUploader.tsx', 'src/api/contracts/runtimeValidators.ts', 'src/api/devSandbox/sandboxServer.ts'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B03-08',
    phase: 'PHASE_02_B03',
    title: 'FM07 full cross-step review, permanent address summary, and final submission (A08)',
    implementationFiles: ['src/features/applications/wizard/FM07ReviewSubmitStep.tsx', 'src/features/applications/ApplicationWizardPage.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B03-09',
    phase: 'PHASE_02_B03',
    title: 'Application tracking detail view, locked snapshot, and lifecycle timeline (A17)',
    implementationFiles: ['src/features/tracking/ApplicationDetailPage.tsx', 'src/design-system/components/LifecycleTimeline.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B03-10',
    phase: 'PHASE_02_B03',
    title: 'Evidence request response (A26-A28/A70) and reopened correction resubmission (A56/A57)',
    implementationFiles: ['src/features/tracking/EvidenceResponsePage.tsx', 'src/features/applications/ApplicationWizardPage.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    wpId: 'B03-11',
    phase: 'PHASE_02_B03',
    title: 'Simulated payment checkout/receipt (A09-A14), verification reports (A46/A80), and notices (A65/A66)',
    implementationFiles: ['src/features/payments/PaymentPage.tsx', 'src/features/reports/ReportsPage.tsx', 'src/features/notifications/NotificationsPage.tsx'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
] as const;

export interface CitDeliverableRow {
  readonly deliverableId:
    | 'CIT-D01'
    | 'CIT-D02'
    | 'CIT-D03'
    | 'CIT-D04'
    | 'CIT-D05'
    | 'CIT-D06'
    | 'CIT-D07'
    | 'CIT-D08'
    | 'CIT-D09'
    | 'CIT-D10'
    | 'CIT-D11'
    | 'CIT-D12'
    | 'CIT-D13'
    | 'CIT-D14'
    | 'CIT-D15'
    | 'CIT-D16'
    | 'CIT-D17';
  readonly title: string;
  readonly linkedWps: readonly string[];
  readonly sourceImplementation: SourceImplementationState;
  readonly localVerification: LocalVerificationState;
  readonly apiIntegration: ApiIntegrationState;
  readonly hostedAcceptance: HostedAcceptanceState;
  readonly releaseStatus: ReleaseState;
}

export const CIT_D_DELIVERABLE_MATRIX: readonly CitDeliverableRow[] = [
  {
    deliverableId: 'CIT-D01',
    title: 'Reproducible npm lockfile and Node 22 CI pipeline',
    linkedWps: ['P01-01'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'NOT_APPLICABLE_LOCAL_BUILD',
    releaseStatus: 'LOCAL_PREVIEW_READY',
  },
  {
    deliverableId: 'CIT-D02',
    title: 'Centralized MUI design system and FormControls library',
    linkedWps: ['P01-02', 'P01-04', 'P01-05'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'NOT_APPLICABLE_LOCAL_BUILD',
    releaseStatus: 'LOCAL_PREVIEW_READY',
  },
  {
    deliverableId: 'CIT-D03',
    title: 'Trilingual localization (EN, BN, SR) with 100% key parity',
    linkedWps: ['P01-03'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'PUBLIC_V3_PARTIAL_PROD_404',
    hostedAcceptance: 'PARTIAL_PUBLIC_V3_VERIFIED',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D04',
    title: '36-operation API registry and deep runtime validators',
    linkedWps: ['P01-06', 'P01-07', 'P01-08'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'PUBLIC_V3_PARTIAL_PROD_404',
    hostedAcceptance: 'PARTIAL_PUBLIC_V3_VERIFIED',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D05',
    title: 'API origin hardening, redirect blocking, and multipart FormData transport',
    linkedWps: ['P01-09'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D06',
    title: 'Managed Auth (A73-A77) and A78 fail-closed account authorization',
    linkedWps: ['P01-10', 'P01-11'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'MANAGED_AUTH_ADAPTER_WIRED_AWAITING_KEYS',
    hostedAcceptance: 'BLOCKED_MANAGED_AUTH_PROVISIONING',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D07',
    title: 'Session restoration, memory-only tokens, and A77 global logout',
    linkedWps: ['P01-12', 'P01-13'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'MANAGED_AUTH_ADAPTER_WIRED_AWAITING_KEYS',
    hostedAcceptance: 'BLOCKED_MANAGED_AUTH_PROVISIONING',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D08',
    title: 'Recovery (A74) and Citizen Claim Activation/Recovery (A18/A19)',
    linkedWps: ['P01-14', 'P01-15'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D09',
    title: 'Public portal, wellbeing, and pre-departure guidance (A61)',
    linkedWps: ['P01-17'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'PUBLIC_V3_PARTIAL_PROD_404',
    hostedAcceptance: 'PARTIAL_PUBLIC_V3_VERIFIED',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D10',
    title: 'Individual workspace dashboard and application queue',
    linkedWps: ['P01-16', 'B02-01'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D11',
    title: 'Company workspace dashboard and citizen roster management',
    linkedWps: ['P01-16', 'B02-02', 'B02-03', 'B02-04'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D12',
    title: 'FM02-FM05 personal, passport, contact/address, and employment validation',
    linkedWps: ['B03-01', 'B03-02', 'B03-03', 'B03-04', 'B03-05'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D13',
    title: 'FM06 real binary private document upload and authorized inline preview',
    linkedWps: ['B03-06', 'B03-07'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D14',
    title: 'FM07 review, declaration lock, and final submission (A08)',
    linkedWps: ['B03-08'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D15',
    title: 'Application tracking, evidence response, and reopened correction loop',
    linkedWps: ['B03-09', 'B03-10'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D16',
    title: 'Simulated payments, verification reports, notifications, and profile settings',
    linkedWps: ['P01-18', 'B03-11'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_AND_BROWSER',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
  {
    deliverableId: 'CIT-D17',
    title: 'Production asset security, release gate CLI, and V2.0 acceptance matrix',
    linkedWps: ['P01-19', 'P01-20'],
    sourceImplementation: 'COMPLETE',
    localVerification: 'PASS_UNIT_VERIFIED',
    apiIntegration: 'LOCAL_SANDBOX_AND_CONTRACT_WIRED',
    hostedAcceptance: 'BLOCKED_PRODUCTION_API_404',
    releaseStatus: 'UNRELEASED_PENDING_HOSTED_BACKEND',
  },
] as const;

