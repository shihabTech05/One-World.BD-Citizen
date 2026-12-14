import type { AccountType, CitizenPermission } from './types';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type ContractGroup = 'A01-A86' | 'OW13';

export type ApiTransportKind = 'EDGE_HTTP' | 'SUPABASE_MANAGED_AUTH' | 'GATEWAY_EXTENSION';

export type ApiAuthMechanism = 'NONE' | 'BEARER_JWT_AND_APIKEY' | 'SUPABASE_MANAGED_AUTH';

export type HandoffReconciliationStatus =
  | 'RECONCILED_FRONTEND_CONTRACT'
  | 'PENDING_BACKEND_HANDOFF'
  | 'PUBLIC_VALIDATION_V3_ONLY'
  | 'CANDIDATE_V15_RESTRICTED'
  | 'CONTRACT_MISMATCH_IN_CANDIDATE'
  | 'SQL_PARTIAL_NOT_RELEASED'
  | 'MANAGED_AUTH_PROVIDER';

export type LiveHostedProbeStatus =
  | 'VERIFIED_PUBLIC_VALIDATION_V3'
  | 'FORBIDDEN_ON_ACCEPTANCE_V3'
  | 'AUTH_GATE_VERIFIED_CANDIDATE_V15'
  | 'SUPABASE_AUTH_GATEWAY_ACTIVE'
  | 'NOT_DEPLOYED_IN_PRODUCTION';

export interface ApiOperationContract {
  readonly operationId: string;
  readonly authoritativeRef: string;
  readonly ledgerOperationId: string;
  readonly contractGroup: ContractGroup;
  readonly transport: ApiTransportKind;
  readonly authMechanism: ApiAuthMechanism;
  readonly handoffStatus: HandoffReconciliationStatus;
  readonly liveProbeStatus: LiveHostedProbeStatus;
  readonly method: HttpMethod;
  /**
   * Authoritative verified endpoint path (when proven by live hosted contract or Supabase Auth spec),
   * or gateway fallback path when awaiting production owbd-api release.
   */
  readonly path: string;
  readonly authoritativePath: string | null;
  readonly module: string;
  readonly authRequired: boolean;
  readonly authorizedAccounts: readonly ('PUBLIC' | AccountType)[];
  readonly requiredPermissions: readonly CitizenPermission[];
  readonly requiresIdempotency: boolean;
  readonly requiresRevisionCheck: boolean;
  /** Optional multi-step lifecycle paths (e.g., A04/A05 3-step upload, A50/A71 file grant, A62 /reference/:set). */
  readonly lifecyclePaths?: Readonly<Record<string, string>>;
}

/**
 * Centralized Citizen-applicable operation registry reconciled against:
 * 1) Canonical Backend Implementation Ledger (Supabase kxnwyeqyutuedowmrjll, Rev13/Rev29 checkpoints: A01-A86 + OW13)
 * 2) Live hosted HTTP probes (2026-12-13):
 *    - owbd-api (production): HTTP 404 NOT_FOUND (not yet deployed)
 *    - owbd-api-acceptance (v3): GET /help?locale=EN|BN 200 OK (contractVersion 1.1); GET /help?locale=SR 422 VALIDATION_FAILED; GET /reference/options 403 FORBIDDEN
 *    - owbd-api-candidate (v15): GET /help?locale=EN 200 OK; OPTIONS 204 (ACAO *, ACAH authorization,apikey,content-type,x-client-info,x-owbd-context);
 *      `x-owbd-context` accepts `INDIVIDUAL` | `COMPANY` (rejects JSON metadata with HTTP 400 VALIDATION_FAILED);
 *      GET /cases, GET /session/access, POST /session/revoke-file-grants, POST /activation/claim, POST /activation/recovery -> 401 UNAUTHENTICATED
 *    - /auth/v1/* (Supabase Managed Auth): active, requires publishable apikey header
 *
 * Admin-only, internal worker (A13/A43/A55/A81/A82), and service-only operations remain excluded from the Citizen portal.
 */
