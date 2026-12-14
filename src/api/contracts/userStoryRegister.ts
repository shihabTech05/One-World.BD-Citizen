import type { CitizenOperationKey } from './operations';
import { CITIZEN_API_OPERATIONS } from './operations';
import type { CitDefectId, VisualUiId } from './acceptanceMatrix';
export {
  ADMIN_REPO_SOURCE_REF,
  PROVISIONAL_CITIZEN_GATEWAY_ALIASES,
  SHARED_MASTER_OPERATIONS_LEDGER,
  SHARED_MASTER_TRACEABILITY_SUMMARY,
  WORKSPACE_FT_FIELD_UNIVERSE,
  getStoryMasterTraceability,
  type MasterLedgerEntryKind,
  type MasterOperationClassification,
  type ProvisionalCitizenGatewayAlias,
  type SharedMasterOperationRecord,
  type StoryMasterTraceabilityView,
  type WorkspaceFormFieldTrace,
} from './sharedMasterTraceability';

export const CANONICAL_USER_STORY_IDS = [
  'US-PUB-01',
  'US-PUB-02',
  'US-PUB-03',
  'US-PUB-04',
  'US-IND-01',
  'US-IND-02',
  'US-IND-03',
  'US-IND-04',
  'US-IND-05',
  'US-IND-06',
  'US-IND-07',
  'US-IND-08',
  'US-IND-09',
  'US-COMP-01',
  'US-COMP-02',
  'US-COMP-03',
  'US-CA-01',
  'US-SA-01',
  'US-SHR-01',
  'US-SHR-02',
  'US-SEC-01',
  'US-SEC-02',
] as const;

export type CanonicalUserStoryId = (typeof CANONICAL_USER_STORY_IDS)[number];

export type CanonicalUserStoryRole =
  | 'PUBLIC_VISITOR'
  | 'INDIVIDUAL_CITIZEN'
  | 'COMPANY_REPRESENTATIVE'
  | 'COMPANY_ASSISTED_APPLICANT'
  | 'STAFF_ASSISTED_APPLICANT'
  | 'SHARED_CITIZEN_ADMIN'
  | 'SYSTEM_SECURITY';

export type StoryMaturityStage =
  | 'SOURCE_IMPLEMENTED'
  | 'LOCAL_VERIFIED'
  | 'CONTRACT_RECONCILED'
  | 'HOSTED_VERIFIED'
  | 'PRODUCTION_VERIFIED'
  | 'OUTSTANDING';

export interface StoryExecutionStatuses {
  readonly sourceImplemented: boolean;
  readonly localVerified: boolean;
  readonly contractReconciled: boolean | 'PARTIAL' | 'NOT_APPLICABLE';
  readonly hostedVerified: boolean | 'PARTIAL' | 'BLOCKED';
  readonly productionVerified: boolean | 'BLOCKED';
  readonly currentStage: StoryMaturityStage;
  readonly outstandingBlockers: readonly string[];
}

export interface CanonicalUserStory {
  // 1. Identity & Module
  readonly storyId: CanonicalUserStoryId;
  readonly module: string;
  // 2-5. Role, Canonical Statement, Objective & Business Value
  readonly actor: CanonicalUserStoryRole;
  readonly objectiveTitle: string;
  readonly userStoryStatement: `As ${'a' | 'an'} ${string}, I want ${string}, so that ${string}`;
  readonly businessValue: string;
  // 6-9. Preconditions, Flows, Business Rules
  readonly preconditions: readonly string[];
  readonly mainFlow: readonly string[];
  readonly alternateAndErrorFlows: readonly string[];
  readonly businessAndValidationRules: readonly string[];
  // 10-12. Security, UI States, Recovery/Retry
  readonly permissionAndIsolationBoundaries: readonly string[];
  readonly uiStatesAndLocalization: readonly string[];
  readonly cancellationRecoveryAndRetry: readonly string[];
  // 13-17. Acceptance Criteria & Complete Traceability
  readonly acceptanceCriteria: readonly string[];
  readonly originalRequirementIds: readonly string[];
  readonly uiRoutesAndComponents: readonly string[];
  readonly apiDependencies: readonly CitizenOperationKey[];
  readonly sqlAndStorageDependencies: readonly string[];
  // 18-20. Independent Verification & Production Statuses
  readonly localImplementationEvidence: string;
  readonly hostedAcceptanceEvidence: string;
  readonly productionVerificationStatus: StoryExecutionStatuses;
}

export interface ExternalUnrecoveredSourceRef {
  readonly refId: string;
  readonly category: 'BACKEND_CONTRACT' | 'SQL_MIGRATION' | 'E2E_SCENARIO' | 'FIGMA_DESIGN' | 'MASTER_LEDGER';
  readonly claimedScopeInBrief: string;
  readonly workspacePresenceStatus: 'NOT_PRESENT_IN_WORKSPACE_EXTERNAL_ONLY' | 'REMOTE_403_OR_404_BLOCKED';
  readonly verifiedWorkaroundOrBoundary: string;
}

/**
 * Explicit non-fabricated record of referenced master artifacts that live outside this Citizen frontend workspace
 * (per FINAL V1.3 R3 / V4.9 mandate: never invent missing endpoints, schemas, catalogs, or ledger docs).
 */
export const UNRECOVERED_EXTERNAL_SOURCE_REFS: readonly ExternalUnrecoveredSourceRef[] = [
  {
    refId: 'EXT-SHARED-94-OPS',
    category: 'BACKEND_CONTRACT',
    claimedScopeInBrief: '94 shared backend operations across Admin + Citizen platforms (A01..A86 + OW13)',
    workspacePresenceStatus: 'NOT_PRESENT_IN_WORKSPACE_EXTERNAL_ONLY',
    verifiedWorkaroundOrBoundary:
      'All 94/94 shared backend operations are accounted for in SHARED_MASTER_OPERATIONS_LEDGER: 85 recovered authoritative backend operations (84 in A01..A86 + OW13-A10 from shihabTech05/One-World.BD-Admin@df0e421d: 12 Citizen-only, 25 shared Citizen+Admin, 43 RETAINED_SHARED_MASTER_ADMIN_ONLY, 5 INTERNAL_WORKER_EXCLUDED) plus 9 explicit unrecovered backend-only gaps (A49, A72, OW13-A01..OW13-A07; external definitions live in missing shared/operation-register.json / integration/company-operation-contracts.json). All 36 Citizen-consumer keys in src/api/contracts/operations.ts map cleanly into those operations, with 2 provisional/unpublished OW13 Citizen gateway aliases (OW13-CIT-ROSTER-LIST -> OW13-A05/OW13-A06, OW13-CIT-ROSTER-ADD -> OW13-A04) separated into PROVISIONAL_CITIZEN_GATEWAY_ALIASES.',
  },
  {
    refId: 'EXT-SQL-103-MIGRATIONS',
    category: 'SQL_MIGRATION',
    claimedScopeInBrief: 'Supabase project kxnwyeqyutuedowmrjll with 103 installed SQL migrations & 398 fields',
    workspacePresenceStatus: 'NOT_PRESENT_IN_WORKSPACE_EXTERNAL_ONLY',
    verifiedWorkaroundOrBoundary:
      'SQL migration scripts and database schema dumps are absent from both Citizen and Admin workspaces (and CI forbids *.sql in dist/public). SQL & RLS verification on live owbd-api awaits production backend deployment and schema handoff.',
  },
  {
    refId: 'EXT-E2E-49-SCENARIOS',
    category: 'E2E_SCENARIO',
    claimedScopeInBrief: '24 E2E acceptance journeys + 25 company workflow scenarios (`OW13-T01..25` / `E2E01..24`)',
    workspacePresenceStatus: 'NOT_PRESENT_IN_WORKSPACE_EXTERNAL_ONLY',
    verifiedWorkaroundOrBoundary:
      'All applicable Citizen Individual, Company, Company-Assisted, Staff-Assisted Claim, Shared Sync, and Security stories are mapped into this deduplicated 22-story register (`CANONICAL_USER_STORY_IDS`) and exercised per story in v48UserStoryAcceptance.test.ts and v49StoryAcceptance.test.ts; external scenario IDs live in missing `evidence/rev30-master-acceptance-register.json` and Admin-only portal flows stay out of Citizen scope.',
  },
  {
    refId: 'EXT-FIGMA-UI17',
    category: 'FIGMA_DESIGN',
    claimedScopeInBrief: 'Figma file sNueuwbNonuRf4oIxyASpz frames 67:142, 2002:669, 0:1 pixel comparison (UI-17)',
    workspacePresenceStatus: 'REMOTE_403_OR_404_BLOCKED',
    verifiedWorkaroundOrBoundary:
      'Figma REST API returns HTTP 403 and no PNG frame exports or FIGMA_TOKEN exist locally. Rendered DOM, responsive 320-1920px, and EN/BN/SR checks pass; UI-17 remains honest PARTIAL (UNAVAILABLE_NO_EXPORTED_FRAMES).',
  },
  {
    refId: 'EXT-REV35-MASTER-LEDGER',
    category: 'MASTER_LEDGER',
    claimedScopeInBrief: '`One_World_BD_R3_Rev30_recovered.bundle`, `evidence/rev30-master-acceptance-register.json` (`147 FT + 251 GT + 86 OT + 24 E2E + 25 OW13 = 533 definitions`), and Rev35+ master ledger',
    workspacePresenceStatus: 'NOT_PRESENT_IN_WORKSPACE_EXTERNAL_ONLY',
    verifiedWorkaroundOrBoundary:
      'Verified absent across Citizen and Admin workspaces; all workspace Citizen specifications (C01..C17, CIT-01..06, P01-01..20, P02-C01..15, UI-01..17, CIT-D01..17, 36 API consumer ops, 12 forms / 94 workspace FT field keys, 94/94 shared master ops = 85 recovered authoritative + 9 explicit unrecovered A49/A72/OW13-A01..A07 gaps, and 2 separated provisional OW13 Citizen gateway aliases) are 100% traced without invented external IDs.',
  },
] as const;

