import type { AccountType } from './types';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type ContractGroup = 'A01-A86' | 'OW13';

export type HandoffReconciliationStatus =
  | 'RECONCILED_FRONTEND_CONTRACT'
  | 'PENDING_BACKEND_HANDOFF';

export interface ApiOperationContract {
  readonly operationId: string;
  readonly authoritativeRef: string;
  readonly contractGroup: ContractGroup;
  readonly handoffStatus: HandoffReconciliationStatus;
  readonly method: HttpMethod;
  readonly path: string;
  readonly module: string;
  readonly authRequired: boolean;
  readonly authorizedAccounts: readonly ('PUBLIC' | AccountType)[];
  readonly requiresIdempotency: boolean;
  readonly requiresRevisionCheck: boolean;
}

/**
 * Centralized Citizen-applicable operation registry reconciled against R3 / A01–A86 + OW13 contracts.
 * Admin-only, internal worker, and service-only operations are excluded.
 */
export const CITIZEN_API_OPERATIONS = {
  // C01 / C17 Public & Reference Data
  PUBLIC_GET_WELLBEING_CONTENT: {
    operationId: 'OW_CIT_PUBLIC_001',
    authoritativeRef: 'R3-PUBLIC-WELLBEING',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/public/wellbeing',
    module: 'C17',
    authRequired: false,
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  REF_GET_DATASETS: {
    operationId: 'OW_CIT_REF_001',
    authoritativeRef: 'R3-REF-DATASETS',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/reference/datasets',
    module: 'C06',
    authRequired: false,
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C02 Managed Authentication & C11 Activation/Claim
  AUTH_LOGIN: {
    operationId: 'OW_CIT_AUTH_001',
    authoritativeRef: 'R3-B01-LOGIN',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/auth/login',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_REGISTER: {
    operationId: 'OW_CIT_AUTH_002',
    authoritativeRef: 'R3-B01-REGISTER',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/auth/register',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  AUTH_VERIFY_CONTACT: {
    operationId: 'OW_CIT_AUTH_003',
    authoritativeRef: 'R3-B01-VERIFY-CONTACT',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/auth/verify-contact',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_REQUEST_RECOVERY: {
    operationId: 'OW_CIT_AUTH_004',
    authoritativeRef: 'R3-B01-RECOVERY-REQUEST',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/auth/recovery/request',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_GET_SESSION: {
    operationId: 'OW_CIT_AUTH_005',
    authoritativeRef: 'R3-B01-SESSION-RESTORE',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/auth/session',
    module: 'C02',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_LOGOUT: {
    operationId: 'OW_CIT_AUTH_006',
    authoritativeRef: 'R3-B01-LOGOUT',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/auth/logout',
    module: 'C02',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_CONFIRM_RECOVERY: {
    operationId: 'OW_CIT_AUTH_007',
    authoritativeRef: 'R3-B01-RECOVERY-CONFIRM',
    contractGroup: 'OW13',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/auth/recovery/confirm',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  AUTH_RESEND_VERIFICATION: {
    operationId: 'OW_CIT_AUTH_008',
    authoritativeRef: 'R3-B01-VERIFY-RESEND',
    contractGroup: 'OW13',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/auth/verify-contact/resend',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  AUTH_REFRESH_SESSION: {
    operationId: 'OW_CIT_AUTH_009',
    authoritativeRef: 'R3-B01-SESSION-REFRESH',
    contractGroup: 'OW13',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/auth/session/refresh',
    module: 'C02',
    authRequired: false,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_CLAIM_AND_ACTIVATE: {
    operationId: 'OW_CIT_CLAIM_001',
    authoritativeRef: 'R3-C11-CITIZEN-CLAIM',
    contractGroup: 'OW13',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/auth/citizen-claim/activate',
    module: 'C11',
    authRequired: false,
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },

  // C03 / C04 Dashboards & Company Roster
  DASHBOARD_GET_SUMMARY: {
    operationId: 'OW_CIT_DASH_001',
    authoritativeRef: 'R3-DASHBOARD-SUMMARY',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/dashboard/summary',
    module: 'C03',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  COMPANY_LIST_ROSTER: {
    operationId: 'OW_CIT_COMP_001',
    authoritativeRef: 'R3-COMPANY-ROSTER-LIST',
    contractGroup: 'OW13',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/company/roster',
    module: 'C04',
    authRequired: true,
    authorizedAccounts: ['COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  COMPANY_ADD_ROSTER_CITIZEN: {
    operationId: 'OW_CIT_COMP_002',
    authoritativeRef: 'R3-COMPANY-ROSTER-ADD',
    contractGroup: 'OW13',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/company/roster',
    module: 'C04',
    authRequired: true,
    authorizedAccounts: ['COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },

  // C05 / C06 / C08 / C09 Applications & Draft Lifecycle
  APP_LIST: {
    operationId: 'OW_CIT_APP_001',
    authoritativeRef: 'R3-APP-LIST',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/applications',
    module: 'C05',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  APP_GET_DETAIL: {
    operationId: 'OW_CIT_APP_002',
    authoritativeRef: 'R3-APP-DETAIL',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/applications/:applicationId',
    module: 'C12',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  APP_CREATE_DRAFT: {
    operationId: 'OW_CIT_APP_003',
    authoritativeRef: 'R3-APP-DRAFT-CREATE',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/applications/drafts',
    module: 'C08',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  APP_SAVE_DRAFT: {
    operationId: 'OW_CIT_APP_004',
    authoritativeRef: 'R3-APP-DRAFT-SAVE',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'PUT',
    path: '/api/v1/applications/:applicationId/draft',
    module: 'C08',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: true,
  },
  APP_CANCEL_DRAFT: {
    operationId: 'OW_CIT_APP_005',
    authoritativeRef: 'R3-APP-DRAFT-CANCEL',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/cancel',
    module: 'C08',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },
  APP_SUBMIT: {
    operationId: 'OW_CIT_APP_006',
    authoritativeRef: 'R3-APP-SUBMIT',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/submit',
    module: 'C09',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },

  // C07 Documents
  DOC_UPLOAD: {
    operationId: 'OW_CIT_DOC_001',
    authoritativeRef: 'R3-DOC-UPLOAD',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/documents/:slotCode',
    module: 'C07',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },
  DOC_REMOVE: {
    operationId: 'OW_CIT_DOC_002',
    authoritativeRef: 'R3-DOC-REMOVE',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'DELETE',
    path: '/api/v1/applications/:applicationId/documents/:documentId',
    module: 'C07',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: true,
  },
  DOC_GET_AUTHORIZED_PREVIEW: {
    operationId: 'OW_CIT_DOC_003',
    authoritativeRef: 'R3-DOC-PREVIEW',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/applications/:applicationId/documents/:documentId/preview',
    module: 'C07',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C10 Simulated Payments
  PAY_CREATE_ORDER: {
    operationId: 'OW_CIT_PAY_001',
    authoritativeRef: 'R3-PAYMENT-CREATE',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/payment-orders',
    module: 'C10',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  PAY_EXECUTE_SIMULATED: {
    operationId: 'OW_CIT_PAY_002',
    authoritativeRef: 'R3-PAYMENT-SIMULATE',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/payments/:paymentId/simulate',
    module: 'C10',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  PAY_GET_RECEIPT: {
    operationId: 'OW_CIT_PAY_003',
    authoritativeRef: 'R3-PAYMENT-RECEIPT',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/applications/:applicationId/receipt',
    module: 'C10',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C13 Evidence Requests & Corrections
  EVIDENCE_SUBMIT_RESPONSE: {
    operationId: 'OW_CIT_EVD_001',
    authoritativeRef: 'R3-EVIDENCE-RESPOND',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/evidence-requests/:requestId/respond',
    module: 'C13',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },
  CORRECTION_SUBMIT_REOPENED: {
    operationId: 'OW_CIT_EVD_002',
    authoritativeRef: 'R3-CORRECTION-RESUBMIT',
    contractGroup: 'OW13',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/corrections/resubmit',
    module: 'C13',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },

  // C14 Verification Reports
  REPORT_LIST: {
    operationId: 'OW_CIT_RPT_001',
    authoritativeRef: 'R3-REPORT-LIST',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/reports',
    module: 'C14',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  REPORT_GET_AUTHORIZED_VIEW: {
    operationId: 'OW_CIT_RPT_002',
    authoritativeRef: 'R3-REPORT-VIEW',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/reports/:reportId',
    module: 'C14',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C15 Notifications
  NOTIF_LIST: {
    operationId: 'OW_CIT_NTF_001',
    authoritativeRef: 'R3-NOTIF-LIST',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'GET',
    path: '/api/v1/notifications',
    module: 'C15',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  NOTIF_MARK_READ: {
    operationId: 'OW_CIT_NTF_002',
    authoritativeRef: 'R3-NOTIF-READ',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'PATCH',
    path: '/api/v1/notifications/:notificationId/read',
    module: 'C15',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  NOTIF_MARK_ALL_READ: {
    operationId: 'OW_CIT_NTF_003',
    authoritativeRef: 'R3-NOTIF-READ-ALL',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'POST',
    path: '/api/v1/notifications/read-all',
    module: 'C15',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C16 Profile & Account Settings
  PROFILE_UPDATE: {
    operationId: 'OW_CIT_PRF_001',
    authoritativeRef: 'R3-PROFILE-UPDATE',
    contractGroup: 'A01-A86',
    handoffStatus: 'PENDING_BACKEND_HANDOFF',
    method: 'PATCH',
    path: '/api/v1/profile',
    module: 'C16',
    authRequired: true,
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
} as const satisfies Record<string, ApiOperationContract>;

export type CitizenOperationKey = keyof typeof CITIZEN_API_OPERATIONS;

export function getOperationContract(key: CitizenOperationKey): ApiOperationContract {
  return CITIZEN_API_OPERATIONS[key];
}

export interface BackendDependencyGap {
  readonly operationId: string;
  readonly authoritativeRef: string;
  readonly contractGroup: ContractGroup;
  readonly method: HttpMethod;
  readonly path: string;
  readonly expectedContract: string;
  readonly reason: string;
  readonly requiredBackendAction: string;
}

const DEFAULT_HANDOFF_REASON =
  'Authoritative backend API handoff specification and live VITE_API_BASE_URL are not provisioned in this frontend workspace.';

export const ALL_BACKEND_HANDOFF_GAPS: readonly BackendDependencyGap[] = Object.values(
  CITIZEN_API_OPERATIONS
).map((contract) => ({
  operationId: contract.operationId,
  authoritativeRef: contract.authoritativeRef,
  contractGroup: contract.contractGroup,
  method: contract.method,
  path: contract.path,
  expectedContract: `${contract.authoritativeRef} (${contract.contractGroup}) — ${contract.method} ${contract.path}`,
  reason: DEFAULT_HANDOFF_REASON,
  requiredBackendAction: contract.authRequired
    ? `Verify exact route/method, managed session cookie/JWT Bearer auth, CORS headers (X-Operation-Id, X-Authoritative-Ref${contract.requiresIdempotency ? ', X-Idempotency-Key' : ''}${contract.requiresRevisionCheck ? ', If-Match' : ''}), and supply VITE_API_BASE_URL.`
    : `Verify exact route/method, payload/error envelope${contract.requiresIdempotency ? ', X-Idempotency-Key idempotency' : ''}, CORS allowlist, and supply VITE_API_BASE_URL.`,
}));

export const B01_BACKEND_HANDOFF_GAPS: readonly BackendDependencyGap[] =
  ALL_BACKEND_HANDOFF_GAPS.filter(
    (gap) =>
      gap.operationId.startsWith('OW_CIT_AUTH_') || gap.operationId.startsWith('OW_CIT_CLAIM_')
  );