export const CITIZEN_API_OPERATIONS = {
  // C01 / C17 Public & Reference Data
  PUBLIC_GET_WELLBEING_CONTENT: {
    operationId: 'OW_CIT_PUBLIC_001',
    authoritativeRef: 'A61-PUBLIC-NOTICE-HELP',
    ledgerOperationId: 'A61',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'NONE',
    handoffStatus: 'PUBLIC_VALIDATION_V3_ONLY',
    liveProbeStatus: 'VERIFIED_PUBLIC_VALIDATION_V3',
    method: 'GET',
    path: '/help',
    authoritativePath: '/help',
    module: 'C17',
    authRequired: false,
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiredPermissions: [],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  REF_GET_DATASETS: {
    operationId: 'OW_CIT_REF_001',
    authoritativeRef: 'A62-REF-SCOPED-DATASETS',
    ledgerOperationId: 'A62',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'FORBIDDEN_ON_ACCEPTANCE_V3',
    method: 'GET',
    path: '/reference/options',
    authoritativePath: '/reference/options',
    module: 'C06',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
    lifecyclePaths: {
      aggregateOptions: '/reference/options',
      scopedSet: '/reference/:set',
    },
  },

  // C02 Managed Authentication (Supabase Auth Provider A73-A77 + Access Projection A78) & C11 Activation/Claim (A18/A19)
  AUTH_LOGIN: {
    operationId: 'OW_CIT_AUTH_001',
    authoritativeRef: 'A74-MANAGED-SIGNIN',
    ledgerOperationId: 'A74',
    contractGroup: 'A01-A86',
    transport: 'SUPABASE_MANAGED_AUTH',
    authMechanism: 'SUPABASE_MANAGED_AUTH',
    handoffStatus: 'MANAGED_AUTH_PROVIDER',
    liveProbeStatus: 'SUPABASE_AUTH_GATEWAY_ACTIVE',
    method: 'POST',
    path: '/auth/v1/token?grant_type=password',
    authoritativePath: '/auth/v1/token?grant_type=password',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC'],
    requiredPermissions: [],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_REGISTER: {
    operationId: 'OW_CIT_AUTH_002',
    authoritativeRef: 'A73-MANAGED-REGISTER',
    ledgerOperationId: 'A73',
    contractGroup: 'A01-A86',
    transport: 'SUPABASE_MANAGED_AUTH',
    authMechanism: 'SUPABASE_MANAGED_AUTH',
    handoffStatus: 'MANAGED_AUTH_PROVIDER',
    liveProbeStatus: 'SUPABASE_AUTH_GATEWAY_ACTIVE',
    method: 'POST',
    path: '/auth/v1/signup',
    authoritativePath: '/auth/v1/signup',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC'],
    requiredPermissions: [],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  AUTH_VERIFY_CONTACT: {
    operationId: 'OW_CIT_AUTH_003',
    authoritativeRef: 'A75-MANAGED-VERIFY-CONTACT',
    ledgerOperationId: 'A75',
    contractGroup: 'A01-A86',
    transport: 'SUPABASE_MANAGED_AUTH',
    authMechanism: 'SUPABASE_MANAGED_AUTH',
    handoffStatus: 'MANAGED_AUTH_PROVIDER',
    liveProbeStatus: 'SUPABASE_AUTH_GATEWAY_ACTIVE',
    method: 'POST',
    path: '/auth/v1/verify',
    authoritativePath: '/auth/v1/verify',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiredPermissions: [],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_REQUEST_RECOVERY: {
    operationId: 'OW_CIT_AUTH_004',
    authoritativeRef: 'A74-RECOVERY-REQUEST',
    ledgerOperationId: 'A74',
    contractGroup: 'A01-A86',
    transport: 'SUPABASE_MANAGED_AUTH',
    authMechanism: 'SUPABASE_MANAGED_AUTH',
    handoffStatus: 'MANAGED_AUTH_PROVIDER',
    liveProbeStatus: 'SUPABASE_AUTH_GATEWAY_ACTIVE',
    method: 'POST',
    path: '/auth/v1/recover',
    authoritativePath: '/auth/v1/recover',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC'],
    requiredPermissions: [],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_GET_SESSION: {
    operationId: 'OW_CIT_AUTH_005',
    authoritativeRef: 'A77-A78-SESSION-RESTORE',
    ledgerOperationId: 'A77/A78',
    contractGroup: 'A01-A86',
    transport: 'SUPABASE_MANAGED_AUTH',
    authMechanism: 'SUPABASE_MANAGED_AUTH',
    handoffStatus: 'MANAGED_AUTH_PROVIDER',
    liveProbeStatus: 'SUPABASE_AUTH_GATEWAY_ACTIVE',
    method: 'GET',
    path: '/auth/v1/user',
    authoritativePath: '/auth/v1/user',
    module: 'C02',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_LOGOUT: {
    operationId: 'OW_CIT_AUTH_006',
    authoritativeRef: 'A77-SESSION-LOGOUT-REVOKE-GRANTS',
    ledgerOperationId: 'A77',
    contractGroup: 'A01-A86',
    transport: 'SUPABASE_MANAGED_AUTH',
    authMechanism: 'SUPABASE_MANAGED_AUTH',
    handoffStatus: 'MANAGED_AUTH_PROVIDER',
    liveProbeStatus: 'SUPABASE_AUTH_GATEWAY_ACTIVE',
    method: 'POST',
    path: '/auth/v1/logout',
    authoritativePath: '/auth/v1/logout',
    module: 'C02',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_CONFIRM_RECOVERY: {
    operationId: 'OW_CIT_AUTH_007',
    authoritativeRef: 'OW13-B01-RECOVERY-CONFIRM',
    ledgerOperationId: 'A74',
    contractGroup: 'OW13',
    transport: 'SUPABASE_MANAGED_AUTH',
    authMechanism: 'SUPABASE_MANAGED_AUTH',
    handoffStatus: 'MANAGED_AUTH_PROVIDER',
    liveProbeStatus: 'SUPABASE_AUTH_GATEWAY_ACTIVE',
    method: 'POST',
    path: '/auth/v1/verify',
    authoritativePath: '/auth/v1/verify',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC'],
    requiredPermissions: [],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  AUTH_RESEND_VERIFICATION: {
    operationId: 'OW_CIT_AUTH_008',
    authoritativeRef: 'OW13-B01-VERIFY-RESEND',
    ledgerOperationId: 'A75',
    contractGroup: 'OW13',
    transport: 'SUPABASE_MANAGED_AUTH',
    authMechanism: 'SUPABASE_MANAGED_AUTH',
    handoffStatus: 'MANAGED_AUTH_PROVIDER',
    liveProbeStatus: 'SUPABASE_AUTH_GATEWAY_ACTIVE',
    method: 'POST',
    path: '/auth/v1/resend',
    authoritativePath: '/auth/v1/resend',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiredPermissions: [],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  AUTH_REFRESH_SESSION: {
    operationId: 'OW_CIT_AUTH_009',
    authoritativeRef: 'OW13-B01-SESSION-REFRESH',
    ledgerOperationId: 'A77',
    contractGroup: 'OW13',
    transport: 'SUPABASE_MANAGED_AUTH',
    authMechanism: 'SUPABASE_MANAGED_AUTH',
    handoffStatus: 'MANAGED_AUTH_PROVIDER',
    liveProbeStatus: 'SUPABASE_AUTH_GATEWAY_ACTIVE',
    method: 'POST',
    path: '/auth/v1/token?grant_type=refresh_token',
    authoritativePath: '/auth/v1/token?grant_type=refresh_token',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: [],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_CLAIM_AND_ACTIVATE: {
    operationId: 'OW_CIT_CLAIM_001',
    authoritativeRef: 'A19-CITIZEN-CLAIM-ACTIVATE',
    ledgerOperationId: 'A19',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'POST',
    path: '/activation/claim',
    authoritativePath: null,
    module: 'C11',
    authRequired: false,
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL'],
    requiredPermissions: [],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  AUTH_CLAIM_RECOVER: {
    operationId: 'OW_CIT_CLAIM_002',
    authoritativeRef: 'A18-CITIZEN-CLAIM-RECOVERY',
    ledgerOperationId: 'A18',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'NONE',
    handoffStatus: 'CONTRACT_MISMATCH_IN_CANDIDATE',
    liveProbeStatus: 'NOT_DEPLOYED_IN_PRODUCTION',
    method: 'POST',
    path: '/activation/recovery',
    authoritativePath: null,
    module: 'C11',
    authRequired: false,
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL'],
    requiredPermissions: [],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },

  // C03 / C04 Dashboards & Company Roster
  DASHBOARD_GET_SUMMARY: {
    operationId: 'OW_CIT_DASH_001',
    authoritativeRef: 'A15-A16-DASHBOARD-SUMMARY',
    ledgerOperationId: 'A15/A16',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'GET',
    path: '/dashboard/summary',
    authoritativePath: null,
    module: 'C03',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  COMPANY_LIST_ROSTER: {
    operationId: 'OW_CIT_COMP_001',
    authoritativeRef: 'OW13-COMPANY-ROSTER-LIST',
    ledgerOperationId: 'A16',
    contractGroup: 'OW13',
    transport: 'GATEWAY_EXTENSION',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    liveProbeStatus: 'NOT_DEPLOYED_IN_PRODUCTION',
    method: 'GET',
    path: '/company/roster',
    authoritativePath: null,
    module: 'C04',
    authRequired: true,
    authorizedAccounts: ['COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  COMPANY_ADD_ROSTER_CITIZEN: {
    operationId: 'OW_CIT_COMP_002',
    authoritativeRef: 'OW13-COMPANY-ROSTER-ADD',
    ledgerOperationId: 'A78',
    contractGroup: 'OW13',
    transport: 'GATEWAY_EXTENSION',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    liveProbeStatus: 'NOT_DEPLOYED_IN_PRODUCTION',
    method: 'POST',
    path: '/company/roster',
    authoritativePath: null,
    module: 'C04',
    authRequired: true,
    authorizedAccounts: ['COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },

  // C05 / C06 / C08 / C09 Applications & Draft Lifecycle
  APP_LIST: {
    operationId: 'OW_CIT_APP_001',
    authoritativeRef: 'A16-APP-LIST',
    ledgerOperationId: 'A16',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'GET',
    path: '/cases',
    authoritativePath: null,
    module: 'C05',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  APP_GET_DETAIL: {
    operationId: 'OW_CIT_APP_002',
    authoritativeRef: 'A17-CASE-VIEW-MIRROR',
    ledgerOperationId: 'A17',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'GET',
    path: '/cases/:applicationId',
    authoritativePath: null,
    module: 'C12',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  APP_CREATE_DRAFT: {
    operationId: 'OW_CIT_APP_003',
    authoritativeRef: 'A01-CREATE-INTAKE-CASE',
    ledgerOperationId: 'A01',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'POST',
    path: '/cases',
    authoritativePath: null,
    module: 'C08',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  APP_SAVE_DRAFT: {
    operationId: 'OW_CIT_APP_004',
    authoritativeRef: 'A02-SAVE-INTAKE-DRAFT',
    ledgerOperationId: 'A02',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'PUT',
    path: '/cases/:applicationId/draft',
    authoritativePath: null,
    module: 'C08',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: true,
  },
  APP_CANCEL_DRAFT: {
    operationId: 'OW_CIT_APP_005',
    authoritativeRef: 'A03-CANCEL-INTAKE-CASE',
    ledgerOperationId: 'A03',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'POST',
    path: '/cases/:applicationId/cancel',
    authoritativePath: null,
    module: 'C08',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },
  APP_SUBMIT: {
    operationId: 'OW_CIT_APP_006',
    authoritativeRef: 'A08-FINALIZE-INTAKE-SUBMIT',
    ledgerOperationId: 'A08',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'POST',
    path: '/cases/:applicationId/finalize',
    authoritativePath: null,
    module: 'C09',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },

  // C07 Documents (3-step A04 stage -> binary PUT -> A05 attach; A06 unlink; A50 grant -> A71 authorized binary fetch)
  DOC_UPLOAD: {
    operationId: 'OW_CIT_DOC_001',
    authoritativeRef: 'A04-A05-STAGE-ATTACH-DOCUMENT',
    ledgerOperationId: 'A04/A05',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'SQL_PARTIAL_NOT_RELEASED',
    liveProbeStatus: 'NOT_DEPLOYED_IN_PRODUCTION',
    method: 'POST',
    path: '/uploads/stage',
    authoritativePath: null,
    module: 'C07',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
    lifecyclePaths: {
      stage: '/uploads/stage',
      bytes: '/uploads/:stageId/bytes',
      attach: '/uploads/:stageId/attach',
    },
  },
  DOC_REMOVE: {
    operationId: 'OW_CIT_DOC_002',
    authoritativeRef: 'A06-UNLINK-INTAKE-DOCUMENT',
    ledgerOperationId: 'A06',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'DELETE',
    path: '/uploads/:documentId',
    authoritativePath: null,
    module: 'C07',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: true,
    lifecyclePaths: {
      unlink: '/uploads/:documentId',
    },
  },
  DOC_GET_AUTHORIZED_PREVIEW: {
    operationId: 'OW_CIT_DOC_003',
    authoritativeRef: 'A50-A71-AUTHORIZED-FILE-PREVIEW',
    ledgerOperationId: 'A50/A71',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'POST',
    path: '/files/:fileId/grant',
    authoritativePath: null,
    module: 'C07',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
    lifecyclePaths: {
      grant: '/files/:fileId/grant',
      fetchBytes: '/files/grants/:grantToken',
    },
  },

  // C10 Simulated Payments (BDT 1,000 + BDT 100 synthetic tax = BDT 1,100)
  PAY_CREATE_ORDER: {
    operationId: 'OW_CIT_PAY_001',
    authoritativeRef: 'A09-A10-PAYMENT-ORDER',
    ledgerOperationId: 'A09/A10',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'POST',
    path: '/cases/:applicationId/payment-orders',
    authoritativePath: null,
    module: 'C10',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS', 'SIMULATE_PAYMENT'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  PAY_EXECUTE_SIMULATED: {
    operationId: 'OW_CIT_PAY_002',
    authoritativeRef: 'A11-A13-PAYMENT-SIMULATE',
    ledgerOperationId: 'A11/A12/A13',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'POST',
    path: '/payments/:paymentId/simulate',
    authoritativePath: null,
    module: 'C10',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS', 'SIMULATE_PAYMENT'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  PAY_GET_RECEIPT: {
    operationId: 'OW_CIT_PAY_003',
    authoritativeRef: 'A14-PAYMENT-RECEIPT',
    ledgerOperationId: 'A14',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'GET',
    path: '/cases/:applicationId/receipt',
    authoritativePath: null,
    module: 'C10',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C13 Evidence Requests & Reopened Corrections
  EVIDENCE_SUBMIT_RESPONSE: {
    operationId: 'OW_CIT_EVD_001',
    authoritativeRef: 'A26-A28-A70-EVIDENCE-RESPOND',
    ledgerOperationId: 'A26/A27/A28/A70',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'POST',
    path: '/cases/:applicationId/evidence-requests/:requestId/respond',
    authoritativePath: null,
    module: 'C13',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS', 'RESPOND_EVIDENCE'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },
  CORRECTION_SUBMIT_REOPENED: {
    operationId: 'OW_CIT_EVD_002',
    authoritativeRef: 'A56-A57-REOPENED-CORRECTION',
    ledgerOperationId: 'A56/A57',
    contractGroup: 'OW13',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'SQL_PARTIAL_NOT_RELEASED',
    liveProbeStatus: 'NOT_DEPLOYED_IN_PRODUCTION',
    method: 'POST',
    path: '/cases/:applicationId/corrections/resubmit',
    authoritativePath: null,
    module: 'C13',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS', 'RESPOND_EVIDENCE'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },

  // C14 Verification Reports
  REPORT_LIST: {
    operationId: 'OW_CIT_RPT_001',
    authoritativeRef: 'A46-A80-REPORT-LIST',
    ledgerOperationId: 'A46/A80',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'GET',
    path: '/reports',
    authoritativePath: null,
    module: 'C14',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS', 'VIEW_VERIFICATION_REPORTS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  REPORT_GET_AUTHORIZED_VIEW: {
    operationId: 'OW_CIT_RPT_002',
    authoritativeRef: 'A50-A71-A86-REPORT-VIEW',
    ledgerOperationId: 'A50/A71/A86',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'GET',
    path: '/reports/:reportId',
    authoritativePath: null,
    module: 'C14',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS', 'VIEW_VERIFICATION_REPORTS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C15 Notifications
  NOTIF_LIST: {
    operationId: 'OW_CIT_NTF_001',
    authoritativeRef: 'A65-NOTICE-LIST',
    ledgerOperationId: 'A65',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'GET',
    path: '/me/notices',
    authoritativePath: null,
    module: 'C15',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  NOTIF_MARK_READ: {
    operationId: 'OW_CIT_NTF_002',
    authoritativeRef: 'A66-NOTICE-MARK-READ',
    ledgerOperationId: 'A66',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'POST',
    path: '/me/notices/:notificationId/read',
    authoritativePath: null,
    module: 'C15',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  NOTIF_MARK_ALL_READ: {
    operationId: 'OW_CIT_NTF_003',
    authoritativeRef: 'A65-A66-NOTICE-MARK-ALL-READ-COMPOSITE',
    lifecyclePaths: { list: '/me/notices', read: '/me/notices/:notificationId/read' },
    ledgerOperationId: 'A66',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'POST',
    path: '/me/notices/:notificationId/read',
    authoritativePath: null,
    module: 'C15',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },

  // C16 Profile & Account Settings
  PROFILE_UPDATE: {
    operationId: 'OW_CIT_PRF_001',
    authoritativeRef: 'A20-PROFILE-PREFERENCES',
    ledgerOperationId: 'A20',
    contractGroup: 'A01-A86',
    transport: 'EDGE_HTTP',
    authMechanism: 'BEARER_JWT_AND_APIKEY',
    handoffStatus: 'CANDIDATE_V15_RESTRICTED',
    liveProbeStatus: 'AUTH_GATE_VERIFIED_CANDIDATE_V15',
    method: 'PATCH',
    path: '/me/preferences',
    authoritativePath: null,
    module: 'C16',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiredPermissions: ['CITIZEN_PORTAL_ACCESS'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
    lifecyclePaths: { readPreferences: '/me/preferences' },
  },
} as const satisfies Record<string, ApiOperationContract>;

export type CitizenOperationKey = keyof typeof CITIZEN_API_OPERATIONS;

export function getOperationContract(key: CitizenOperationKey): ApiOperationContract {
  return CITIZEN_API_OPERATIONS[key];
}

export interface BackendDependencyGap {
  readonly operationId: string;
  readonly authoritativeRef: string;
  readonly ledgerOperationId: string;
  readonly contractGroup: ContractGroup;
  readonly transport: ApiTransportKind;
  readonly handoffStatus: HandoffReconciliationStatus;
  readonly liveProbeStatus: LiveHostedProbeStatus;
  readonly method: HttpMethod;
  readonly path: string;
  readonly expectedContract: string;
  readonly observedFailure: string;
  readonly reason: string;
  readonly requiredBackendAction: string;
}

function describeObservedFailure(contract: ApiOperationContract): string {
  if (contract.handoffStatus === 'CONTRACT_MISMATCH_IN_CANDIDATE') {
    return 'Live probe 2026-12-13: production owbd-api returns HTTP 404 NOT_FOUND; owbd-api-candidate v15 POST /activation/recovery returns 401 UNAUTHENTICATED (Rev08 authenticated caseId helper mismatch vs approved public clientRef + requestKey contract).';
  }
  switch (contract.liveProbeStatus) {
    case 'VERIFIED_PUBLIC_VALIDATION_V3':
      return 'Live probe 2026-12-13: production owbd-api returns HTTP 404 NOT_FOUND; owbd-api-acceptance v3 returns 200 OK for EN/BN (contractVersion 1.1) and 422 VALIDATION_FAILED for SR locale (backend SR content support pending).';
    case 'FORBIDDEN_ON_ACCEPTANCE_V3':
      return 'Live probe 2026-12-13: production owbd-api returns HTTP 404 NOT_FOUND; owbd-api-acceptance v3 GET /reference/options returns HTTP 403 FORBIDDEN (contractVersion 1.1) — route is not publicly readable.';
    case 'SUPABASE_AUTH_GATEWAY_ACTIVE':
      return 'Live probe 2026-12-13: /auth/v1/* active on kxnwyeqyutuedowmrjll.supabase.co (401 without publishable apikey), but 0 active managed Citizen Auth users/sessions and no VITE_SUPABASE_ANON_KEY handed off.';
    case 'AUTH_GATE_VERIFIED_CANDIDATE_V15':
      return 'Live probe 2026-12-13: production owbd-api returns HTTP 404 NOT_FOUND; non-production owbd-api-candidate v15 returns 401 UNAUTHENTICATED (ACAO *, ACAH authorization,apikey,content-type,x-client-info,x-owbd-context).';
    default:
      return 'Live probe 2026-12-13: production owbd-api returns HTTP 404 NOT_FOUND; operation not released on hosted production endpoint.';
  }
}

function describeLedgerReason(contract: ApiOperationContract): string {
  switch (contract.handoffStatus) {
    case 'PUBLIC_VALIDATION_V3_ONLY':
      return `Ledger Rev13 + Live Probe (kxnwyeqyutuedowmrjll): ${contract.ledgerOperationId} (${contract.method} ${contract.path}) is live on public validation owbd-api-acceptance v3, NOT on production owbd-api (HTTP 404).`;
    case 'CONTRACT_MISMATCH_IN_CANDIDATE':
      return `Ledger Rev13: ${contract.ledgerOperationId} in owbd-api-candidate v15 has a contract mismatch vs frozen V1.2 (public clientRef + requestKey + verified delivery still pending).`;
    case 'SQL_PARTIAL_NOT_RELEASED':
      return `Ledger Rev13: ${contract.ledgerOperationId} lacks full hosted route acceptance or positive Storage/correction lineage verification; production owbd-api not released (HTTP 404).`;
    case 'MANAGED_AUTH_PROVIDER':
      return `Ledger Rev13 + Live Probe: ${contract.ledgerOperationId} (${contract.method} ${contract.path}) uses Supabase Managed Auth (/auth/v1/*); requires publishable VITE_SUPABASE_ANON_KEY and provisioned active Citizen Auth users (0 active sessions in Rev13).`;
    default:
      return `Ledger Rev13 + Live Probe: ${contract.ledgerOperationId} is declared on restricted non-production owbd-api-candidate v15 (0/86 production acceptance); production owbd-api returns HTTP 404 NOT_FOUND.`;
  }
}

export const ALL_BACKEND_HANDOFF_GAPS: readonly BackendDependencyGap[] = Object.values(
  CITIZEN_API_OPERATIONS
).map((contract) => ({
  operationId: contract.operationId,
  authoritativeRef: contract.authoritativeRef,
  ledgerOperationId: contract.ledgerOperationId,
  contractGroup: contract.contractGroup,
  transport: contract.transport,
  handoffStatus: contract.handoffStatus,
  liveProbeStatus: contract.liveProbeStatus,
  method: contract.method,
  path: contract.path,
  expectedContract: `${contract.authoritativeRef} (${contract.contractGroup} / ${contract.ledgerOperationId} / ${contract.transport}) — ${contract.method} ${contract.path}`,
  observedFailure: describeObservedFailure(contract),
  reason: describeLedgerReason(contract),
  requiredBackendAction:
    contract.transport === 'SUPABASE_MANAGED_AUTH'
      ? `Provision active Individual/Company managed Auth accounts on kxnwyeqyutuedowmrjll, enable A78 access projection on production owbd-api, and supply VITE_SUPABASE_URL + publishable VITE_SUPABASE_ANON_KEY.`
      : contract.authRequired
        ? `Deploy production owbd-api on kxnwyeqyutuedowmrjll with verified managed Auth JWT Bearer + apikey headers, CORS headers (authorization, apikey, content-type, x-client-info, x-owbd-context), and supply VITE_API_BASE_URL.`
        : `Deploy production owbd-api on kxnwyeqyutuedowmrjll with verified route/payload envelope${contract.requiresIdempotency ? ', idempotency requestKey' : ''}, CORS allowlist, and supply VITE_API_BASE_URL.`,
}));

export const B01_BACKEND_HANDOFF_GAPS: readonly BackendDependencyGap[] =
  ALL_BACKEND_HANDOFF_GAPS.filter(
    (gap) =>
      gap.operationId.startsWith('OW_CIT_AUTH_') || gap.operationId.startsWith('OW_CIT_CLAIM_')
  );
