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
    operationId: 'OW_CIT_EVD_001 (A27/A70), OW_CIT_EVD_002 (A02/A07/A08)',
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
      'All 36 Citizen operations reconciled in src/api/contracts/operations.ts with ledger IDs (A01-A86/OW13), transport kind, and permissions: 32/36 hold evidence-backed standalone authoritativePath entries (including A18 /account/activation/recover, A19 /account/activation/claim, A27 /me/requests/:requestId/response, OW13-A04 POST /company/citizens, OW13-A05 GET /company/citizens, and OW13-A06 GET /company/citizens/:citizenId), and 4/36 composite/collection contracts (OW_CIT_APP_001, OW_CIT_DASH_001, OW_CIT_RPT_001, OW_CIT_EVD_002 A02->A07->A08) record complete authoritative lifecyclePaths while retaining honest null standalone paths (36/36 frontend contracts reconciled).',
    backendDependency:
      'Production owbd-api Edge Function returns HTTP 404 NOT_FOUND on kxnwyeqyutuedowmrjll (re-verified 2026-12-14); /help?locale=SR returns 422 VALIDATION_FAILED (frontend safely requests EN with approved fallback notice); A62 trade and Serbia city catalogs return 403 FORBIDDEN on candidate; governed reopened-case transition on A02/A08 requires backend confirmation where A02/A08 currently enforce DRAFT state.',
  },
  {
    requirementId: 'CIT-02',
    title: 'API request and response contracts',
    frontendStatus: 'COMPLETE_VERIFIED',
    hostedAcceptanceStatus: 'PARTIAL_PUBLIC_VERIFIED',
    verifiedEvidence:
      'Deep runtime DTO, canonical A02 FM02-FM05 serialization (excluding FM07 and UI-only upazila keys), A19 AccountView, A18 non-fabricated AcceptedView, A08 live GET /help NOTICE version resolution, A27 RequestView + A17 readback, OW13-A04 strict 4-field create + { citizen, case } + FM02-FM05 transfer, OW13-A05 Page<CitizenRow>, OW13-A06 { citizen, cases: Page<CaseRow> }, cursor-paginated case list (validateHostedApplicationPage), payment order/status (A09-A12), authoritative released-report projection (A80), case requests (A70), A62 public catalog composition, ownership invariant, void/204-rejection, and { data, meta, requestId } envelope validators cover 100% of applicable remote API operations in citizenApi.ts & httpClient.ts; zero raw err.message renders in UI.',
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
      'Approved simplified memory-only Managed Auth session lifecycle: zero localStorage/sessionStorage token storage, no unapproved BFF assumption, monotonic sessionGeneration tracking, proactive pre-expiry refresh, A78/A85 session verification, fail-closed reload/expiry handling, A77 file-grant revocation + global logout (/auth/v1/logout?scope=global), and BroadcastChannel cross-tab sync (SIGNED_OUT/EXPIRED/REVOKED).',
    backendDependency:
      'Live hosted session verification, refresh, and A77 global revocation await active managed Auth users, publishable VITE_SUPABASE_ANON_KEY, and deployed production owbd-api.',
  },
  {
    requirementId: 'CIT-05',
    title: 'Account recovery and activation',
    frontendStatus: 'COMPLETE_VERIFIED',
    hostedAcceptanceStatus: 'BLOCKED_BY_BACKEND_RELEASE',
    verifiedEvidence:
      'Anti-enumeration recovery (A74), expired/invalid link & token replay protection, post-recovery login, reconciled A19 claim activation (POST /account/activation/claim preserving exact opaque token bytes, validating AccountView with status ACTIVE, and refreshing workspace projection via managed session), and reconciled A18 recovery (POST /account/activation/recover with exact clientRef + requestKey wire schema and zero fabricated cooldown) verified in unit and E2E tests.',
    backendDependency:
      'Candidate A18/A19 endpoints return 401 auth gate and production owbd-api returns 404 NOT_FOUND; live activation/recovery execution requires production owbd-api and active delivery setup.',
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

export type MatrixStatus =
  | 'NOT_STARTED'
  | 'PARTIAL'
  | 'IMPLEMENTED'
  | 'PASS'
  | 'FAIL'
  | 'BLOCKED'
  | 'SKIPPED'
  | 'NOT_APPLICABLE';

export type WorkPackagePhase = 'PHASE_01' | 'PHASE_02_B02' | 'PHASE_02_B03';

export interface CitizenWorkPackageRow {
  readonly wpId: string;
  readonly phase: WorkPackagePhase;
  readonly title: string;
  readonly implementationFiles: readonly string[];
  readonly sourceImplementation: MatrixStatus;
  readonly localVerification: MatrixStatus;
  readonly contractReconciliation: MatrixStatus;
  readonly hostedAcceptance: MatrixStatus;
  readonly productionRelease: MatrixStatus;
  readonly notes: string;
}

/**
 * Canonical 35 authorized work packages across Phase 01 and Phase 02:
 * - Phase 01: 20 work packages (P01-01 .. P01-20)
 * - Phase 02 B02: 4 work packages (P02-C01 .. P02-C04)
 * - Phase 02 B03: 11 work packages (P02-C05 .. P02-C15)
 *
 * Every dimension (source implementation, local verification, contract reconciliation,
 * hosted acceptance, production release) is reported independently and honestly.
 */
export const CITIZEN_WORK_PACKAGE_MATRIX: readonly CitizenWorkPackageRow[] = [
  // Phase 01 (20 Work Packages)
  {
    wpId: 'P01-01',
    phase: 'PHASE_01',
    title: 'Reproducible npm dependency manifest, lockfile, and Node 22 CI workflow',
    implementationFiles: ['package.json', 'package-lock.json', '.github/workflows/citizen-pages.yml'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'NOT_APPLICABLE',
    hostedAcceptance: 'NOT_APPLICABLE',
    productionRelease: 'BLOCKED',
    notes: 'Extraneous packages pruned (0 vulnerabilities, clean npm ls); production release awaits live backend.',
  },
  {
    wpId: 'P01-02',
    phase: 'PHASE_01',
    title: 'Centralized MUI design system, tokens, typography, and national branding',
    implementationFiles: ['src/design-system/theme/theme.ts', 'src/design-system/tokens/tokens.ts', 'src/design-system/components/BrandIdentity.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'NOT_APPLICABLE',
    hostedAcceptance: 'NOT_APPLICABLE',
    productionRelease: 'BLOCKED',
    notes: 'Approved #0D3F77/#092D56/#E7EEF6 palette, Poppins/Noto fonts, and national emblems verified.',
  },
  {
    wpId: 'P01-03',
    phase: 'PHASE_01',
    title: 'Trilingual localization (EN, BN, SR) with 100% key parity and locale selectors',
    implementationFiles: ['src/localization/i18n.tsx', 'src/localization/en.ts', 'src/localization/bn.ts', 'src/localization/sr.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'PARTIAL',
    productionRelease: 'BLOCKED',
    notes: '100% EN/BN/SR UI key parity reconciled with backend EN/BN contract (SR UI safely queries EN backend content with approved English fallback notice, zero 422 errors, zero fabricated SR backend translations).',
  },
  {
    wpId: 'P01-04',
    phase: 'PHASE_01',
    title: 'Standardized shared MUI FormControls including CitizenAutocompleteField',
    implementationFiles: ['src/design-system/components/FormControls.tsx', 'src/design-system/components/AddressSelector.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'NOT_APPLICABLE',
    hostedAcceptance: 'NOT_APPLICABLE',
    productionRelease: 'BLOCKED',
    notes: 'All shared text/password/select/autocomplete/date/phone/numeric/radio/checkbox controls adopted.',
  },
  {
    wpId: 'P01-05',
    phase: 'PHASE_01',
    title: 'React/TypeScript discipline and actor/session-scoped TanStack Query cache isolation',
    implementationFiles: ['src/app/configuration/queryKeys.ts', 'src/app/providers/AuthProvider.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'NOT_APPLICABLE',
    hostedAcceptance: 'NOT_APPLICABLE',
    productionRelease: 'BLOCKED',
    notes: 'All protected queries scoped by actorId, accountType, companyId, and sessionGeneration.',
  },
  {
    wpId: 'P01-06',
    phase: 'PHASE_01',
    title: 'Reconciliation of all 36 Citizen API operation identities (32 standalone + 4 composite = 36/36 reconciled)',
    implementationFiles: ['src/api/contracts/operations.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'All 36 Citizen operations registered with exact V5.4 contract mapping: 32 standalone authoritativePath entries (including A18/A19/A27 and OW13-A04/A05/A06 /company/citizens) + 4 composite/collection contracts (OW_CIT_APP_001, OW_CIT_DASH_001, OW_CIT_RPT_001, OW_CIT_EVD_002) reconciled with full lifecyclePaths (36/36 frontend contracts reconciled).',
  },
  {
    wpId: 'P01-07',
    phase: 'PHASE_01',
    title: 'Deep runtime DTO, envelope, document-grant, and JWT identity validators',
    implementationFiles: ['src/api/contracts/runtimeValidators.ts', 'src/api/contracts/types.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'PARTIAL',
    productionRelease: 'BLOCKED',
    notes: 'Deep runtime validation reconciled across all authoritative contracts (A01-A14, A17, A20, A50, A61, A62, A65, A66, A70, A71, A78, A80, A85) including payment status snapshots, released-report projections, case requests, and 100% of remote responses; live authenticated DTOs await production owbd-api.',
  },
  {
    wpId: 'P01-08',
    phase: 'PHASE_01',
    title: 'Unified translated API error formatting with zero raw err.message UI leaks',
    implementationFiles: ['src/api/contracts/runtimeValidators.ts', 'src/design-system/components/FeedbackStates.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'NOT_APPLICABLE',
    productionRelease: 'BLOCKED',
    notes: 'All UI errors route through formatUserFacingApiError across EN/BN/SR.',
  },
  {
    wpId: 'P01-09',
    phase: 'PHASE_01',
    title: 'Origin allowlist hardening, redirect blocking, and Edge-Function-compatible idempotency/revision wire transport',
    implementationFiles: ['src/api/client/httpClient.ts', 'src/app/configuration/env.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Blocks foreign *.supabase.co refs and unapproved hosts; carries requestKey & expectedVersion in JSON body / query params.',
  },
  {
    wpId: 'P01-10',
    phase: 'PHASE_01',
    title: 'Supabase Managed Authentication adapter (A73-A77) with real JWT session_id identity',
    implementationFiles: ['src/api/client/managedAuthClient.ts', 'src/features/authentication/LoginPage.tsx', 'src/features/authentication/RegisterPage.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Extracts real session_id/sub from JWT (zero fabricated sb_ IDs); hosted pass blocked by missing anon key and live Citizen test accounts.',
  },
  {
    wpId: 'P01-11',
    phase: 'PHASE_01',
    title: 'A78 authoritative account authorization including PRE_ENROLLMENT vs activated distinction',
    implementationFiles: ['src/api/client/managedAuthClient.ts', 'src/api/contracts/runtimeValidators.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Resolves A78 + A85 account state without inferring activation from provider contact verification; blocks all BD/RS staff roles and workspaces; awaits live owbd-api.',
  },
  {
    wpId: 'P01-12',
    phase: 'PHASE_01',
    title: 'Memory-only bearer session restoration, session generation tracking, and proactive refresh',
    implementationFiles: ['src/app/providers/AuthProvider.tsx', 'src/app/configuration/sessionRules.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to approved simplified memory-only Managed Auth session lifecycle (zero localStorage/sessionStorage token storage, no mandatory cookie BFF, monotonic sessionGeneration, proactive refresh, A78/A85 verification, fail-closed cold reload).',
  },
  {
    wpId: 'P01-13',
    phase: 'PHASE_01',
    title: 'Global logout revocation (A77), file-grant invalidation, and BroadcastChannel cross-tab sync',
    implementationFiles: ['src/app/providers/AuthProvider.tsx', 'src/api/client/managedAuthClient.ts', 'src/api/endpoints/citizenApi.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Fail-closed A77 file-grant revocation with guaranteed provider logout execution and BroadcastChannel SIGNED_OUT sync; live server revocation awaits production owbd-api.',
  },
  {
    wpId: 'P01-14',
    phase: 'PHASE_01',
    title: 'Anti-enumeration password recovery and token replay protection (A74)',
    implementationFiles: ['src/features/authentication/RecoveryPage.tsx', 'src/api/endpoints/citizenApi.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Anti-enumeration UX and replay protection verified locally; live delivery awaits Supabase Auth keys.',
  },
  {
    wpId: 'P01-15',
    phase: 'PHASE_01',
    title: 'Citizen claim activation (A19) and public clientRef + requestKey recovery (A18)',
    implementationFiles: ['src/features/authentication/ActivateClaimPage.tsx', 'src/api/endpoints/citizenApi.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to exact V5.4 contracts: A19 POST /account/activation/claim preserves exact opaque token bytes (no uppercase/CLM- regex), consumes AccountView (status ACTIVE) and refreshes workspace projection via existing managed session; A18 POST /account/activation/recover sends exact clientRef + requestKey and never fabricates cooldownSeconds.',
  },
  {
    wpId: 'P01-16',
    phase: 'PHASE_01',
    title: 'Individual and Company route guards and cross-account ownership isolation',
    implementationFiles: ['src/app/router/AppRouter.tsx', 'src/api/devSandbox/sandboxServer.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled A78/A85 scope enforcement, strict x-owbd-context (INDIVIDUAL|COMPANY) header binding, BD/RS staff role blocking, and cross-account ownership isolation for applications and A50/A71 file grants; awaits live RLS/API verification.',
  },
  {
    wpId: 'P01-17',
    phase: 'PHASE_01',
    title: 'Public home corridor portal, wellbeing articles, and pre-departure guidance (A61)',
    implementationFiles: ['src/features/public/PublicHomePage.tsx', 'src/features/wellbeing/WellbeingPage.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'PARTIAL',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to live-verified A61 GET /help?locale=EN|BN (200 OK on acceptance v3 & candidate v20) with approved SR->EN backend fetch & localized fallback notice (no 422, no fabricated SR translations); production owbd-api returns 404.',
  },
  {
    wpId: 'P01-18',
    phase: 'PHASE_01',
    title: 'Profile preferences and language synchronization (A20)',
    implementationFiles: ['src/features/profile/ProfilePage.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to authoritative A85 GET /me/preferences readback + A20 PATCH /me/preferences with UUIDv4 requestKey, expectedVersion, and same-account revision confirmation; awaits production owbd-api.',
  },
  {
    wpId: 'P01-19',
    phase: 'PHASE_01',
    title: 'Production bundle asset security and dev-sandbox tree-shake exclusion',
    implementationFiles: ['vite.config.ts', 'scripts/verify-release-gate.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'NOT_APPLICABLE',
    hostedAcceptance: 'NOT_APPLICABLE',
    productionRelease: 'BLOCKED',
    notes: 'No synthetic sandbox modules or internal assets shipped in production build.',
  },
  {
    wpId: 'P01-20',
    phase: 'PHASE_01',
    title: 'Executable hosted lifecycle acceptance runner and honest release gate CLI',
    implementationFiles: ['scripts/verify-release-gate.ts', 'src/api/contracts/acceptanceMatrix.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Structured lifecycle runner implemented and unit-tested; live execution blocked by production 404 & missing test credentials.',
  },

  // Phase 02 B02 (4 Work Packages: P02-C01 .. P02-C04)
  {
    wpId: 'P02-C01',
    phase: 'PHASE_02_B02',
    title: 'Individual workspace dashboard, action alerts, KPI cards, and application queue',
    implementationFiles: ['src/features/individual/IndividualDashboardPage.tsx', 'src/features/applications/ApplicationsListPage.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled full cursor-paginated GET /cases list with page/total/cycle integrity feeding full-dataset dashboard KPIs (never page-1 only), actor/session-scoped queries, and explicit recovery states; awaits production owbd-api.',
  },
  {
    wpId: 'P02-C02',
    phase: 'PHASE_02_B02',
    title: 'Company workspace dashboard, isolation notice, roster metrics, and case queue',
    implementationFiles: ['src/features/company/CompanyDashboardPage.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled COMPANY-scoped cursor-paginated cases, strict isolation notice, and graceful unavailable roster metric display (renders em-dash instead of fabricated 0 when standalone roster endpoint is unpublished); awaits production owbd-api.',
  },
  {
    wpId: 'P02-C03',
    phase: 'PHASE_02_B02',
    title: 'Company citizen roster management (OW13-A04/A05/A06 create, list, detail, and FM02-FM05 draft transfer)',
    implementationFiles: ['src/features/company/CompanyRosterPage.tsx', 'src/api/endpoints/citizenApi.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to exact OW13 contracts: OW13-A04 POST /company/citizens strictly sends { expectedVersion, authorityConfirmed: true, authorityNoticeVersion, requestKey } (zero forbidden top-level personal fields), requires authoritative company revision, validates { citizen, case }, and transfers applicant details via canonical A02 FM02-FM05; OW13-A05 GET /company/citizens validates Page<CitizenRow>; OW13-A06 GET /company/citizens/:citizenId validates { citizen, cases: Page<CaseRow> }; remote generic PATCH remains fail-closed (503 UNAVAILABLE).',
  },
  {
    wpId: 'P02-C04',
    phase: 'PHASE_02_B02',
    title: 'Locale-scoped reference datasets (A62 /reference/:set) with zero fallback',
    implementationFiles: ['src/api/devSandbox/referenceGeography.ts', 'src/api/endpoints/citizenApi.ts', 'src/design-system/components/AddressSelector.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'PARTIAL',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to live-verified A62 GET /reference/:set (5 public sets 200 OK on candidate v20: project_division, project_district, project_country, payment_channel, payment_method) with zero fallback and explicit loading/empty/unavailable/invalid-saved-value states; production owbd-api returns 404.',
  },

  // Phase 02 B03 (11 Work Packages: P02-C05 .. P02-C15)
  {
    wpId: 'P02-C05',
    phase: 'PHASE_02_B03',
    title: 'Application draft creation, save, cancellation, and optimistic revision locking (A01-A03)',
    implementationFiles: ['src/features/applications/ApplicationWizardPage.tsx', 'src/api/endpoints/citizenApi.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to authoritative A01 POST /cases (UUIDv4 requestKey), A02 PATCH /cases/:applicationId/draft (expectedVersion), and A03 POST /cases/:applicationId/cancel (expectedVersion + requestKey); awaits production owbd-api.',
  },
  {
    wpId: 'P02-C06',
    phase: 'PHASE_02_B03',
    title: 'FM02 personal identity step with searchable nationality Autocomplete and exact age/NID validation',
    implementationFiles: ['src/features/applications/wizard/FM02PersonalStep.tsx', 'src/utilities/validation.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled with live-verified public A62 GET /reference/project_country + A02 PATCH /cases/:applicationId/draft, zero nationality fallback, and exact age/NID validation; awaits production owbd-api.',
  },
  {
    wpId: 'P02-C07',
    phase: 'PHASE_02_B03',
    title: 'FM03 passport step with format, non-future issue date, and 6-month expiry checks',
    implementationFiles: ['src/features/applications/wizard/FM03PassportStep.tsx', 'src/utilities/validation.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled with authoritative A02 PATCH /cases/:applicationId/draft, shared controls, and exact passport format/issue/6-month expiry validation; awaits production owbd-api.',
  },
  {
    wpId: 'P02-C08',
    phase: 'PHASE_02_B03',
    title: 'FM04 contact and cascading Bangladesh Division/District Autocomplete selector',
    implementationFiles: ['src/features/applications/wizard/FM04ContactAddressStep.tsx', 'src/design-system/components/AddressSelector.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled with live-verified public A62 GET /reference/project_division & project_district (8 divisions, 64 districts) + A02 PATCH /cases/:applicationId/draft; awaits production owbd-api.',
  },
  {
    wpId: 'P02-C09',
    phase: 'PHASE_02_B03',
    title: 'FM05 Serbia employment and trade Autocomplete step with numeric bounds',
    implementationFiles: ['src/features/applications/wizard/FM05EmploymentStep.tsx', 'src/utilities/validation.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PARTIAL',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'A02 PATCH draft transport and A62 partial-catalog unavailable UI state reconciled without crashing wizard or fabricating options; trade and Serbia city A62 catalog names remain unpublished (403 on candidate v20) and await backend publication.',
  },
  {
    wpId: 'P02-C10',
    phase: 'PHASE_02_B03',
    title: 'FM06 actual 3-step private binary upload (SHA-256 -> A04 stage -> PUT bytes -> A05 attach -> A06 unlink)',
    implementationFiles: ['src/utilities/crypto.ts', 'src/api/endpoints/citizenApi.ts', 'src/api/devSandbox/sandboxServer.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Real 64-hex SHA-256 and 3-step A04/PUT/A05/A06 contract verified with positive and negative tests; awaits live production owbd-api.',
  },
  {
    wpId: 'P02-C11',
    phase: 'PHASE_02_B03',
    title: 'FM06 actual authorized document preview & download (A50 grant -> A71 binary bytes -> blob: URL + revocation)',
    implementationFiles: ['src/design-system/components/DocumentUploader.tsx', 'src/api/endpoints/citizenApi.ts', 'src/api/contracts/runtimeValidators.ts'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Blob-only rendering, download action, reliable URL.revokeObjectURL cleanup, and logout grant revocation verified locally.',
  },
  {
    wpId: 'P02-C12',
    phase: 'PHASE_02_B03',
    title: 'FM07 full cross-step review, permanent address summary, and final submission (A07/A08)',
    implementationFiles: ['src/features/applications/wizard/FM07ReviewSubmitStep.tsx', 'src/features/applications/ApplicationWizardPage.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to authoritative A07 GET /cases/:applicationId/preview + A08 POST /cases/:applicationId/finalize with expectedVersion and UUIDv4 requestKey; awaits production owbd-api.',
  },
  {
    wpId: 'P02-C13',
    phase: 'PHASE_02_B03',
    title: 'Application tracking detail view, locked snapshot, and lifecycle timeline (A17/A70)',
    implementationFiles: ['src/features/tracking/ApplicationDetailPage.tsx', 'src/design-system/components/LifecycleTimeline.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to authoritative A17 GET /cases/:applicationId, A07 GET /cases/:applicationId/preview, A70 GET /cases/:applicationId/requests, and A50/A71 document preview; awaits production owbd-api.',
  },
  {
    wpId: 'P02-C14',
    phase: 'PHASE_02_B03',
    title: 'Evidence request response (A27/A70) and reopened correction resubmission (A02/A07/A08)',
    implementationFiles: ['src/features/tracking/EvidenceResponsePage.tsx', 'src/features/applications/ApplicationWizardPage.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to authoritative A70 GET /cases/:applicationId/requests, A27 POST /me/requests/:requestId/response (FM08 fields + RequestView validation + A17 readback refresh), A04-A06 replacement uploads, and Citizen A02 (FM02-FM05 only, never FM07) -> A07 -> A08 reopened resubmission preserving correctionNote (never calling Admin-only A56/A57); backend confirmation of governed reopened-case transition on A02/A08 (currently DRAFT-only in recovered spec) awaits production owbd-api.',
  },
  {
    wpId: 'P02-C15',
    phase: 'PHASE_02_B03',
    title: 'Simulated payment checkout/receipt (A09-A14), released verification reports (A80/A50/A71), and notices (A65/A66)',
    implementationFiles: ['src/features/payments/PaymentPage.tsx', 'src/features/reports/ReportsPage.tsx', 'src/features/notifications/NotificationsPage.tsx'],
    sourceImplementation: 'IMPLEMENTED',
    localVerification: 'PASS',
    contractReconciliation: 'PASS',
    hostedAcceptance: 'BLOCKED',
    productionRelease: 'BLOCKED',
    notes: 'Reconciled to authoritative A09 POST /payments/:applicationId/order, A10 POST /orders/:paymentId/simulate, A11 POST /attempts/:attemptId/cancel, A12 GET /orders/:orderId/status, A14 GET /cases/:applicationId/receipt, live A62 payment_channel/payment_method catalogs, A80 GET /cases/:applicationId/released-report -> A50/A71 download, and A65/A66 /me/notices; awaits production owbd-api.',
  },
] as const;

/**
 * Backward-compatible alias preserved for existing consumers.
 */
export const V20_WORK_PACKAGE_MATRIX = CITIZEN_WORK_PACKAGE_MATRIX;

export type CitDefectId =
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

export interface CitDefectRow {
  readonly defectId: CitDefectId;
  readonly title: string;
  readonly linkedWps: readonly string[];
  readonly sourceStatus: MatrixStatus;
  readonly localVerification: MatrixStatus;
  readonly hostedAcceptance: MatrixStatus;
  readonly resolutionSummary: string;
  readonly remainingBlocker: string | null;
}

/**
 * Restored original CIT-D01 .. CIT-D17 defect register (V2.1 Fast-Track Final).
 * Exact original defect meanings preserved; never repurposed for generic deliverables.
 */
export const CIT_D_DEFECT_REGISTER: readonly CitDefectRow[] = [
  {
    defectId: 'CIT-D01',
    title: 'Reproducible dependency installation',
    linkedWps: ['P01-01'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'NOT_APPLICABLE',
    resolutionSummary: 'Pruned 122 extraneous node_modules packages; package.json, package-lock.json, and npm ls verified deterministic with 0 vulnerabilities.',
    remainingBlocker: null,
  },
  {
    defectId: 'CIT-D02',
    title: 'A78 authoritative account authorization',
    linkedWps: ['P01-11'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'A78 projection validator & resolver enforce subject match, role/workspace boundaries, companyId/companyAccess, and distinct PRE_ENROLLMENT vs activated status (never inferring activation from email_confirmed_at).',
    remainingBlocker: 'Production owbd-api returns HTTP 404 NOT_FOUND; live A78 endpoint and active Citizen accounts are not provisioned.',
  },
  {
    defectId: 'CIT-D03',
    title: 'Actual managed session identity',
    linkedWps: ['P01-10'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'Removed all fabricated sb_ session IDs in managedAuthClient.ts; extracts real JWT session_id into managedSessionId (or null when absent) and separates client-local sessionGenerationId.',
    remainingBlocker: 'Live managed Auth verification requires VITE_SUPABASE_ANON_KEY and provisioned Citizen accounts.',
  },
  {
    defectId: 'CIT-D04',
    title: 'Browser session restoration',
    linkedWps: ['P01-12'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'Reconciled to approved simplified memory-only Managed Auth session lifecycle (zero localStorage/sessionStorage token storage, no mandatory cookie BFF, monotonic sessionGeneration, proactive refresh, A78/A85 verification, fail-closed cold reload).',
    remainingBlocker: 'Hosted live session lifecycle verification awaits active managed Auth accounts and deployed production owbd-api.',
  },
  {
    defectId: 'CIT-D05',
    title: 'A18 recovery compatibility',
    linkedWps: ['P01-15'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'Reconciled A18 to POST /account/activation/recover with exact clientRef + requestKey (zero fabricated cooldownSeconds), and A19 to POST /account/activation/claim preserving exact opaque token bytes and validating AccountView (status ACTIVE) with managed session refresh.',
    remainingBlocker: 'Production owbd-api returns HTTP 404 NOT_FOUND and candidate returns 401 UNAUTHENTICATED; live A18/A19 execution requires production backend deployment.',
  },
  {
    defectId: 'CIT-D06',
    title: 'API and Auth origin restrictions',
    linkedWps: ['P01-09'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'env.ts, httpClient.ts, and managedAuthClient.ts reject foreign *.supabase.co project refs, unapproved bearer-token hosts, -candidate/-acceptance paths, embedded credentials, and redirects (redirect: error).',
    remainingBlocker: 'Live production origin probe awaits production owbd-api deployment on kxnwyeqyutuedowmrjll.',
  },
  {
    defectId: 'CIT-D07',
    title: 'Revision and idempotency transport',
    linkedWps: ['P01-09', 'P02-C05'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'httpClient.ts buildWireTransportPayload carries requestKey and expectedVersion in JSON request bodies (and query parameters for DELETE/binary calls) so Supabase Edge Function CORS does not strip concurrency/idempotency metadata; stable UUID requestKeys are persisted across lost-response retries on A02 draft mutations.',
    remainingBlocker: 'Live Edge Function round-trip awaits production owbd-api deployment.',
  },
  {
    defectId: 'CIT-D08',
    title: 'Authoritative API operation paths',
    linkedWps: ['P01-06'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'All 36 operations reconciled honestly: 32 proven standalone authoritativePath entries (including OW13-A04/A05/A06 /company/citizens) + 4 composite/collection contracts reconciled with complete lifecyclePaths (36/36 frontend contracts reconciled).',
    remainingBlocker: 'Production owbd-api deployment on kxnwyeqyutuedowmrjll is required for live authenticated execution.',
  },
  {
    defectId: 'CIT-D09',
    title: 'Reference-data integration',
    linkedWps: ['P02-C04', 'P02-C06', 'P02-C08', 'P02-C09'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'PARTIAL',
    resolutionSummary: 'Reconciled getReferenceDatasets and getReferenceSet to live-verified A62 GET /reference/:set (5 public sets 200 OK on candidate v20: project_division, project_district, project_country, payment_channel, payment_method) with runtime validators and explicit Loading, Empty, Unavailable, and Invalid-saved-value UI states.',
    remainingBlocker: 'Production owbd-api returns 404 NOT_FOUND; trade and Serbia city A62 catalog names remain unpublished (403 on candidate v20).',
  },
  {
    defectId: 'CIT-D10',
    title: 'Actual private file upload',
    linkedWps: ['P02-C10'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'Implemented real 64-hex SHA-256 computation (src/utilities/crypto.ts) and 3-step upload (A04 POST /uploads/stage -> binary PUT /uploads/:stageId/bytes -> A05 POST /uploads/:stageId/attach) with full positive & negative checks.',
    remainingBlocker: 'Live binary upload against private storage awaits production owbd-api deployment.',
  },
  {
    defectId: 'CIT-D11',
    title: 'Actual authorized document preview',
    linkedWps: ['P02-C11'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'Implemented A50 POST /files/:fileId/grant -> A71 GET /files/grants/:grantToken -> Blob -> local blob: URL rendering, authorized download button, URL.revokeObjectURL cleanup, and logout grant revocation.',
    remainingBlocker: 'Live private-bucket grant streaming awaits production owbd-api deployment.',
  },
  {
    defectId: 'CIT-D12',
    title: 'Document contract reconciliation',
    linkedWps: ['P01-06', 'P02-C10', 'P02-C11'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'Reconciled operations.ts, runtimeValidators.ts, sandboxServer.ts, citizenApi.ts, DocumentUploader.tsx, and ReportViewer.tsx around A04/PUT/A05/A06, A80 released reports, and A50/A71 binary contracts.',
    remainingBlocker: 'Live backend verification of A04-A06, A80, and A50/A71 awaits production owbd-api release.',
  },
  {
    defectId: 'CIT-D13',
    title: 'Protected query-key isolation',
    linkedWps: ['P01-05', 'P02-C01', 'P02-C02', 'P02-C03'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'NOT_APPLICABLE',
    resolutionSummary: 'Centralized src/app/configuration/queryKeys.ts scopes 100% of protected TanStack Query keys by actorId, accountType, companyId, and sessionGeneration without storing raw tokens.',
    remainingBlocker: null,
  },
  {
    defectId: 'CIT-D14',
    title: 'Unauthorized reference-data fallback',
    linkedWps: ['P02-C04', 'P02-C06'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'NOT_APPLICABLE',
    resolutionSummary: 'Deleted FALLBACK_NATIONALITIES in FM02PersonalStep.tsx, changed createEmptyApplicationForm().fm02.fm02_nationality to empty string, and prevented silent BD substitution.',
    remainingBlocker: null,
  },
  {
    defectId: 'CIT-D15',
    title: 'Reusable MUI form controls',
    linkedWps: ['P01-04', 'P02-C03', 'P02-C06', 'P02-C08', 'P02-C09'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'NOT_APPLICABLE',
    resolutionSummary: 'Added official MUI CitizenAutocompleteField to FormControls.tsx and adopted it for Nationality, Bangladesh Divisions/Districts, Trades, Serbia Employer Cities, and Company Roster.',
    remainingBlocker: null,
  },
  {
    defectId: 'CIT-D16',
    title: 'Hosted lifecycle acceptance runner',
    linkedWps: ['P01-20'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'BLOCKED',
    resolutionSummary: 'Upgraded scripts/verify-release-gate.ts with executable runHostedLifecycleAcceptance covering API availability, Individual/Company Auth + A78, refresh, restoration, file-grant revocation, and post-logout token rejection.',
    remainingBlocker: 'Production owbd-api returns HTTP 404 and live Citizen test credentials / anon key are not provisioned in this workspace.',
  },
  {
    defectId: 'CIT-D17',
    title: 'Acceptance-matrix accuracy',
    linkedWps: ['P01-20'],
    sourceStatus: 'IMPLEMENTED',
    localVerification: 'PASS',
    hostedAcceptance: 'NOT_APPLICABLE',
    resolutionSummary: 'Restored original CIT-D01..CIT-D17 defect meanings, aligned 35 work packages to P01-01..20 / P02-C01..15, and separated source, local, contract, hosted, and release statuses without rubber-stamping.',
    remainingBlocker: null,
  },
] as const;

/**
 * Backward-compatible alias preserved for existing imports.
 */
export const CIT_D_DELIVERABLE_MATRIX = CIT_D_DEFECT_REGISTER;

export type VisualUiId =
  | 'UI-01'
  | 'UI-02'
  | 'UI-03'
  | 'UI-04'
  | 'UI-05'
  | 'UI-06'
  | 'UI-07'
  | 'UI-08'
  | 'UI-09'
  | 'UI-10'
  | 'UI-11'
  | 'UI-12'
  | 'UI-13'
  | 'UI-14'
  | 'UI-15'
  | 'UI-16'
  | 'UI-17';

export type FigmaComparisonState = 'PASS' | 'PARTIAL' | 'UNAVAILABLE_NO_EXPORTED_FRAMES';
export type VisualCheckState = 'PASS' | 'PARTIAL' | 'BLOCKED' | 'NOT_APPLICABLE';

export interface V22VisualAcceptanceRow {
  readonly uiId: VisualUiId;
  readonly deliverable: string;
  readonly implementationFiles: readonly string[];
  readonly implementationStatus: 'IMPLEMENTED';
  readonly renderedBrowserVerification: 'PASS' | 'PARTIAL';
  readonly figmaExportComparison: FigmaComparisonState;
  readonly responsiveVerification: VisualCheckState;
  readonly localizationVerification: VisualCheckState;
  readonly regressionVerification: VisualCheckState;
  readonly visualAcceptance: 'PASS' | 'PARTIAL';
  readonly notes: string;
}

export const V22_VISUAL_ACCEPTANCE_MATRIX: readonly V22VisualAcceptanceRow[] = [
  {
    uiId: 'UI-01',
    deliverable: 'Central design tokens and MUI theme',
    implementationFiles: ['src/design-system/tokens/tokens.ts', 'src/design-system/theme/theme.ts'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Approved #0D3F77/#092D56/#E7EEF6/#F5F7FA/#FFFFFF/#DCE2E9 palette, Poppins/Noto fonts, 4px spacing, 16px body1, >=14px supporting text, >=44px touch targets, and 48-56px inputs enforced centrally.',
  },
  {
    uiId: 'UI-02',
    deliverable: 'Public header and navigation',
    implementationFiles: ['src/app/layouts/PublicLayout.tsx', 'src/design-system/components/LanguageSelector.tsx'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Institutional dark-blue utility bar, sticky main header, >=44px link/button hit targets, responsive mobile drawer with language switcher, and unified institutional multi-column footer.',
  },
  {
    uiId: 'UI-03',
    deliverable: 'Figma-inspired homepage',
    implementationFiles: ['src/features/public/PublicHomePage.tsx'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Full-page public homepage verified at desktop and mobile: rounded soft-blue hero container, 48-50px desktop / 30px mobile hero heading, corridor photography, and integrated trust strip.',
  },
  {
    uiId: 'UI-04',
    deliverable: 'Public process and information sections',
    implementationFiles: ['src/features/public/PublicHomePage.tsx', 'src/features/wellbeing/WellbeingPage.tsx'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Connected 4-stage One World.BD process cards, Individual vs Company pathway cards, BD-Serbia coordination panel, and Wellbeing MUI Accordion FAQ.',
  },
  {
    uiId: 'UI-05',
    deliverable: 'Application layout and vertical stepper',
    implementationFiles: [
      'src/features/applications/ApplicationWizardPage.tsx',
      'src/design-system/components/WizardStepRail.tsx',
      'src/app/layouts/PortalLayout.tsx',
    ],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Collapsed permanent global sidebar on desktop wizard routes so 264px WizardStepRail stands alone (1-click drawer stays accessible), tightened compact mobile header, and consolidated single Save Draft button in footer.',
  },
  {
    uiId: 'UI-06',
    deliverable: 'All six wizard stages',
    implementationFiles: [
      'src/features/applications/wizard/FM02PersonalStep.tsx',
      'src/features/applications/wizard/FM03PassportStep.tsx',
      'src/features/applications/wizard/FM04ContactAddressStep.tsx',
      'src/features/applications/wizard/FM05EmploymentStep.tsx',
      'src/design-system/components/AddressSelector.tsx',
      'src/features/applications/wizard/FM07ReviewSubmitStep.tsx',
    ],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'All 6 stages (FM02-FM07) verified live in headless Chromium with preserved field IDs, conditional rules, cascading addresses, private document upload/preview, declarations, and validation states.',
  },
  {
    uiId: 'UI-07',
    deliverable: 'Authentication screens',
    implementationFiles: [
      'src/design-system/components/AuthLayoutFrame.tsx',
      'src/features/authentication/LoginPage.tsx',
      'src/features/authentication/RegisterPage.tsx',
      'src/features/authentication/RecoveryPage.tsx',
      'src/features/authentication/ActivateClaimPage.tsx',
    ],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Unified institutional AuthLayoutFrame across login, registration/OTP, recovery, and claim activation while preserving dev-sandbox isolation.',
  },
  {
    uiId: 'UI-08',
    deliverable: 'Individual dashboard',
    implementationFiles: ['src/features/individual/IndividualDashboardPage.tsx', 'src/app/layouts/PortalLayout.tsx'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Responsive portal sidebar (>=14px labels, >=46px targets), KPI metric cards, SectionHeader table grouping, and mobile card wrapping.',
  },
  {
    uiId: 'UI-09',
    deliverable: 'Company dashboard and roster',
    implementationFiles: ['src/features/company/CompanyDashboardPage.tsx', 'src/features/company/CompanyRosterPage.tsx'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Company metrics, wrapping mobile roster cards, and equal-width 2-column desktop roster dialog form verified live.',
  },
  {
    uiId: 'UI-10',
    deliverable: 'Application list and details',
    implementationFiles: ['src/features/applications/ApplicationsListPage.tsx', 'src/features/tracking/ApplicationDetailPage.tsx', 'src/features/tracking/EvidenceResponsePage.tsx'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: '16px snapshot detail values, clean wrapping mobile cards, lifecycle timeline, and evidence upload workflow verified live.',
  },
  {
    uiId: 'UI-11',
    deliverable: 'Payment, reports and notifications',
    implementationFiles: [
      'src/features/payments/PaymentPage.tsx',
      'src/design-system/components/PaymentReceiptComponents.tsx',
      'src/features/reports/ReportsPage.tsx',
      'src/design-system/components/ReportViewer.tsx',
      'src/features/notifications/NotificationsPage.tsx',
      'src/features/profile/ProfilePage.tsx',
    ],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Wrapping payment/receipt metadata, readable findings table, notification card polish (all/unread/empty states), and 2-column ProfilePage settings verified live.',
  },
  {
    uiId: 'UI-12',
    deliverable: 'Shared inputs and buttons',
    implementationFiles: ['src/design-system/components/FormControls.tsx', 'src/design-system/components/StatusChip.tsx'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Standardized MUI FormControls with 48-56px single-line inputs, >=44px button/touch targets, >=14px StatusChip text, and zero raw TextField in features.',
  },
  {
    uiId: 'UI-13',
    deliverable: 'Tables, filters and pagination',
    implementationFiles: ['src/design-system/components/DataTable.tsx'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: '14px table headers, 16px body rows, zero vertical borders, readable toolbar filters, and responsive mobile card rendering verified.',
  },
  {
    uiId: 'UI-14',
    deliverable: 'Dialogs and document uploader',
    implementationFiles: ['src/design-system/components/ConfirmDialog.tsx', 'src/design-system/components/DocumentUploader.tsx'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: 'Full-width stacked mobile dialog actions, unified upload slot cards with >=44px buttons, real file upload, and authorized blob preview modal verified.',
  },
  {
    uiId: 'UI-15',
    deliverable: 'Three-language verification',
    implementationFiles: ['src/localization/en.ts', 'src/localization/bn.ts', 'src/localization/sr.ts'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: '100% EN/BN/SR dictionary key parity and rendered browser verification across English, বাংলা, and Српски with zero untranslated UI keys.',
  },
  {
    uiId: 'UI-16',
    deliverable: 'Mobile and desktop verification',
    implementationFiles: ['src/design-system/theme/theme.ts'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PASS',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PASS',
    notes: '0px horizontal overflow verified in headless Chromium at exact matching viewport/capture dimensions across 320, 360, 390, 768, 1024, 1280, 1440, and 1920px.',
  },
  {
    uiId: 'UI-17',
    deliverable: 'Figma comparison and regression',
    implementationFiles: ['src/tests/v22VisualAcceptance.test.ts', 'src/api/contracts/acceptanceMatrix.ts'],
    implementationStatus: 'IMPLEMENTED',
    renderedBrowserVerification: 'PARTIAL',
    figmaExportComparison: 'UNAVAILABLE_NO_EXPORTED_FRAMES',
    responsiveVerification: 'PASS',
    localizationVerification: 'PASS',
    regressionVerification: 'PASS',
    visualAcceptance: 'PARTIAL',
    notes: 'Automated visual/theme regression suite, multi-viewport DOM checks, and full-page visual inspection pass; literal pixel comparison against Figma frames 67:142 / 2002:669 / 0:1 remains UNAVAILABLE_NO_EXPORTED_FRAMES without exported PNGs/Figma auth in workspace.',
  },
] as const;