export const CANONICAL_CITIZEN_USER_STORIES: readonly CanonicalUserStory[] = [
  // =========================================================================
  // ROLE 1: PUBLIC VISITOR & INFRASTRUCTURE FOUNDATION
  // =========================================================================
  {
    storyId: 'US-PUB-01',
    module: 'C01 / C17 (Public Discovery & Wellbeing)',
    actor: 'PUBLIC_VISITOR',
    objectiveTitle: 'Browse verified Bangladesh-to-Serbia corridor guidance and trilingual public portal',
    userStoryStatement:
      'As a Public Visitor, I want to read official One World.BD corridor guidance, wellbeing articles, and fee disclosures in English, বাংলা, or Српски, so that I understand the lawful verification workflow before registering.',
    businessValue: 'Establishes transparent pre-departure guidance and drives lawful Citizen/Company onboarding.',
    preconditions: ['Public HTTPS visitor reaches /, /wellbeing, or /guidance without signing in.'],
    mainFlow: [
      'Visitor opens /, /wellbeing, or /guidance.',
      'Frontend requests A61 GET /help?locale=EN|BN (or EN with approved fallback notice when UI language is SR).',
      'Page renders corridor hero, 4-stage workflow overview, Individual vs Company pathways, and Wellbeing Accordion FAQ.',
    ],
    alternateAndErrorFlows: [
      'When UI locale is SR, frontend safely queries locale=EN and renders approved English-source fallback banner instead of triggering backend 422 VALIDATION_FAILED.',
      'When backend returns error or unavailable state, FeedbackStates displays translated error without crashing page.',
    ],
    businessAndValidationRules: [
      'Never display hardcoded mock claims promising visa/work-permit guarantees.',
      'All public navigation/touch targets >=44px and zero horizontal overflow from 320px to 1920px.',
      '100% EN/BN/SR dictionary key parity enforced across PublicLayout and headers.',
    ],
    permissionAndIsolationBoundaries: [
      'Authorized accounts: PUBLIC, INDIVIDUAL, COMPANY.',
      'No bearer token or protected citizen case data is requested or exposed on public routes.',
    ],
    uiStatesAndLocalization: [
      'Loading skeleton, empty article fallback, translated API error banner, and EN/BN/SR instant language switch via LanguageSelector.',
    ],
    cancellationRecoveryAndRetry: [
      'AbortSignal cancels stale locale requests on rapid language toggles; Retry action re-invokes OW_CIT_PUBLIC_001.',
    ],
    acceptanceCriteria: [
      'Public pages render 0 console/page errors across desktop, tablet, and mobile viewports.',
      'EN/BN/SR selector updates UI copy cleanly with zero raw untranslated keys or backend 422 calls.',
    ],
    originalRequirementIds: [
      'C01',
      'C17',
      'CIT-01',
      'CIT-02',
      'P01-02',
      'P01-03',
      'P01-17',
      'UI-01',
      'UI-02',
      'UI-03',
      'UI-04',
      'UI-12',
      'UI-15',
      'UI-16',
    ],
    uiRoutesAndComponents: [
      '/ , /wellbeing , /guidance',
      'PublicHomePage.tsx, WellbeingPage.tsx, PublicLayout.tsx, LanguageSelector.tsx, tokens.ts, theme.ts, BrandIdentity.tsx',
    ],
    apiDependencies: ['PUBLIC_GET_WELLBEING_CONTENT'],
    sqlAndStorageDependencies: [
      'Public published help/wellbeing CMS table on Supabase owbd-api (external SQL migrations not in workspace)',
    ],
    localImplementationEvidence: 'PublicHomePage.tsx, WellbeingPage.tsx, v22VisualAcceptance.test.ts, v46 Playwright desktop/tablet/mobile PASS.',
    hostedAcceptanceEvidence: 'Live probe PASS on owbd-api-acceptance v3 & candidate v20 GET /help?locale=EN|BN (200 OK); SR->EN fallback verified; production owbd-api returns 404.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'PARTIAL',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api returns HTTP 404', 'Backend SR locale support for /help?locale=SR (currently 422)'],
    },
  },
  {
    storyId: 'US-PUB-02',
    module: 'C02 / B01 (Managed Auth Registration & Verification)',
    actor: 'PUBLIC_VISITOR',
    objectiveTitle: 'Register an Individual or Company Citizen account and verify contact OTP',
    userStoryStatement:
      'As a Public Visitor, I want to register an Individual or Company account and complete email/OTP contact verification, so that my account is activated for portal sign-in.',
    businessValue: 'Enforces verified identity onboarding before accepting immigration document submissions.',
    preconditions: ['Visitor navigates to /auth/register; account type is explicitly chosen (INDIVIDUAL or COMPANY).'],
    mainFlow: [
      'Visitor completes FM01-AUTH registration fields (account type, EN/BN names, email, phone, password).',
      'Client executes OW_CIT_AUTH_002 POST /auth/v1/signup with idempotency key.',
      'User submits 6-digit OTP via OW_CIT_AUTH_003 POST /auth/v1/verify (or resends via OW_CIT_AUTH_008 POST /auth/v1/resend).',
      'On verified activation and A78/A85 confirmation, session routes to /portal/individual or /portal/company.',
    ],
    alternateAndErrorFlows: [
      'Duplicate email rejects with translated conflict/validation error.',
      'Invalid OTP fails cleanly with validation message; cooldown blocks rapid resend spam.',
      'Sign-in prior to verification returns CONTACT_VERIFICATION_REQUIRED (403) without bypassing gate.',
    ],
    businessAndValidationRules: [
      'Never infer Citizen activation solely from email_confirmed_at when A78 reports PRE_ENROLLMENT or PENDING_ACTIVATION.',
      'Passwords require minimum security length; raw server error strings never leak to UI.',
    ],
    permissionAndIsolationBoundaries: [
      'Registration endpoint restricted to PUBLIC; COMPANY accounts require backend-issued companyId on A78.',
    ],
    uiStatesAndLocalization: [
      'Disabled submit during pending request, inline field validation errors, OTP step panel, and EN/BN/SR translated notices.',
    ],
    cancellationRecoveryAndRetry: [
      'Resend OTP trigger with server cooldown countdown; registration preserves form inputs on transient failure.',
    ],
    acceptanceCriteria: [
      'New Individual registration + wrong OTP rejection + valid OTP activation verified E2E.',
      'Pre-activation login blocked until contact verification completes.',
    ],
    originalRequirementIds: ['C02', 'CIT-03', 'CIT-05', 'P01-10', 'P01-11', 'UI-07', 'CIT-D02', 'CIT-D03'],
    uiRoutesAndComponents: ['/auth/register', 'RegisterPage.tsx, AuthLayoutFrame.tsx, FormControls.tsx, FeedbackStates.tsx'],
    apiDependencies: ['AUTH_REGISTER', 'AUTH_VERIFY_CONTACT', 'AUTH_RESEND_VERIFICATION'],
    sqlAndStorageDependencies: ['Supabase Managed Auth /auth/v1/* + Citizen A78 account projection tables on kxnwyeqyutuedowmrjll'],
    localImplementationEvidence: 'RegisterPage.tsx, managedAuthClient.ts, v46 Batch G & v15 auth tests PASS.',
    hostedAcceptanceEvidence: 'Supabase /auth/v1/* gateway active; 0 provisioned Citizen test accounts & no VITE_SUPABASE_ANON_KEY handed off.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Missing VITE_SUPABASE_ANON_KEY', 'Production owbd-api A78/A85 returns 404', '0 live test Citizen Auth accounts'],
    },
  },
  {
    storyId: 'US-PUB-03',
    module: 'C02 / B01 (Anti-Enumeration Recovery & Password Reset)',
    actor: 'PUBLIC_VISITOR',
    objectiveTitle: 'Recover account password safely without account enumeration or token replay',
    userStoryStatement:
      'As a Public Visitor, I want to request and confirm password recovery using a non-enumerating recovery flow, so that I can regain portal access without leaking account existence.',
    businessValue: 'Protects Citizen credentials against timing/response enumeration and replay attacks.',
    preconditions: ['Visitor opens /auth/recovery.'],
    mainFlow: [
      'Visitor submits identifier/email to OW_CIT_AUTH_004 POST /auth/v1/recover.',
      'System returns generic non-enumerating acceptance response regardless of whether account exists.',
      'Visitor submits recovery token + new password to OW_CIT_AUTH_007 POST /auth/v1/verify (+ /auth/v1/user + A77 revoke grants + global logout).',
      'User signs in immediately using updated credentials.',
    ],
    alternateAndErrorFlows: [
      'Expired or previously consumed recovery token is rejected with RECOVERY_INVALID_OR_EXPIRED.',
      'Old password fails authentication after recovery confirmation completes.',
    ],
    businessAndValidationRules: [
      'Recovery tokens are single-use; confirmRecovery must reject replay.',
      'Prior active sessions and file grants are invalidated on password recovery confirmation.',
    ],
    permissionAndIsolationBoundaries: [
      'PUBLIC access to initiate recovery; cannot read or mutate target profile until token verification succeeds.',
    ],
    uiStatesAndLocalization: [
      'Generic confirmation banner even for unknown emails, loading state, replay error state in EN/BN/SR.',
    ],
    cancellationRecoveryAndRetry: [
      'Expired challenge directs user to request a fresh recovery link after cooldown.',
    ],
    acceptanceCriteria: [
      'Unknown vs known email yields uniform anti-enumeration acceptance UX.',
      'Recovery token replay fails closed; new password succeeds and old password rejects.',
    ],
    originalRequirementIds: ['C02', 'CIT-05', 'P01-14', 'UI-07'],
    uiRoutesAndComponents: ['/auth/recovery', 'RecoveryPage.tsx, AuthLayoutFrame.tsx'],
    apiDependencies: ['AUTH_REQUEST_RECOVERY', 'AUTH_CONFIRM_RECOVERY', 'AUTH_LOGIN'],
    sqlAndStorageDependencies: ['Supabase Auth /auth/v1/recover + /auth/v1/verify + A77 session grant revocation store'],
    localImplementationEvidence: 'RecoveryPage.tsx, sandboxServer.ts requestRecovery/confirmRecovery, authAndConfig.test.ts PASS.',
    hostedAcceptanceEvidence: 'Blocked by missing live Supabase publishable anon key & live Citizen test accounts.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Requires live Supabase Auth delivery & VITE_SUPABASE_ANON_KEY', 'Production owbd-api A77 revocation returns 404'],
    },
  },
  {
    storyId: 'US-PUB-04',
    module: 'C02 / C11 (Managed Sign-In, A78 Scope & Memory-Only Session Lifecycle)',
    actor: 'INDIVIDUAL_CITIZEN',
    objectiveTitle: 'Sign in with A78 role/workspace verification, memory-only session refresh, and global revocation',
    userStoryStatement:
      'As an Individual Citizen, I want to sign in through Supabase Managed Auth with authoritative A78 access checks and automatic global logout across tabs, so that my private immigration session never persists raw tokens on disk.',
    businessValue: 'Eliminates localStorage token theft risk while guaranteeing cross-tab logout and role isolation.',
    preconditions: ['Activated Citizen account on /auth/login.'],
    mainFlow: [
      'User enters identifier/email and password and invokes OW_CIT_AUTH_001 POST /auth/v1/token?grant_type=password.',
      'Adapter extracts real JWT session_id/sub (zero fabricated sb_ IDs), calls A78 /session/access and A85 /me/preferences.',
      'Session stored strictly in memory with monotonic sessionGenerationId; pre-expiry refresh calls OW_CIT_AUTH_009.',
      'On explicit Sign Out, OW_CIT_AUTH_006 revokes file grants via A77 and calls /auth/v1/logout?scope=global + BroadcastChannel SIGNED_OUT.',
    ],
    alternateAndErrorFlows: [
      'Refresh/session restore on cold reload without BFF cookie fails closed to /auth/login cleanly.',
      'BD/RS Staff roles or PRE_ENROLLMENT accounts attempting Citizen portal login are blocked fail-closed.',
    ],
    businessAndValidationRules: [
      'Zero localStorage/sessionStorage auth token persistence in production.',
      'Never default missing app_metadata.account_type to INDIVIDUAL; reject unverified claims fail-closed.',
      'Every protected query key includes actorId, accountType, companyId, and sessionGeneration.',
      'Company representatives whose A78 companyAccess record is REVOKED, SUSPENDED, or INACTIVE are rejected fail-closed (enforcing downstream OW13-A10 membership revocation).',
    ],
    permissionAndIsolationBoundaries: [
      'Strict x-owbd-context header matching verified INDIVIDUAL or COMPANY accountContext; blocks BD/RS staff workspaces and revoked company memberships.',
    ],
    uiStatesAndLocalization: [
      'Password visibility toggle, loading spinner, session expired/revoked modal/banner in EN/BN/SR.',
    ],
    cancellationRecoveryAndRetry: [
      'Expired or revoked session clears memory/React Query caches and preserves intended destination URL for safe re-login.',
    ],
    acceptanceCriteria: [
      'Logged-out or revoked bearer token is rejected across all protected operations.',
      'JWT without companyId or with REVOKED/SUSPENDED companyAccess cannot enter COMPANY routes; JWT with staff role is blocked.',
    ],
    originalRequirementIds: ['C02', 'CIT-03', 'CIT-04', 'P01-05', 'P01-10', 'P01-11', 'P01-12', 'P01-13', 'P01-16', 'UI-07', 'CIT-D02', 'CIT-D03', 'CIT-D04', 'CIT-D13'],
    uiRoutesAndComponents: ['/auth/login', 'LoginPage.tsx, AuthProvider.tsx, sessionRules.ts, queryKeys.ts, managedAuthClient.ts'],
    apiDependencies: ['AUTH_LOGIN', 'AUTH_GET_SESSION', 'AUTH_REFRESH_SESSION', 'AUTH_LOGOUT'],
    sqlAndStorageDependencies: ['Memory-only session state + BroadcastChannel; Supabase Auth + A78/A77/A85 Edge projections'],
    localImplementationEvidence: 'managedAuthClient.ts, AuthProvider.tsx, b01RequestIsolation.test.ts, v44/v46 auth & revocation tests PASS.',
    hostedAcceptanceEvidence: 'Blocked pending live provisioned Individual/Company accounts & production owbd-api A78/A77.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api A78/A77/A85 returns 404', '0 live test accounts / missing VITE_SUPABASE_ANON_KEY'],
    },
  },

  // =========================================================================
  // ROLE 2: INDIVIDUAL CITIZEN
  // =========================================================================
  {
    storyId: 'US-IND-01',
    module: 'C03 / C05 (Individual Dashboard & Application Queue)',
    actor: 'INDIVIDUAL_CITIZEN',
    objectiveTitle: 'View accurate cursor-paginated Individual KPIs, action alerts, and applications queue',
    userStoryStatement:
      'As an Individual Citizen, I want to view my full application queue, status chips, and accurate KPI totals on my dashboard, so that I immediately spot drafts, pending payments, evidence requests, and released reports.',
    businessValue: 'Prevents missed deadlines on BD/Serbia Office requests and gives one-click resume actions.',
    preconditions: ['Authenticated INDIVIDUAL account on /portal/individual or /portal/applications.'],
    mainFlow: [
      'Portal queries OW_CIT_DASH_001 and OW_CIT_APP_001 exhaustively across cursor pages of GET /cases.',
      'Validator checks item count, cursor cycles, and page integrity before computing KPIs.',
      'Dashboard renders MetricCards, action alerts, DataTable (desktop) / wrapped cards (mobile), and filter/search controls.',
    ],
    alternateAndErrorFlows: [
      'Repeated nextCursor cycle or empty page with nextCursor throws UNEXPECTED_RESPONSE fail-closed.',
      'Zero applications renders EmptyState with New Application CTA.',
    ],
    businessAndValidationRules: [
      'Dashboard KPI counts must aggregate ALL cursor pages rather than page 1 alone.',
      'Individual actor only sees INDIVIDUAL applications belonging to their ownerUserId.',
    ],
    permissionAndIsolationBoundaries: [
      'Protected queries scoped by INDIVIDUAL actorId + sessionGeneration; navigating to /portal/company is blocked.',
    ],
    uiStatesAndLocalization: [
      'Loading skeletons, EmptyState, Retry error panel, filter pills/selects, mobile DataTable cards in EN/BN/SR.',
    ],
    cancellationRecoveryAndRetry: [
      'React Query AbortSignal cancels in-flight pagination on unmount or account switch.',
    ],
    acceptanceCriteria: [
      'Multi-page GET /cases cursor aggregation yields exact full-dataset KPI counts.',
      'Cursor cycle detection aborts and surfaces translated error without hanging.',
    ],
    originalRequirementIds: ['C03', 'C05', 'CIT-01', 'CIT-02', 'P02-C01', 'UI-08', 'UI-10', 'UI-13'],
    uiRoutesAndComponents: [
      '/portal/individual , /portal/applications',
      'IndividualDashboardPage.tsx, ApplicationsListPage.tsx, PortalLayout.tsx, DataTable.tsx, StatusChip.tsx',
    ],
    apiDependencies: ['DASHBOARD_GET_SUMMARY', 'APP_LIST'],
    sqlAndStorageDependencies: ['Citizen cases table/projection filtered by owner_user_id and INDIVIDUAL context on Supabase'],
    localImplementationEvidence: 'v45 Batch C multi-page cursor pagination + cycle test & v46 Playwright dashboard tests PASS.',
    hostedAcceptanceEvidence: 'Candidate GET /cases enforces 401 UNAUTHENTICATED; production owbd-api returns 404.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api GET /cases returns HTTP 404', 'Requires active INDIVIDUAL test account'],
    },
  },
  {
    storyId: 'US-IND-02',
    module: 'C06 / C08 (Draft Create, Auto/Manual Save, Revision Concurrency & Cancel)',
    actor: 'INDIVIDUAL_CITIZEN',
    objectiveTitle: 'Create, save, resume, and cancel an application draft with optimistic revision locking',
    userStoryStatement:
      'As an Individual Citizen, I want to create an intake draft, save progress across wizard stages with revision protection, and cancel an unwanted draft, so that I never lose or overwrite valid application data.',
    businessValue: 'Eliminates lost applicant progress while preventing stale-tab overwrite corruption.',
    preconditions: ['Authenticated INDIVIDUAL account opens /portal/applications/new or /portal/applications/:applicationId/edit.'],
    mainFlow: [
      'Wizard calls OW_CIT_APP_003 (A01 POST /cases with UUIDv4 requestKey) to allocate draft and initial revision.',
      'Saving a step invokes OW_CIT_APP_004 (A02 PATCH /cases/:applicationId/draft with expectedVersion in wire payload).',
      'Submitting an identical idempotency key returns the original created/cancelled resource safely.',
      'Cancelling a draft invokes OW_CIT_APP_005 (A03 POST /cases/:applicationId/cancel with expectedVersion & requestKey).',
    ],
    alternateAndErrorFlows: [
      'Submitting saveDraft or cancelDraft with an outdated revision throws CONFLICT_REVISION (409).',
      'Attempting to edit or cancel a locked/submitted application rejects with STATE_TRANSITION_DENIED.',
    ],
    businessAndValidationRules: [
      'requestKey must be valid UUIDv4 when calling remote endpoints.',
      'Wire transport embeds requestKey and expectedVersion in body/query so Edge Function CORS never strips them.',
    ],
    permissionAndIsolationBoundaries: [
      'Only application owner (matching ownerUserId) can read/save/cancel draft; cross-account requests return 403 FORBIDDEN.',
    ],
    uiStatesAndLocalization: [
      'Single consolidated Save Draft button in wizard footer, revision conflict warning with reload action, EN/BN/SR copy.',
    ],
    cancellationRecoveryAndRetry: [
      'Cancel confirmation via ConfirmDialog; idempotency ledger makes network retries safe against duplicate draft creation.',
    ],
    acceptanceCriteria: [
      'Create -> Save (rev+1) -> Stale Save (409 CONFLICT_REVISION) -> Cancel (CANCELLED) verified.',
      'Locked submitted application rejects edit/cancel mutations.',
    ],
    originalRequirementIds: ['C06', 'C08', 'CIT-02', 'P01-09', 'P02-C05', 'UI-05', 'UI-14', 'CIT-D07'],
    uiRoutesAndComponents: [
      '/portal/applications/new , /portal/applications/:applicationId/edit',
      'ApplicationWizardPage.tsx, WizardStepRail.tsx, ConfirmDialog.tsx, httpClient.ts',
    ],
    apiDependencies: ['APP_CREATE_DRAFT', 'APP_SAVE_DRAFT', 'APP_CANCEL_DRAFT'],
    sqlAndStorageDependencies: ['cases table optimistic revision version check & idempotency ledger on Supabase'],
    localImplementationEvidence: 'v44 Case Lifecycle contract tests + v46 Batch G Draft/Stale/Cancel E2E PASS.',
    hostedAcceptanceEvidence: 'A01/A02/A03 gated behind 401 on candidate v20; production owbd-api returns 404.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api returns HTTP 404 for A01/A02/A03'],
    },
  },
  {
    storyId: 'US-IND-03',
    module: 'C06 / C08 (FM02–FM05 Structured Identity, Passport, Address & Employment Steps)',
    actor: 'INDIVIDUAL_CITIZEN',
    objectiveTitle: 'Complete FM02–FM05 fields using live A62 reference datasets and zero unauthorized fallbacks',
    userStoryStatement:
      'As an Individual Citizen, I want searchable Nationality, Division/District, Trade, and Serbia Employer selectors backed by authoritative reference datasets and strict date/NID/passport rules, so that my submission meets corridor compliance.',
    businessValue: 'Prevents invalid geographic/trade codes and paper rejection at BD and Serbia intake offices.',
    preconditions: ['Active editable draft or reopened-for-correction application in ApplicationWizardPage.'],
    mainFlow: [
      'Wizard fetches A62 GET /reference/:set (project_country, project_division, project_district, trade, serbia city) via OW_CIT_REF_001.',
      'Applicant completes FM02 (personal + age >=18 + 10/13/17-digit NID), FM03 (passport format + non-future issue + >=6mo validity), FM04 (cascading BD Division->District->Upazila + same-as-present sync), and FM05 (trade + Serbia salary/experience bounds).',
      'Each stage validates locally via utilities/validation.ts and saves via A02 PATCH draft.',
    ],
    alternateAndErrorFlows: [
      'If A62 trade or Serbia city catalog returns 403/UNAVAILABLE, UI displays explicit unavailable/retry notice without fabricating fallback options.',
      'Underage DOB (<18), expired/short-validity (<6 months) passport, or invalid BD NID fails inline validation cleanly.',
    ],
    businessAndValidationRules: [
      'Never default nationality to a hardcoded fallback list (CIT-D14).',
      'Preserve exact fm02_*, fm03_*, fm04_*, fm05_* payload keys across client, validators, and A02 PATCH.',
    ],
    permissionAndIsolationBoundaries: [
      'Reference catalog reads are public/authenticated safe; draft writes enforce owner isolation.',
    ],
    uiStatesAndLocalization: [
      'Searchable CitizenAutocompleteField loading, empty, unavailable, and invalid-saved-value states in EN/BN/SR.',
    ],
    cancellationRecoveryAndRetry: [
      'Selecting same_as_present copies present address cleanly; catalog query retry recovers transient network drops.',
    ],
    acceptanceCriteria: [
      '8 divisions & 64 districts cascade properly with invalid-saved-value detection.',
      'Unavailable trade/Serbia city A62 catalogs keep wizard usable without silently substituting fake codes.',
    ],
    originalRequirementIds: ['C06', 'C08', 'P01-04', 'P02-C04', 'P02-C06', 'P02-C07', 'P02-C08', 'P02-C09', 'UI-06', 'UI-12', 'CIT-D09', 'CIT-D14', 'CIT-D15'],
    uiRoutesAndComponents: [
      '/portal/applications/:applicationId/edit',
      'FM02PersonalStep.tsx, FM03PassportStep.tsx, FM04ContactAddressStep.tsx, FM05EmploymentStep.tsx, AddressSelector.tsx, FormControls.tsx, validation.ts',
    ],
    apiDependencies: ['REF_GET_DATASETS', 'APP_SAVE_DRAFT'],
    sqlAndStorageDependencies: ['A62 reference catalogs (project_division, project_district, project_country live; trade & serbia city catalogs pending backend release)'],
    localImplementationEvidence: 'applicationRules.test.ts, validation.test.ts, v45 live A62 catalog composition PASS.',
    hostedAcceptanceEvidence: '5/7 A62 catalogs 200 OK on candidate v20; trade & Serbia city catalog names return 403/unpublished; prod owbd-api 404.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: 'PARTIAL',
      hostedVerified: 'PARTIAL',
      productionVerified: 'BLOCKED',
      currentStage: 'OUTSTANDING',
      outstandingBlockers: [
        'Production owbd-api returns 404',
        'A62 Trade and Serbia City catalog names remain unpublished by backend (P02-C09 PARTIAL)',
      ],
    },
  },
  {
    storyId: 'US-IND-04',
    module: 'C07 (Document SHA-256 3-Step Upload, Unlink & Scoped Blob Preview)',
    actor: 'INDIVIDUAL_CITIZEN',
    objectiveTitle: 'Upload private documents with SHA-256 verification and view/download via short-lived A50/A71 grants',
    userStoryStatement:
      'As an Individual Citizen, I want to upload passport, NID, photo, job offer, and police clearance files using cryptographic SHA-256 staging and preview/download them through authorized temporary grants, so that sensitive identity binaries stay private.',
    businessValue: 'Prevents unauthenticated bucket leakage and guarantees binary integrity during transfer.',
    preconditions: ['Editable application draft or OPEN evidence-requested application; valid MIME & size within slot limit.'],
    mainFlow: [
      'Client computes 64-hex SHA-256 digest of file bytes (src/utilities/crypto.ts).',
      'OW_CIT_DOC_001 runs 3-step pipeline: A04 POST /uploads/stage -> binary PUT /uploads/:stageId/bytes -> A05 POST /uploads/:stageId/attach.',
      'To preview/download, OW_CIT_DOC_003 runs A50 POST /files/:fileId/grant -> A71 GET /files/grants/:grantToken -> local blob: URL.',
      'Replacing/removing an unsubmitted slot invokes OW_CIT_DOC_002 (A06 DELETE /uploads/:documentId).',
    ],
    alternateAndErrorFlows: [
      'SHA-256 hash mismatch, unsupported MIME, oversized file, expired stageId, or unapproved storage origin fails closed.',
      'Expired or revoked A50 grant token rejects A71 binary fetch.',
      'URL.revokeObjectURL cleans up object URLs on modal close; A77 revokes grants on logout.',
    ],
    businessAndValidationRules: [
      '5 mandatory document slots required before finalize: DOC_PASSPORT_BIO, DOC_NID, DOC_PHOTO, DOC_JOB_OFFER, DOC_POLICE_CLEARANCE.',
      'Never render remote public storage URLs directly without A50/A71 grant resolution.',
      'Retention & referenced document protection: once an application is submitted/locked or past DRAFT, A06 unlink/delete is denied (409 STATE_TRANSITION_DENIED); document updates require EVIDENCE_REQUESTED replacement flow (A04->PUT->A05).',
    ],
    permissionAndIsolationBoundaries: [
      'Grant issuance and binary download reject non-owner Individual or unassociated Company tokens with 403 FORBIDDEN.',
    ],
    uiStatesAndLocalization: [
      'Slot card status chip (MISSING/UPLOADED/VERIFIED/REJECTED), binary preview modal, download button, remove dialog in EN/BN/SR.',
    ],
    cancellationRecoveryAndRetry: [
      'Failed upload or lost attach response retains slot retryability without incrementing stale document version; A04/A05 idempotency key prevents duplicate attachment.',
    ],
    acceptanceCriteria: [
      'Real 64-hex SHA-256 digest computed and verified across stage -> bytes -> attach.',
      'Cross-user grant/download rejected; expired/revoked grant rejected; blob: URL cleanup confirmed.',
      'A06 unlink fails closed (409 STATE_TRANSITION_DENIED) on submitted/locked cases preserving referenced evidence integrity.',
    ],
    originalRequirementIds: ['C07', 'P02-C10', 'P02-C11', 'UI-14', 'CIT-D10', 'CIT-D11', 'CIT-D12'],
    uiRoutesAndComponents: [
      '/portal/applications/:applicationId/edit , /portal/applications/:applicationId',
      'DocumentUploader.tsx, DocumentPreviewDialog, crypto.ts, citizenApi.ts',
    ],
    apiDependencies: ['DOC_UPLOAD', 'DOC_REMOVE', 'DOC_GET_AUTHORIZED_PREVIEW'],
    sqlAndStorageDependencies: ['Private object storage bucket + staged uploads, document attachments, and file_grants tables on Supabase'],
    localImplementationEvidence: 'v15/v16/v44/v46 3-step upload, SHA-256 integrity, grant expiry, locked-doc protection & revocation tests PASS.',
    hostedAcceptanceEvidence: 'Blocked pending production owbd-api private storage routes (A04-A06, A50/A71 return 404 on prod).',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api A04-A06 & A50/A71 returns 404'],
    },
  },
  {
    storyId: 'US-IND-05',
    module: 'C08 / C09 (FM07 Final Review, Declarations & Intake Submission)',
    actor: 'INDIVIDUAL_CITIZEN',
    objectiveTitle: 'Preview complete FM02–FM07 summary, confirm declarations, and submit locked application',
    userStoryStatement:
      'As an Individual Citizen, I want to review all normalized intake sections including permanent address and documents before signing declarations and submitting, so that my case enters official payment & review locked against accidental edits.',
    businessValue: 'Guarantees legal attestation and immutable snapshot integrity upon submission.',
    preconditions: ['All FM02–FM05 sections valid and 5 mandatory FM06 documents uploaded.'],
    mainFlow: [
      'Wizard loads authoritative A07 GET /cases/:applicationId/preview snapshot in FM07.',
      'Applicant checks accuracy, terms, and privacy declarations (fm07_accuracy_confirmed, fm07_terms_accepted, fm07_privacy_acknowledged).',
      'Submit executes OW_CIT_APP_006 (A08 POST /cases/:applicationId/finalize) with expectedVersion and UUIDv4 requestKey.',
      'Application locks (isLocked: true), transitions to SUBMITTED_PENDING_PAYMENT, and routes to payment checkout.',
    ],
    alternateAndErrorFlows: [
      'Missing mandatory document, unchecked declaration, or incomplete permanent address blocks finalize with translated field errors.',
      'Stale revision triggers 409 CONFLICT_REVISION.',
    ],
    businessAndValidationRules: [
      'Post-submission wizard edits are denied while status is locked unless formally REOPENED_FOR_CORRECTION.',
    ],
    permissionAndIsolationBoundaries: [
      'Only authorized owner/sponsoring company can preview or finalize draft.',
    ],
    uiStatesAndLocalization: [
      'Full structured review cards (including permanent address when different/same as present), Submit ConfirmDialog, EN/BN/SR copy.',
    ],
    cancellationRecoveryAndRetry: [
      'Idempotent finalize requestKey protects against double-click or retry submission.',
    ],
    acceptanceCriteria: [
      'FM07 renders complete cross-step & permanent address summary and enforces all 3 declarations.',
      'Finalize transitions status to SUBMITTED_PENDING_PAYMENT and sets isLocked=true.',
    ],
    originalRequirementIds: ['C08', 'C09', 'P02-C12', 'UI-06', 'UI-14'],
    uiRoutesAndComponents: ['/portal/applications/:applicationId/edit', 'FM07ReviewSubmitStep.tsx, ApplicationWizardPage.tsx'],
    apiDependencies: ['APP_SUBMIT'],
    sqlAndStorageDependencies: ['cases finalize transition + immutable submission snapshot + audit event in Supabase'],
    localImplementationEvidence: 'FM07ReviewSubmitStep.tsx, v44 A07/A08 contract test, v46 Batch G submission E2E PASS.',
    hostedAcceptanceEvidence: 'Blocked pending production owbd-api A07/A08 routes (404).',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api A07/A08 returns HTTP 404'],
    },
  },
  {
    storyId: 'US-IND-06',
    module: 'C10 (Simulated Payment Checkout, Failure Retry, Cancellation & Receipt)',
    actor: 'INDIVIDUAL_CITIZEN',
    objectiveTitle: 'Complete simulated BDT 1,100 checkout with failure/cancel recovery and official receipt',
    userStoryStatement:
      'As an Individual Citizen, I want to create a payment order for BDT 1,000 service fee + BDT 100 synthetic tax, retry if a simulated payment fails or cancels, and view my paid receipt, so that my case advances to intake processing without duplicate charges.',
    businessValue: 'Validates payment fee math, idempotency, and receipt auditability before live gateway cutover.',
    preconditions: ['Application in SUBMITTED_PENDING_PAYMENT or FAILED/CANCELLED retryable payment state.'],
    mainFlow: [
      'PaymentPage loads A62 payment_channel & payment_method catalogs via OW_CIT_REF_001.',
      'Applicant initiates order via OW_CIT_PAY_001 (A09 POST /payments/:applicationId/order) displaying BDT 1,000 + BDT 100 = BDT 1,100.',
      'Applicant executes simulation via OW_CIT_PAY_002 (A10 POST /orders/:paymentId/simulate) and polls status (A12 GET /orders/:orderId/status).',
      'On SUCCEED, application advances to PAID_PENDING_ACTIVATION / BD_OFFICE_INTAKE and OW_CIT_PAY_003 (A14 GET /cases/:applicationId/receipt) shows receipt.',
    ],
    alternateAndErrorFlows: [
      'Simulated FAIL sets paymentStatus=FAILED and allows new order retry; simulated/user CANCEL uses A11 POST /attempts/:attemptId/cancel.',
      'Creating another payment order after PAID is rejected with DUPLICATE_PAYMENT (409).',
    ],
    businessAndValidationRules: [
      'Total fee must strictly equal BDT 1,000 base + BDT 100 synthetic tax = BDT 1,100.',
      'Idempotency requestKey prevents double-settlement on network retry.',
    ],
    permissionAndIsolationBoundaries: [
      'Requires CITIZEN_PORTAL_ACCESS & SIMULATE_PAYMENT; non-owner accounts receive 403 FORBIDDEN.',
    ],
    uiStatesAndLocalization: [
      'Breakdown summary card, A62 channel/method selectors, Fail/Retry feedback state, ReceiptViewer with print/summary in EN/BN/SR.',
    ],
    cancellationRecoveryAndRetry: [
      'Explicit Cancel Attempt (A11) and Retry Payment action create clean recovery path after FAIL/CANCELLED.',
    ],
    acceptanceCriteria: [
      'Create Order (BDT 1,100) -> Simulate FAIL -> Retry Order -> Simulate SUCCEED -> Block Duplicate Order -> Fetch Receipt verified.',
    ],
    originalRequirementIds: ['C10', 'P02-C15', 'UI-11'],
    uiRoutesAndComponents: ['/portal/applications/:applicationId/payment', 'PaymentPage.tsx, PaymentReceiptComponents.tsx'],
    apiDependencies: ['REF_GET_DATASETS', 'PAY_CREATE_ORDER', 'PAY_EXECUTE_SIMULATED', 'PAY_GET_RECEIPT'],
    sqlAndStorageDependencies: ['payment_orders, payment_attempts, and receipts tables on Supabase + A62 payment catalogs'],
    localImplementationEvidence: 'v44 A09-A14 contract tests + v46 Batch G payment fail/retry/succeed/duplicate/receipt E2E PASS.',
    hostedAcceptanceEvidence: 'A62 payment_channel/payment_method 200 OK on candidate v20; prod owbd-api A09-A14 returns 404.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api A09-A14 payment endpoints return 404'],
    },
  },
  {
    storyId: 'US-IND-07',
    module: 'C12 (Application Detail, Locked Snapshot, Timeline & A80 Report Status)',
    actor: 'INDIVIDUAL_CITIZEN',
    objectiveTitle: 'Track case status timeline, A70 office requests, and authoritative A80 released report availability',
    userStoryStatement:
      'As an Individual Citizen, I want to inspect my submitted application snapshot, chronological office timeline, active requests, and authoritative report status, so that I always know which office holds my case and what action is required.',
    businessValue: 'Eliminates opaque status ambiguity across Citizen, BD Office, and Serbia Office stages.',
    preconditions: ['Authenticated user owns application or company sponsorship.'],
    mainFlow: [
      'ApplicationDetailPage queries OW_CIT_APP_002 (A17 GET /cases/:applicationId), A07 preview, A70 GET /cases/:applicationId/requests, and A80 GET /cases/:applicationId/released-report.',
      'Renders locked applicant snapshot, LifecycleTimeline, uploaded documents with authorized A50/A71 preview, and action CTAs.',
      'View Verification Report button unlocks only when A80 returns a non-withdrawn RELEASED projection.',
    ],
    alternateAndErrorFlows: [
      'When A80 returns null or withdrawn=true, detail page blocks View Verification Report even if stale embedded reports exist.',
      'Foreign applicationId returns 403 FORBIDDEN / NOT_FOUND gracefully.',
    ],
    businessAndValidationRules: [
      'A80 released-report projection overrides stale embedded app.reports.',
      'A70 case requests validator rejects parent applicationId mismatch.',
    ],
    permissionAndIsolationBoundaries: [
      'Ownership verified server-side & client-side; cross-tenant access blocked.',
    ],
    uiStatesAndLocalization: [
      '16px readable snapshot grid, status badges, evidence/correction alert banner, EN/BN/SR timeline labels.',
    ],
    cancellationRecoveryAndRetry: [
      'Query retry and direct deep-links to Payment, Evidence, Edit Correction, or Report view.',
    ],
    acceptanceCriteria: [
      'app-ind-2026-001 resolves active RELEASED v2 report via A80 while ignoring SUPERSEDED v1.',
      'Withdrawn A80 report hides View Verification Report action on detail page.',
    ],
    originalRequirementIds: ['C12', 'CIT-02', 'P02-C13', 'UI-10'],
    uiRoutesAndComponents: [
      '/portal/applications/:applicationId',
      'ApplicationDetailPage.tsx, LifecycleTimeline.tsx, DocumentUploader.tsx',
    ],
    apiDependencies: ['APP_GET_DETAIL', 'REPORT_GET_AUTHORIZED_VIEW', 'DOC_GET_AUTHORIZED_PREVIEW'],
    sqlAndStorageDependencies: ['cases, case_timeline_events, case_requests (A70), and released_reports (A80) projections on Supabase'],
    localImplementationEvidence: 'v44 A17/A70/A80 validators + v46 Batch F/G detail & released-report checks PASS.',
    hostedAcceptanceEvidence: 'Blocked pending production owbd-api A17/A70/A80 endpoints (404).',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api A17/A70/A80 returns 404'],
    },
  },
  {
    storyId: 'US-IND-08',
    module: 'C13 (Evidence Request Response & Reopened Correction Resubmission)',
    actor: 'INDIVIDUAL_CITIZEN',
    objectiveTitle: 'Respond to OPEN evidence requests or correct and resubmit reopened applications',
    userStoryStatement:
      'As an Individual Citizen, I want to view office instructions on OPEN evidence or correction requests, upload replacement files, and submit my response or corrected wizard fields, so that verification resumes promptly.',
    businessValue: 'Enables compliant round-trip remediation without creating duplicate applications.',
    preconditions: ['Application in EVIDENCE_REQUESTED (A26-A28/A70) or REOPENED_FOR_CORRECTION with matching OPEN request.'],
    mainFlow: [
      'EvidenceResponsePage / ApplicationWizardPage loads live A70 GET /cases/:applicationId/requests.',
      'For EVIDENCE_REQUESTED: applicant uploads replacement slot file via A04->PUT->A05, enters note >=3 chars, and invokes OW_CIT_EVD_001 (A27 POST /me/requests/:requestId/response).',
      'For REOPENED_FOR_CORRECTION: applicant updates reopened FM02–FM07 fields in wizard and invokes OW_CIT_EVD_002 (sequential A02 PATCH /cases/:applicationId/draft -> A07 GET /cases/:applicationId/preview -> A08 POST /cases/:applicationId/finalize).',
      'Application transitions back to BD_OFFICE_INTAKE, re-locks, invalidates case/requests/reports caches, and emits notification.',
    ],
    alternateAndErrorFlows: [
      'Short response note (<3 chars), stale expectedRevision (409), or submitting evidence response when status is not EVIDENCE_REQUESTED rejects cleanly.',
      'Admin-only A56/A57 locked-record routes remain excluded from Citizen execution (Citizen reopened flow stays on A02 -> A07 -> A08).',
    ],
    businessAndValidationRules: [
      'Only requests belonging to the target applicationId are accepted by validateCaseRequestsList.',
      'Requires RESPOND_EVIDENCE permission and valid idempotencyKey.',
    ],
    permissionAndIsolationBoundaries: [
      'Owner or sponsoring company only; cross-account response fails with 403 FORBIDDEN.',
    ],
    uiStatesAndLocalization: [
      'Open request cards (office, due date, EN/BN/SR reason), replacement slot uploaders, correction banner in wizard.',
    ],
    cancellationRecoveryAndRetry: [
      'Idempotency key prevents duplicate submission; conflict error prompts fresh revision reload.',
    ],
    acceptanceCriteria: [
      'Full sandbox evidence replacement upload + response note transitions app-ind-2026-002 back to BD_OFFICE_INTAKE.',
      'Full sandbox reopened correction resubmit transitions app-ind-2026-003 back to BD_OFFICE_INTAKE and locks form.',
      'Remote A27 POST /me/requests/:requestId/response and sequential A02 -> A07 -> A08 reopened resubmission issue exact reconciled HTTP requests (0 A56/A57 calls).',
    ],
    originalRequirementIds: ['C13', 'CIT-01', 'P02-C14', 'UI-10'],
    uiRoutesAndComponents: [
      '/portal/applications/:applicationId/evidence , /portal/applications/:applicationId/edit',
      'EvidenceResponsePage.tsx, ApplicationWizardPage.tsx, citizenApi.ts',
    ],
    apiDependencies: ['APP_GET_DETAIL', 'DOC_UPLOAD', 'EVIDENCE_SUBMIT_RESPONSE', 'CORRECTION_SUBMIT_REOPENED'],
    sqlAndStorageDependencies: [
      'A70 GET /cases/:id/requests + A04/A05 storage + A27 POST /me/requests/:requestId/response + A02/A07/A08 reopened resubmission on Supabase',
    ],
    localImplementationEvidence: 'v44/v46/V5.2 tests + story acceptance tests for evidence (A27) and sequential A02->A07->A08 correction lifecycle PASS.',
    hostedAcceptanceEvidence: 'Candidate enforces 401 auth gate on A27/A02/A07/A08; production owbd-api returns HTTP 404 (P02-C14 contract PASS).',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api returns HTTP 404 NOT_FOUND'],
    },
  },
  {
    storyId: 'US-IND-09',
    module: 'C14 / C15 / C16 (Released Reports, Notifications & Profile Preferences)',
    actor: 'INDIVIDUAL_CITIZEN',
    objectiveTitle: 'View released verification reports, manage notifications, and update bilingual/Serbian profile preferences',
    userStoryStatement:
      'As an Individual Citizen, I want to inspect/download RELEASED verification reports (with clear withdrawn/superseded handling), read and mark notifications read, and synchronize my profile preferences via A85/A20, so that I stay informed and keep my preferences current.',
    businessValue: 'Closes the verification loop cleanly with tamper-evident report access and preference persistence.',
    preconditions: ['Authenticated INDIVIDUAL account on /portal/reports, /portal/notifications, or /portal/profile.'],
    mainFlow: [
      'ReportsPage composes OW_CIT_RPT_001 and OW_CIT_RPT_002 (A80 released-report -> A50 grant -> A71 authorized binary download).',
      'NotificationsPage lists A65 GET /me/notices (OW_CIT_NTF_001) and marks single/all read via A66 POST /me/notices/:id/read (OW_CIT_NTF_002/003).',
      'ProfilePage reads A85 GET /me/preferences, updates via A20 PATCH /me/preferences (OW_CIT_PRF_001), and confirms write against A85 readback.',
    ],
    alternateAndErrorFlows: [
      'WITHDRAWN, REVOKED, or SUPERSEDED reports cannot be downloaded as active RELEASED artifacts and display clear status badges/notices.',
      'Preference readback confirming mismatch or wrong revision rejects safely.',
    ],
    businessAndValidationRules: [
      'Never synthesize reportId as applicationId or fake SR translations for backend notices (set englishFallback: true cleanly).',
      'A20 preference updates require UUIDv4 requestKey and expectedVersion; identity/verified contact fields remain immutable on A20.',
      'Lost-response recovery: ProfilePage retains pendingIntent (requestKey + before revision + language) across failed responses so retry is idempotent and clears strictly on success or 409 CONFLICT_REVISION.',
      'Historical report versions (SUPERSEDED v1) remain visibly auditable alongside active RELEASED v2 while blocking active download.',
    ],
    permissionAndIsolationBoundaries: [
      'Individual and Company actors only see reports, notices, and preferences owned by their verified account context.',
    ],
    uiStatesAndLocalization: [
      'Filterable reports/findings table, notification all/unread/empty filters, 2-column profile form with SuccessState toast and read-only identity/Company Scope cards.',
    ],
    cancellationRecoveryAndRetry: [
      'Authorized report grant re-acquires cleanly on retry if an ephemeral grant expires; ProfilePage pendingIntent preserves idempotency across lost responses.',
    ],
    acceptanceCriteria: [
      'RELEASED v2 report downloads authorized text/binary; historical SUPERSEDED v1 & WITHDRAWN blocked from active download.',
      'Notice mark-read & mark-all-read persist; A85+A20 preference update + readback confirmation + lost-response pendingIntent key reuse passes.',
    ],
    originalRequirementIds: ['C14', 'C15', 'C16', 'P01-18', 'P02-C15', 'UI-11'],
    uiRoutesAndComponents: [
      '/portal/reports , /portal/notifications , /portal/profile',
      'ReportsPage.tsx, ReportViewer.tsx, NotificationsPage.tsx, ProfilePage.tsx',
    ],
    apiDependencies: [
      'REPORT_LIST',
      'REPORT_GET_AUTHORIZED_VIEW',
      'NOTIF_LIST',
      'NOTIF_MARK_READ',
      'NOTIF_MARK_ALL_READ',
      'PROFILE_UPDATE',
    ],
    sqlAndStorageDependencies: ['A80 released_reports, A50/A71 file_grants, A65/A66 notices, and A85/A20 account_preferences on Supabase'],
    localImplementationEvidence: 'v44 A20/A85/A65/A66/A80 validators + v46 Batch G report/notice checks + V4.8 story tests PASS.',
    hostedAcceptanceEvidence: 'Blocked pending production owbd-api (404).',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api returns 404 for A80, A65/A66, and A85/A20'],
    },
  },

  // =========================================================================
  // ROLE 3: COMPANY REPRESENTATIVE
  // =========================================================================
  {
    storyId: 'US-COMP-01',
    module: 'C04 (Company Dashboard & Strict Isolation Notice)',
    actor: 'COMPANY_REPRESENTATIVE',
    objectiveTitle: 'Monitor sponsored worker cases, claim statuses, and roster metrics with honest unavailability handling',
    userStoryStatement:
      'As a Company Representative, I want a dedicated Company workspace showing sponsored cases and claim transfer metrics without fabricated numbers when roster endpoints are offline, so that I manage bulk worker verification accurately.',
    businessValue: 'Gives employer/agency representatives operational visibility while preserving data honesty and isolation.',
    preconditions: ['Authenticated COMPANY account holding valid JWT app_metadata.company_id and A78 COMPANY scope.'],
    mainFlow: [
      'CompanyDashboardPage loads COMPANY-scoped GET /cases via OW_CIT_APP_001 and OW_CIT_DASH_001.',
      'Displays strict Company isolation notice, KPI cards (rendering em-dash "—" rather than fabricated 0 if roster totals unavailable), and sponsored case queue.',
    ],
    alternateAndErrorFlows: [
      'INDIVIDUAL token accessing /portal/company is blocked by route guard and x-owbd-context mismatch.',
      'Unauthenticated/missing companyId JWT rejects at A78 resolution before dashboard renders.',
    ],
    businessAndValidationRules: [
      'COMPANY summary never substitutes undefined roster metrics with 0.',
      'Only cases matching submittedByCompanyId are accessible; immutable company identity snapshot (`companyName`, `companyRegNumber`, `submittedByCompanyId`) stays preserved per case and read-only on ProfilePage Company Scope.',
      'Representative membership recovery/revocation (OW13-A10) is governed in SUPER_ADMIN (`RETAINED_SHARED_MASTER_ADMIN_ONLY`); Citizen client reflects revocation fail-closed via A78 companyAccess.',
    ],
    permissionAndIsolationBoundaries: [
      'Strict COMPANY context (`x-owbd-context: COMPANY`); requires active companyAccess and MANAGE_COMPANY_ROSTER / SUBMIT_ROSTER_APPLICATIONS.',
    ],
    uiStatesAndLocalization: [
      'Isolation notice banner, KPI cards with em-dash fallback, read-only Company Scope profile card, mobile case cards in EN/BN/SR.',
    ],
    cancellationRecoveryAndRetry: [
      'Actor/companyId-scoped React Query keys purge automatically on logout or account switch.',
    ],
    acceptanceCriteria: [
      'Dashboard never renders `?? 0` for unavailable roster counts.',
      'Individual account cannot load Company dashboard or Company applications; ProfilePage preserves read-only companyName/companyRegNumber.',
    ],
    originalRequirementIds: ['C04', 'CIT-03', 'P01-16', 'P02-C02', 'UI-09'],
    uiRoutesAndComponents: ['/portal/company , /portal/profile', 'CompanyDashboardPage.tsx, ProfilePage.tsx, AppRouter.tsx, PortalLayout.tsx'],
    apiDependencies: ['DASHBOARD_GET_SUMMARY', 'APP_LIST', 'PROFILE_UPDATE'],
    sqlAndStorageDependencies: ['COMPANY-scoped cases, company_access, and A85/A20 preference projections on Supabase'],
    localImplementationEvidence: 'v45 Batch D em-dash check + v46 Batch H isolation + V4.9 immutable company scope checks PASS.',
    hostedAcceptanceEvidence: 'Blocked pending production owbd-api & provisioned COMPANY test account.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api returns 404', 'No live COMPANY test account credentials'],
    },
  },
  {
    storyId: 'US-COMP-02',
    module: 'C04 (Company Citizen Roster CRUD, Authority Confirmation, Identity Masking & Claim Code Issuance)',
    actor: 'COMPANY_REPRESENTATIVE',
    objectiveTitle: 'Add, search, inspect, and manage roster workers with authority confirmation, masked identity display, and claim code generation',
    userStoryStatement:
      'As a Company Representative, I want to add workers to our company roster with explicit authority confirmation, view security-masked identity numbers and linked cases, search/filter by claim status, and issue unique CLM-* activation codes, so that workers can be prepared for sponsored intake and eventual self-claim.',
    businessValue: 'Eliminates duplicate worker profiles across agencies, enforces written representation authority, protects remote citizen PII via masking, and enables controlled citizen claim handoff.',
    preconditions: ['Authenticated COMPANY representative on /portal/company/roster.'],
    mainFlow: [
      'Page lists roster via OW13-A05 GET /company/citizens (OW_CIT_COMP_001) and inspects detail + linked cases via OW13-A06 GET /company/citizens/:citizenId.',
      'Representative opens Add Citizen dialog using shared FormControls, confirms written authority against the live published authorityNoticeVersion from GET /help, and submits OW13-A04 POST /company/citizens (OW_CIT_COMP_002) with If-Match revision.',
      'System validates fields, rejects duplicate passport/NID conflicts (409), caches returned DRAFT case and transfers FM02–FM05 draft fields via A02 PATCH, displays masked passport (`passportMasked || passportNumber`) in desktop and mobile views, and invalidates applications + roster caches.',
    ],
    alternateAndErrorFlows: [
      'Duplicate passport or NID throws 409 CONFLICT.',
      'Editing a CLAIMED worker profile or accessing roster as INDIVIDUAL fails with 403/409.',
      'Remote generic roster profile PATCH remains intentionally fail-closed (503 UNAVAILABLE) because backend policy authorizes add, list, and detail views only.',
    ],
    businessAndValidationRules: [
      'Unique passport and NID uniqueness enforced per roster onboarding.',
      'Desktop table and mobile roster card render `{row.passportMasked || row.passportNumber || \'—\'}` without undefined artifacts and protect remote PII.',
      'Authority notice version is sourced dynamically from live GET /help rather than hardcoded.',
      'Referenced roster entries retain activeApplicationCount telemetry and cannot be silently wiped on Citizen portal (no unapproved roster-delete mutation exists in Citizen contract).',
    ],
    permissionAndIsolationBoundaries: [
      'Restricted strictly to COMPANY accounts with MANAGE_COMPANY_ROSTER permission.',
    ],
    uiStatesAndLocalization: [
      'Equal-width 2-column desktop dialog, mobile full-width action buttons, empty linked-cases caption + cursor reset, and EN/BN/SR parity.',
    ],
    cancellationRecoveryAndRetry: [
      'Dialog Cancel resets draft state without mutating roster; UUIDv4 idempotency key ensures retry safety; remote edit policy banner guides user cleanly.',
    ],
    acceptanceCriteria: [
      'OW13-A04 POST /company/citizens sends exact { authorityConfirmed: true, authorityNoticeVersion } body with If-Match header and chains A02 PATCH draft transfer.',
      'OW13-A05 list and OW13-A06 detail+cases render masked identity fields cleanly on desktop and mobile; remote PATCH fails closed with 503 UNAVAILABLE.',
    ],
    originalRequirementIds: ['C04', 'CIT-01', 'P01-04', 'P02-C03', 'UI-09', 'UI-12', 'UI-13', 'UI-15', 'CIT-D15'],
    uiRoutesAndComponents: ['/portal/company/roster', 'CompanyRosterPage.tsx, FormControls.tsx, DataTable.tsx, citizenApi.ts'],
    apiDependencies: ['COMPANY_LIST_ROSTER', 'COMPANY_ADD_ROSTER_CITIZEN'],
    sqlAndStorageDependencies: [
      'OW13-A04/A05/A06 (/company/citizens, /company/citizens/:citizenId) reconciled on frontend; live production deployment and COMPANY acceptance credentials remain backend-owned.',
    ],
    localImplementationEvidence: 'v53/v54/v55 OW13-A04/A05/A06 contract tests + CompanyRosterPage masking, live authorityNoticeVersion, linked-cases pagination, and Playwright desktop/mobile checks PASS.',
    hostedAcceptanceEvidence: 'Blocked: production owbd-api returns 404 and no live COMPANY acceptance account credentials are provisioned.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: [
        'Production owbd-api returns 404 (backend deployment pending)',
        'No live COMPANY acceptance test account credentials',
      ],
    },
  },
  {
    storyId: 'US-COMP-03',
    module: 'C05 / C08 / C09 / C10 / C14 (Company-Sponsored Intake, Payment & Report Access)',
    actor: 'COMPANY_REPRESENTATIVE',
    objectiveTitle: 'Prepare, upload documents, submit, pay fees, and track verification reports for roster workers',
    userStoryStatement:
      'As a Company Representative, I want to create and submit an application linked to a roster worker, settle the BDT 1,100 simulated fee, and monitor timeline/reports, so that our sponsored worker progresses through BD and Serbia verification smoothly.',
    businessValue: 'Supports full agency-assisted intake lifecycle with clean audit attribution to sponsoring company.',
    preconditions: ['Authenticated COMPANY representative with UNCLAIMED or active sponsored roster citizen.'],
    mainFlow: [
      'Company creates draft linked to citizenRosterId via OW_CIT_APP_003 (ownerAccountType: COMPANY), supporting multiple independent applications per roster worker.',
      'Completes FM02–FM07, uploads/replaces DOC_PASSPORT_BIO..DOC_POLICE_CLEARANCE plus optional DOC_POA/DOC_TRADE_CERT/DOC_SUPPORTING (A04-A05), and finalizes via OW_CIT_APP_006 (A08).',
      'Executes simulated BDT 1,100 payment per individual case (A09-A14) so failure on one case never blocks independent payment/retry on another.',
      'Tracks status, responds to evidence/document replacement when EVIDENCE_REQUESTED, and views released reports prior to exclusive citizen handoff.',
    ],
    alternateAndErrorFlows: [
      'Payment failure or cancellation on case A leaves case B independent to create/succeed payment; case A can retry with a fresh order.',
      'Once citizen claims independent ownership (post-A19) in isolated mode, previous company-only mutation privileges respect claim boundaries; case-only delegation revocation is backend-governed.',
      'Invalid roster ID or another company’s citizenId rejects with 403/404.',
    ],
    businessAndValidationRules: [
      'Multiple independent applications may reference the same citizenRosterId with separate applicationId, revision, documents, and payment lifecycle.',
      'All FM02–FM07 validations, SHA-256 document checks, BDT 1,100 fee rules, immutable submittedByCompanyName attribution, and A80 report gating apply identically per case.',
    ],
    permissionAndIsolationBoundaries: [
      'Company can only act on applications with matching submittedByCompanyId; other companies or private individuals blocked (403).',
    ],
    uiStatesAndLocalization: [
      'Company roster selector in wizard start, case owner chip showing company name & claim badge, EN/BN/SR copy.',
    ],
    cancellationRecoveryAndRetry: [
      'Optimistic revision concurrency + UUIDv4 requestKey on draft, submit, and payment steps.',
    ],
    acceptanceCriteria: [
      'Company createRosterDraft -> upload 5 docs (+ DOC_POA) -> submit -> pay BDT 1,100 -> PAID_PENDING_ACTIVATION passes E2E.',
      'Multiple independent cases for the same roster worker support independent submission and independent payment fail/retry without cross-case corruption.',
    ],
    originalRequirementIds: ['C04', 'C05', 'C06', 'C07', 'C08', 'C09', 'C10', 'C12', 'C14', 'P02-C05', 'P02-C10', 'P02-C12', 'P02-C15'],
    uiRoutesAndComponents: [
      '/portal/applications/new , /portal/applications/:applicationId/edit , /portal/applications/:applicationId/payment',
      'ApplicationWizardPage.tsx, PaymentPage.tsx, ReportsPage.tsx',
    ],
    apiDependencies: [
      'APP_CREATE_DRAFT',
      'APP_SAVE_DRAFT',
      'DOC_UPLOAD',
      'APP_SUBMIT',
      'PAY_CREATE_ORDER',
      'PAY_EXECUTE_SIMULATED',
      'PAY_GET_RECEIPT',
      'REPORT_GET_AUTHORIZED_VIEW',
    ],
    sqlAndStorageDependencies: ['Company-sponsored cases, roster link foreign keys, payments, and private files on Supabase'],
    localImplementationEvidence: 'v46 Batch H full company-assisted draft->docs->submit->pay E2E PASS.',
    hostedAcceptanceEvidence: 'Blocked pending production owbd-api & live COMPANY account.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api returns 404', 'Requires provisioned COMPANY account & live A01-A14'],
    },
  },

  // =========================================================================
  // ROLE 4 & 5: COMPANY-ASSISTED APPLICANT & STAFF-ASSISTED APPLICANT (CLAIM TRANSFER A18/A19)
  // =========================================================================
  {
    storyId: 'US-CA-01',
    module: 'C11 (Company-Assisted Applicant Claim Recovery & Activation A18/A19)',
    actor: 'COMPANY_ASSISTED_APPLICANT',
    objectiveTitle: 'Recover claim reference via A18 and claim independent INDIVIDUAL ownership via A19',
    userStoryStatement:
      'As a Company-Assisted Applicant, I want to verify my claim code, passport number, required email, and OTP to claim my sponsored application, so that I gain independent Individual portal control over my ongoing verification.',
    businessValue: 'Guarantees worker sovereignty and anti-hijack identity verification when taking over agency-prepared cases.',
    preconditions: ['Company created roster entry & paid/sponsored case with UNCLAIMED status and issued CLM-* claim code.'],
    mainFlow: [
      'Worker opens /auth/activate (optionally requesting A18 OW_CIT_CLAIM_002 via exact clientRef + requestKey recovery panel).',
      'Worker enters claimCode, passportNumber, required #claim-email, and 6-digit OTP and submits OW_CIT_CLAIM_001 (A19).',
      'Backend/sandbox validates passport + OTP, flips claimStatus to CLAIMED, transfers ownerAccountType/ownerUserId to applicant INDIVIDUAL profile, and issues active INDIVIDUAL session.',
    ],
    alternateAndErrorFlows: [
      'Empty #claim-email is blocked inline with required validation error before submit.',
      'Wrong passport or invalid OTP fails validation (400/422).',
      'Replay attempt on an already CLAIMED code fails closed with 409 STATE_TRANSITION_DENIED.',
    ],
    businessAndValidationRules: [
      'A18 wire body sends strictly clientRef + requestKey (+ optional uppercase passportNumber) to POST /account/activation/recover — never duplicate clientReference alias (CIT-D05).',
      'A19 targets POST /account/activation/claim, enforces activated INDIVIDUAL session projection with real permissions, and binds claim onto existing registered Individual account identity when email already exists.',
      'Backend-governed case-only delegation revocation transfers exclusive applicant mutation ownership to the claimed Individual owner.',
    ],
    permissionAndIsolationBoundaries: [
      'Anti-hijack: wrong passport cannot bind email to another worker’s claim; already-CLAIMED codes cannot be overwritten.',
    ],
    uiStatesAndLocalization: [
      'Required #claim-email field, accessible A18 recovery toggle (aria-expanded & aria-controls="claim-recovery-panel"), SuccessState redirect in EN/BN/SR.',
    ],
    cancellationRecoveryAndRetry: [
      'A18 recovery cooldown prevents rapid enumeration retries while guiding legitimate lost-code applicants; A18 & A19 carry UUIDv4 idempotency keys.',
    ],
    acceptanceCriteria: [
      'A18 sends exact clientRef + requestKey to /account/activation/recover without clientReference alias.',
      'Valid A19 claim to /account/activation/claim promotes worker (new or pre-registered Individual account) to active INDIVIDUAL session owning claimedApplicationId.',
      'Re-claim replay attempt rejects with 409 CONFLICT / STATE_TRANSITION_DENIED.',
    ],
    originalRequirementIds: ['C11', 'CIT-01', 'CIT-05', 'P01-06', 'P01-15', 'UI-07', 'CIT-D05'],
    uiRoutesAndComponents: ['/auth/activate', 'ActivateClaimPage.tsx, AuthLayoutFrame.tsx, citizenApi.ts'],
    apiDependencies: ['AUTH_CLAIM_RECOVER', 'AUTH_CLAIM_AND_ACTIVATE'],
    sqlAndStorageDependencies: [
      'A18 POST /account/activation/recover & A19 POST /account/activation/claim endpoints on Supabase (401 auth gate on candidate; 404 on prod)',
    ],
    localImplementationEvidence: 'v45/v46/V4.9/V5.2 A18/A19 wire path, payload, replay-block & ARIA checks PASS.',
    hostedAcceptanceEvidence: 'Blocked: candidate A18/A19 return 401 auth gate and production owbd-api returns 404.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: [
        'Production owbd-api returns HTTP 404 NOT_FOUND for A18/A19 activation endpoints',
      ],
    },
  },
  {
    storyId: 'US-SA-01',
    module: 'C11 (Staff-Assisted Intake Handoff via Public Claim Recovery & Activation)',
    actor: 'STAFF_ASSISTED_APPLICANT',
    objectiveTitle: 'Activate portal credentials for an intake record prepared by BD/Serbia support staff',
    userStoryStatement:
      'As a Staff-Assisted Applicant, I want to use my issued client/claim reference and passport number to trigger claim recovery and activate my Citizen portal login, so that I can track status, submit evidence, and download my report independently.',
    businessValue: 'Bridges walk-in / staff-assisted intake into self-service portal tracking while blocking staff impersonation.',
    preconditions: ['Authorized office intake generated a clientRef / pre-enrollment claim record; applicant visits /auth/activate.'],
    mainFlow: [
      'Applicant enters clientRef + passportNumber in claim-recovery panel (A18 OW_CIT_CLAIM_002 -> POST /account/activation/recover).',
      'Completes A19 OW_CIT_CLAIM_001 (POST /account/activation/claim) with passport + required email + OTP.',
      'System upgrades PRE_ENROLLMENT record to ACTIVATED INDIVIDUAL account capable of C12–C16 self-service.',
    ],
    alternateAndErrorFlows: [
      'Signing in prior to claim activation when A78 reports PRE_ENROLLMENT returns controlled activation-required gate rather than full portal access.',
      'Staff tokens attempting Citizen portal routes are rejected fail-closed by A78 guard.',
    ],
    businessAndValidationRules: [
      'Distinguishes PRE_ENROLLMENT vs ACTIVATED strictly from A78 accessScope/accountStatus (never inferred from email_confirmed_at).',
    ],
    permissionAndIsolationBoundaries: [
      'Staff-assisted claim transfers applicant control into INDIVIDUAL context; BD/RS staff remain barred from Citizen workspace.',
    ],
    uiStatesAndLocalization: [
      'Guided instructions on /auth/activate, collapsible A18 recovery disclosure, EN/BN/SR validation hints.',
    ],
    cancellationRecoveryAndRetry: [
      'Contract-validated A18/A19 calls surface clear backend availability feedback when production owbd-api is unprovisioned.',
    ],
    acceptanceCriteria: [
      'PRE_ENROLLMENT user blocked from activated portal mutations until claim/activation succeeds.',
      'Activated INDIVIDUAL post-claim user can view case timeline and notifications.',
    ],
    originalRequirementIds: ['C11', 'CIT-03', 'CIT-05', 'P01-11', 'P01-15', 'CIT-D02', 'CIT-D05'],
    uiRoutesAndComponents: ['/auth/activate , /auth/login', 'ActivateClaimPage.tsx, managedAuthClient.ts'],
    apiDependencies: ['AUTH_CLAIM_RECOVER', 'AUTH_CLAIM_AND_ACTIVATE', 'AUTH_GET_SESSION'],
    sqlAndStorageDependencies: ['PRE_ENROLLMENT -> ACTIVATED transition in A78 projection + A18/A19 backend endpoints'],
    localImplementationEvidence: 'CIT-D02 PRE_ENROLLMENT vs activated tests + v46/V5.2 A18/A19 contract tests PASS.',
    hostedAcceptanceEvidence: 'Blocked: production owbd-api returns 404 & 0 provisioned PRE_ENROLLMENT test records.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: [
        'Production owbd-api returns HTTP 404 NOT_FOUND',
        'A78 PRE_ENROLLMENT test fixture requires live backend',
      ],
    },
  },

  // =========================================================================
  // ROLE 6: SHARED CITIZEN–ADMIN SYNCHRONIZATION & WORKFLOW MIRRORS
  // =========================================================================
  {
    storyId: 'US-SHR-01',
    module: 'C12 / C13 (Office Lifecycle Mirrors & Request Synchronization)',
    actor: 'SHARED_CITIZEN_ADMIN',
    objectiveTitle: 'Synchronize BD_OFFICE_INTAKE, EVIDENCE_REQUESTED, REOPENED_FOR_CORRECTION, and SERBIA_OFFICE_PROCESSING mirrors cleanly',
    userStoryStatement:
      'As a Shared Citizen–Admin Workflow Actor, I want Citizen application states, office timeline events, and A70 evidence/correction requests to mirror backend intake decisions deterministically, so that Citizen actions match BD and Serbia office queues.',
    businessValue: 'Eliminates split-brain state between Citizen UI actions and office adjudication stages.',
    preconditions: ['Submitted & paid application synced with BD_OFFICE or SERBIA_OFFICE workflow transitions.'],
    mainFlow: [
      'Application detail fetches A17 case mirror, A07 preview, and A70 GET /cases/:applicationId/requests.',
      'Timeline renders office attribution (CITIZEN_PORTAL, PAYMENT_SYSTEM, BD_OFFICE, SERBIA_OFFICE) across EN/BN/SR.',
      'Allowed actions (`RESPOND_EVIDENCE`, `CORRECT_REOPENED`, `VIEW_REPORT`) derive strictly from synchronized status and A80 projection.',
    ],
    alternateAndErrorFlows: [
      'Stale or mismatched applicationId inside A70 request items rejects fail-closed with UNEXPECTED_RESPONSE.',
      'Admin-only transition endpoints (BD/RS staff review/release APIs) remain excluded from Citizen API surface.',
    ],
    businessAndValidationRules: [
      'Admin-only & internal worker operations remain outside Citizen portal attack surface.',
      'Case status & allowedActions strictly govern wizard editability.',
    ],
    permissionAndIsolationBoundaries: [
      'Citizen cannot self-promote status to BD_OFFICE_INTAKE/REPORT_RELEASED except via legitimate finalize/respond/resubmit transitions.',
    ],
    uiStatesAndLocalization: [
      'LifecycleTimeline chronological badges, office tags, and localized status explanations.',
    ],
    cancellationRecoveryAndRetry: [
      'Wizard/detail cache invalidation immediately syncs status across list, detail, requests, and reports after mutation.',
    ],
    acceptanceCriteria: [
      'EVIDENCE_REQUESTED exposes Respond CTA; REOPENED_FOR_CORRECTION unlocks wizard edit + resubmit; neither leaks into closed states.',
    ],
    originalRequirementIds: ['C12', 'C13', 'CIT-02', 'P02-C13', 'P02-C14', 'UI-10'],
    uiRoutesAndComponents: [
      '/portal/applications/:applicationId , /portal/applications/:applicationId/evidence',
      'ApplicationDetailPage.tsx, EvidenceResponsePage.tsx, LifecycleTimeline.tsx, runtimeValidators.ts',
    ],
    apiDependencies: ['APP_GET_DETAIL', 'EVIDENCE_SUBMIT_RESPONSE', 'CORRECTION_SUBMIT_REOPENED'],
    sqlAndStorageDependencies: ['Shared FINAL R3 case state machine & A70 case_requests view on Supabase'],
    localImplementationEvidence: 'v44 A70 validation + v46 Batch F wizard/detail cache invalidation + V5.2 A27 & A02->A07->A08 sync tests PASS.',
    hostedAcceptanceEvidence: 'Blocked: production owbd-api returns HTTP 404 (contract P02-C14 PASS).',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api returns 404'],
    },
  },
  {
    storyId: 'US-SHR-02',
    module: 'C14 / C15 (Verification Report Versioning, Withdrawal & Notice Synchronization)',
    actor: 'SHARED_CITIZEN_ADMIN',
    objectiveTitle: 'Respect A80 report RELEASED, SUPERSEDED, WITHDRAWN, and REVOKED states alongside A65/A66 notices',
    userStoryStatement:
      'As a Shared Citizen–Admin Workflow Actor, I want superseded or withdrawn verification reports blocked from active release while authoritative v2+ RELEASED reports and synchronized notices surface immediately, so that citizens never present stale or revoked verification documents.',
    businessValue: 'Protects institutional credibility by preventing reliance on withdrawn or outdated reports.',
    preconditions: ['Case has report history in A80/A46 and event notices in A65/A66.'],
    mainFlow: [
      'A80 GET /cases/:applicationId/released-report returns authoritative active/withdrawn report status overriding stale embedded arrays.',
      'ReportsPage & ApplicationDetailPage allow A50/A71 download only when status === RELEASED and withdrawn === false.',
      'A65/A66 notices keep unread counts synchronized across report/evidence events.',
    ],
    alternateAndErrorFlows: [
      'Requesting authorized report view on a SUPERSEDED, WITHDRAWN, or REVOKED report rejects with 409 STATE_TRANSITION_DENIED.',
      'Foreign applicationId inside A80 response throws UNEXPECTED_RESPONSE.',
    ],
    businessAndValidationRules: [
      'Never display active download action for WITHDRAWN/REVOKED/SUPERSEDED reports.',
    ],
    permissionAndIsolationBoundaries: [
      'Report projections and notices are strictly scoped to the authenticated owner/company.',
    ],
    uiStatesAndLocalization: [
      'Version badges, explicit withdrawalNotice banner, unread dot indicator, EN/BN/SR status labels.',
    ],
    cancellationRecoveryAndRetry: [
      'Post-resubmit wizard invalidates report & notification queries so stale badges clear immediately.',
    ],
    acceptanceCriteria: [
      'RELEASED v2 report accessible on app-ind-2026-001; SUPERSEDED v1 rejected with 409 on direct authorized download.',
      'Withdrawn A80 report blocks View Verification Report button.',
    ],
    originalRequirementIds: ['C14', 'C15', 'CIT-02', 'P02-C15', 'UI-11'],
    uiRoutesAndComponents: [
      '/portal/reports , /portal/applications/:applicationId , /portal/notifications',
      'ReportsPage.tsx, ApplicationDetailPage.tsx, NotificationsPage.tsx, runtimeValidators.ts',
    ],
    apiDependencies: ['REPORT_LIST', 'REPORT_GET_AUTHORIZED_VIEW', 'NOTIF_LIST', 'NOTIF_MARK_READ', 'NOTIF_MARK_ALL_READ'],
    sqlAndStorageDependencies: ['A80 released_reports versioning + A65/A66 notice tables on Supabase'],
    localImplementationEvidence: 'v44 A80 tests + v46 Batch F/G report v2 vs superseded check + V4.8 withdrawn/superseded negative tests PASS.',
    hostedAcceptanceEvidence: 'Blocked: production owbd-api returns 404.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api returns 404 for A80/A50/A71/A65/A66'],
    },
  },

  // =========================================================================
  // ROLE 7: SYSTEM & SECURITY CONTROL (CROSS-CUTTING GATES, RELEASE & REGISTRY)
  // =========================================================================
  {
    storyId: 'US-SEC-01',
    module: 'B01 (Origin Hardening, Wire Metadata, Secret Rejection & Security Audit)',
    actor: 'SYSTEM_SECURITY',
    objectiveTitle: 'Block foreign Supabase refs, unapproved hosts, redirects, raw error leaks, and production secret/sandbox leaks',
    userStoryStatement:
      'As a System & Security Control, I want strict origin/redirect enforcement, secret-key rejection, sanitized error formatting, and build-time CI security audits, so that Citizen production builds never leak credentials, test accounts, or unapproved traffic.',
    businessValue: 'Enforces defense-in-depth across client transport, CI supply chain, and GitHub Pages artifacts.',
    preconditions: ['Every remote HTTP call, configuration parse, API error render, and vite build/CI run.'],
    mainFlow: [
      'env.ts, httpClient.ts, and managedAuthClient.ts validate origins against kxnwyeqyutuedowmrjll, block -acceptance/-candidate in production, reject sb_secret_/service_role JWTs, and enforce redirect: error.',
      'All API errors pass through formatUserFacingApiError so raw server messages never surface.',
      'Build & CI audit strip sandbox code from prod bundles and reject *.sql, *.bundle, *ledger*, or synthetic emails in dist/.',
    ],
    alternateAndErrorFlows: [
      'Foreign *.supabase.co URL, embedded credentials, non-HTTPS prod URL, or service_role key throws immediately before fetch.',
    ],
    businessAndValidationRules: [
      'Zero service-role credentials or raw internal stack traces anywhere in browser bundles.',
      'Reproducible npm package-lock.json enforced; competing bun.lock forbidden by .gitignore and CI.',
    ],
    permissionAndIsolationBoundaries: [
      'Cross-account, wrong-actor, unauthenticated, and revoked-session calls rejected deterministically.',
    ],
    uiStatesAndLocalization: [
      'All error codes map cleanly to translated EN/BN/SR user messages.',
    ],
    cancellationRecoveryAndRetry: [
      'Unretryable 401/403/origin security failures halt cleanly without retry loops.',
    ],
    acceptanceCriteria: [
      'Origin allowlist, service-role rejection, error sanitization, and dist/ security audit pass 100%.',
    ],
    originalRequirementIds: [
      'CIT-01',
      'CIT-02',
      'CIT-06',
      'P01-01',
      'P01-07',
      'P01-08',
      'P01-09',
      'P01-19',
      'CIT-D01',
      'CIT-D06',
      'CIT-D07',
      'CIT-D08',
    ],
    uiRoutesAndComponents: [
      'CI & Global Transport Layer',
      'httpClient.ts, env.ts, managedAuthClient.ts, runtimeValidators.ts, .github/workflows/citizen-pages.yml',
    ],
    apiDependencies: ['AUTH_LOGIN', 'APP_CREATE_DRAFT'],
    sqlAndStorageDependencies: ['Static Vite bundle security gate & HTTPS origin allowlist'],
    localImplementationEvidence: 'authAndConfig.test.ts, v45 Batch A lockfile test, v46 security & dist/ checks PASS.',
    hostedAcceptanceEvidence: 'Live candidate v20 verified CORS ACAO/ACAH headers & x-owbd-context validation; prod owbd-api 404.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'PARTIAL',
      productionVerified: 'BLOCKED',
      currentStage: 'CONTRACT_RECONCILED',
      outstandingBlockers: ['Production owbd-api returns 404', 'GitHub Pages still serves legacy uncompiled branch source'],
    },
  },
  {
    storyId: 'US-SEC-02',
    module: 'B01 / Release Gate & UI-17 Regression Verification',
    actor: 'SYSTEM_SECURITY',
    objectiveTitle: 'Enforce honest release gate blocking, preview/certified separation, and UI-17 regression accounting',
    userStoryStatement:
      'As a System & Security Control, I want certified production releases to fail closed whenever mandatory hosted checks, Figma comparisons, or Pages Source settings are incomplete, so that unverified builds never impersonate certified production releases.',
    businessValue: 'Preserves 100% engineering audit integrity and prevents premature production promotion.',
    preconditions: ['Release gate evaluation via scripts/verify-release-gate.ts and CI workflow citizen-pages.yml.'],
    mainFlow: [
      'CI evaluates preview vs certified-production channel.',
      'verify:release-gate runs local integrity + hosted checks (`OW_CIT_*`, live API, Individual/Company Managed Auth, session restore & global logout).',
      'Certified deployment executes only when all 5 gates return PASS and GitHub Pages Source === workflow; publishes verified commit to release.json.',
    ],
    alternateAndErrorFlows: [
      'If any gate is BLOCKED, SKIPPED, or FAIL (e.g. prod owbd-api 404), evaluateB01ReleaseGate sets completeHostedAcceptanceAllowed=false and blocks certified promotion.',
      'Without exported Figma PNG frames (HTTP 403), UI-17 stays PARTIAL (UNAVAILABLE_NO_EXPORTED_FRAMES) rather than faking PASS.',
    ],
    businessAndValidationRules: [
      'Preview artifacts never deploy as certified production.',
      'acceptanceMatrix.ts and userStoryRegister.ts remain non-fabricated: hosted/production stays BLOCKED until externally verified.',
    ],
    permissionAndIsolationBoundaries: [
      'Hosted acceptance credentials passed strictly to certified-production CI gate steps only.',
    ],
    uiStatesAndLocalization: [
      '3-language (EN/BN/SR) UI parity and multi-viewport DOM regression verified via v22VisualAcceptance.test.ts.',
    ],
    cancellationRecoveryAndRetry: [
      'CI generates pre-release git bundle artifact before build for instant rollback/recovery.',
    ],
    acceptanceCriteria: [
      'verify:release-gate blocks certified promotion when hosted checks return BLOCKED/SKIPPED/FAIL.',
      'PR #4 workflow passes CI & enforces PR #4 merge + Settings>Pages>Actions prerequisite.',
    ],
    originalRequirementIds: ['CIT-06', 'P01-20', 'UI-17', 'CIT-D16', 'CIT-D17'],
    uiRoutesAndComponents: [
      'CI Release Gate & Regression Contracts',
      'scripts/verify-release-gate.ts, .github/workflows/citizen-pages.yml, acceptanceMatrix.ts, userStoryRegister.ts, v22VisualAcceptance.test.ts',
    ],
    apiDependencies: ['PUBLIC_GET_WELLBEING_CONTENT', 'AUTH_LOGIN', 'AUTH_GET_SESSION', 'AUTH_LOGOUT'],
    sqlAndStorageDependencies: ['GitHub Actions Pages workflow + release.json verification'],
    localImplementationEvidence: 'verify:release-gate CLI & v46 Batch A / Honest Contract Accounting tests PASS.',
    hostedAcceptanceEvidence:
      'Production owbd-api 404; live GitHub Pages serves raw /src/main.tsx + 404 /release.json; Figma API 403.',
    productionVerificationStatus: {
      sourceImplemented: true,
      localVerified: true,
      contractReconciled: true,
      hostedVerified: 'BLOCKED',
      productionVerified: 'BLOCKED',
      currentStage: 'OUTSTANDING',
      outstandingBlockers: [
        'PR #4 (2d8a614b) unmerged into Main (afc30791 still has tracked bun.lock)',
        'GitHub Repository Settings -> Pages -> Source not switched to GitHub Actions',
        'Certified production variables/secrets & deployed owbd-api not yet provisioned',
        'UI-17 Figma frames unavailable (HTTP 403)',
      ],
    },
  },
] as const;

