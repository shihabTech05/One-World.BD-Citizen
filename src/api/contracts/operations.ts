import type { AccountType } from './types';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiOperationContract {
  readonly operationId: string;
  readonly method: HttpMethod;
  readonly path: string;
  readonly module: string;
  readonly authorizedAccounts: readonly ('PUBLIC' | AccountType)[];
  readonly requiresIdempotency: boolean;
  readonly requiresRevisionCheck: boolean;
}

/**
 * Citizen-applicable subset of the 94 R3 design operation contracts.
 * Admin-only, internal worker, and service-only operations are explicitly excluded.
 */
export const CITIZEN_API_OPERATIONS = {
  // C01 / C17 Public & Reference Data
  PUBLIC_GET_WELLBEING_CONTENT: {
    operationId: 'OW_CIT_PUBLIC_001',
    method: 'GET',
    path: '/api/v1/public/wellbeing',
    module: 'C17',
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  REF_GET_DATASETS: {
    operationId: 'OW_CIT_REF_001',
    method: 'GET',
    path: '/api/v1/reference/datasets',
    module: 'C06',
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C02 Managed Authentication & C11 Activation/Claim
  AUTH_LOGIN: {
    operationId: 'OW_CIT_AUTH_001',
    method: 'POST',
    path: '/api/v1/auth/login',
    module: 'C02',
    authorizedAccounts: ['PUBLIC'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_REGISTER: {
    operationId: 'OW_CIT_AUTH_002',
    method: 'POST',
    path: '/api/v1/auth/register',
    module: 'C02',
    authorizedAccounts: ['PUBLIC'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  AUTH_VERIFY_CONTACT: {
    operationId: 'OW_CIT_AUTH_003',
    method: 'POST',
    path: '/api/v1/auth/verify-contact',
    module: 'C02',
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_REQUEST_RECOVERY: {
    operationId: 'OW_CIT_AUTH_004',
    method: 'POST',
    path: '/api/v1/auth/recovery/request',
    module: 'C02',
    authorizedAccounts: ['PUBLIC'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_GET_SESSION: {
    operationId: 'OW_CIT_AUTH_005',
    method: 'GET',
    path: '/api/v1/auth/session',
    module: 'C02',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_LOGOUT: {
    operationId: 'OW_CIT_AUTH_006',
    method: 'POST',
    path: '/api/v1/auth/logout',
    module: 'C02',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  AUTH_CLAIM_AND_ACTIVATE: {
    operationId: 'OW_CIT_CLAIM_001',
    method: 'POST',
    path: '/api/v1/auth/citizen-claim/activate',
    module: 'C11',
    authorizedAccounts: ['PUBLIC', 'INDIVIDUAL'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },

  // C03 / C04 Dashboards & Company Roster
  DASHBOARD_GET_SUMMARY: {
    operationId: 'OW_CIT_DASH_001',
    method: 'GET',
    path: '/api/v1/dashboard/summary',
    module: 'C03',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  COMPANY_LIST_ROSTER: {
    operationId: 'OW_CIT_COMP_001',
    method: 'GET',
    path: '/api/v1/company/roster',
    module: 'C04',
    authorizedAccounts: ['COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  COMPANY_ADD_ROSTER_CITIZEN: {
    operationId: 'OW_CIT_COMP_002',
    method: 'POST',
    path: '/api/v1/company/roster',
    module: 'C04',
    authorizedAccounts: ['COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },

  // C05 / C06 / C08 / C09 Applications & Draft Lifecycle
  APP_LIST: {
    operationId: 'OW_CIT_APP_001',
    method: 'GET',
    path: '/api/v1/applications',
    module: 'C05',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  APP_GET_DETAIL: {
    operationId: 'OW_CIT_APP_002',
    method: 'GET',
    path: '/api/v1/applications/:applicationId',
    module: 'C12',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  APP_CREATE_DRAFT: {
    operationId: 'OW_CIT_APP_003',
    method: 'POST',
    path: '/api/v1/applications/drafts',
    module: 'C08',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  APP_SAVE_DRAFT: {
    operationId: 'OW_CIT_APP_004',
    method: 'PUT',
    path: '/api/v1/applications/:applicationId/draft',
    module: 'C08',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: true,
  },
  APP_CANCEL_DRAFT: {
    operationId: 'OW_CIT_APP_005',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/cancel',
    module: 'C08',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },
  APP_SUBMIT: {
    operationId: 'OW_CIT_APP_006',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/submit',
    module: 'C09',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },

  // C07 Documents
  DOC_UPLOAD: {
    operationId: 'OW_CIT_DOC_001',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/documents/:slotCode',
    module: 'C07',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },
  DOC_REMOVE: {
    operationId: 'OW_CIT_DOC_002',
    method: 'DELETE',
    path: '/api/v1/applications/:applicationId/documents/:documentId',
    module: 'C07',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: true,
  },
  DOC_GET_AUTHORIZED_PREVIEW: {
    operationId: 'OW_CIT_DOC_003',
    method: 'GET',
    path: '/api/v1/applications/:applicationId/documents/:documentId/preview',
    module: 'C07',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C10 Simulated Payments
  PAY_CREATE_ORDER: {
    operationId: 'OW_CIT_PAY_001',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/payment-orders',
    module: 'C10',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  PAY_EXECUTE_SIMULATED: {
    operationId: 'OW_CIT_PAY_002',
    method: 'POST',
    path: '/api/v1/payments/:paymentId/simulate',
    module: 'C10',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: false,
  },
  PAY_GET_RECEIPT: {
    operationId: 'OW_CIT_PAY_003',
    method: 'GET',
    path: '/api/v1/applications/:applicationId/receipt',
    module: 'C10',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C13 Evidence Requests & Corrections
  EVIDENCE_SUBMIT_RESPONSE: {
    operationId: 'OW_CIT_EVD_001',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/evidence-requests/:requestId/respond',
    module: 'C13',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },
  CORRECTION_SUBMIT_REOPENED: {
    operationId: 'OW_CIT_EVD_002',
    method: 'POST',
    path: '/api/v1/applications/:applicationId/corrections/resubmit',
    module: 'C13',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: true,
    requiresRevisionCheck: true,
  },

  // C14 Verification Reports
  REPORT_LIST: {
    operationId: 'OW_CIT_RPT_001',
    method: 'GET',
    path: '/api/v1/reports',
    module: 'C14',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  REPORT_GET_AUTHORIZED_VIEW: {
    operationId: 'OW_CIT_RPT_002',
    method: 'GET',
    path: '/api/v1/reports/:reportId',
    module: 'C14',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C15 Notifications
  NOTIF_LIST: {
    operationId: 'OW_CIT_NTF_001',
    method: 'GET',
    path: '/api/v1/notifications',
    module: 'C15',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  NOTIF_MARK_READ: {
    operationId: 'OW_CIT_NTF_002',
    method: 'PATCH',
    path: '/api/v1/notifications/:notificationId/read',
    module: 'C15',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
  NOTIF_MARK_ALL_READ: {
    operationId: 'OW_CIT_NTF_003',
    method: 'POST',
    path: '/api/v1/notifications/read-all',
    module: 'C15',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },

  // C16 Profile & Account Settings
  PROFILE_UPDATE: {
    operationId: 'OW_CIT_PRF_001',
    method: 'PATCH',
    path: '/api/v1/profile',
    module: 'C16',
    authorizedAccounts: ['INDIVIDUAL', 'COMPANY'],
    requiresIdempotency: false,
    requiresRevisionCheck: false,
  },
} as const satisfies Record<string, ApiOperationContract>;

export type CitizenOperationKey = keyof typeof CITIZEN_API_OPERATIONS;