export const CITIZEN_CANONICAL_REQUIREMENT_UNIVERSE = {
  cModules: [
    'C01',
    'C02',
    'C03',
    'C04',
    'C05',
    'C06',
    'C07',
    'C08',
    'C09',
    'C10',
    'C11',
    'C12',
    'C13',
    'C14',
    'C15',
    'C16',
    'C17',
  ] as const,
  b01Requirements: ['CIT-01', 'CIT-02', 'CIT-03', 'CIT-04', 'CIT-05', 'CIT-06'] as const,
  workPackages: [
    'P01-01',
    'P01-02',
    'P01-03',
    'P01-04',
    'P01-05',
    'P01-06',
    'P01-07',
    'P01-08',
    'P01-09',
    'P01-10',
    'P01-11',
    'P01-12',
    'P01-13',
    'P01-14',
    'P01-15',
    'P01-16',
    'P01-17',
    'P01-18',
    'P01-19',
    'P01-20',
    'P02-C01',
    'P02-C02',
    'P02-C03',
    'P02-C04',
    'P02-C05',
    'P02-C06',
    'P02-C07',
    'P02-C08',
    'P02-C09',
    'P02-C10',
    'P02-C11',
    'P02-C12',
    'P02-C13',
    'P02-C14',
    'P02-C15',
  ] as const,
  visualUiItems: [
    'UI-01',
    'UI-02',
    'UI-03',
    'UI-04',
    'UI-05',
    'UI-06',
    'UI-07',
    'UI-08',
    'UI-09',
    'UI-10',
    'UI-11',
    'UI-12',
    'UI-13',
    'UI-14',
    'UI-15',
    'UI-16',
    'UI-17',
  ] as const satisfies readonly VisualUiId[],
  defectFixes: [
    'CIT-D01',
    'CIT-D02',
    'CIT-D03',
    'CIT-D04',
    'CIT-D05',
    'CIT-D06',
    'CIT-D07',
    'CIT-D08',
    'CIT-D09',
    'CIT-D10',
    'CIT-D11',
    'CIT-D12',
    'CIT-D13',
    'CIT-D14',
    'CIT-D15',
    'CIT-D16',
    'CIT-D17',
  ] as const satisfies readonly CitDefectId[],
  apiOperationKeys: Object.keys(CITIZEN_API_OPERATIONS) as CitizenOperationKey[],
} as const;
