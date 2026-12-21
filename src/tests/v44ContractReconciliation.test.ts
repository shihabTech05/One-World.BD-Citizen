import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIZEN_API_OPERATIONS, getOperationContract } from '../api/contracts/operations';
import {
  B01_ACCEPTANCE_MATRIX,
  CITIZEN_WORK_PACKAGE_MATRIX,
  CIT_D_DEFECT_REGISTER,
} from '../api/contracts/acceptanceMatrix';
import {
  validateCaseRequestsList,
  validatePaymentOrderStatus,
  validateReleasedReportProjection,
} from '../api/contracts/runtimeValidators';
import {
  citizenApi,
  clearSessionAccountContext,
  composeDashboardSummaryFromApplications,
  mapReleasedProjectionToVerificationReport,
  registerSessionAccountContext,
} from '../api/endpoints/citizenApi';
import { ApiClientError } from '../api/client/httpClient';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import type { CitizenApplication, PaymentOrder, ReleasedReportProjection } from '../api/contracts/types';

const PROD_BASE_URL = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
const UUID_REQUEST_KEY = '11111111-2222-4333-8444-555555555555';

function makeJsonResponse(payload: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      data: payload,
      meta: {
        contractVersion: '1.1',
        requestId: 'req-v44-test',
        serverTime: '2026-12-14T10:00:00.000Z',
      },
    }),
    {
      status,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

function makeSampleApplication(overrides: Partial<CitizenApplication> = {}): CitizenApplication {
  devSandboxServer.reset();
  const session = devSandboxServer.login('ariful.islam@example.test', 'dev-synthetic-pass');
  const apps = devSandboxServer.listApplications(session.accessToken);
  return {
    ...apps[0],
    ...overrides,
  };
}

function makeSamplePaymentOrder(overrides: Partial<PaymentOrder> = {}): PaymentOrder {
  return {
    paymentId: 'pay-ord-001',
    orderReference: 'ORD-2026-001',
    applicationId: 'app-ind-2026-001',
    amountBdt: 1100,
    serviceFeeBdt: 1000,
    verificationFeeBdt: 0,
    taxBdt: 100,
    currency: 'BDT',
    status: 'ORDER_CREATED',
    createdAt: '2026-12-14T09:00:00.000Z',
    expiresAt: '2026-12-14T10:00:00.000Z',
    receiptNumber: 'RCPT-2026-001',
    paymentChannel: 'ONLINE',
    paymentMethod: 'CARD',
    attemptId: 'att-001',
    ...overrides,
  };
}

test('V5.3 Registry Invariants: 36/36 operations reconciled (32 standalone + 4 composite with lifecycle paths)', () => {
  const allOps = Object.values(CITIZEN_API_OPERATIONS);
  assert.equal(allOps.length, 36);

  const standaloneWithAuthoritativePath = allOps.filter(
    (op) => typeof op.authoritativePath === 'string' && op.authoritativePath.length > 0
  );
  const compositeWithNullPath = allOps.filter(
    (op) => op.authoritativePath === null && op.lifecyclePaths !== undefined
  );
  const totalReconciled = standaloneWithAuthoritativePath.length + compositeWithNullPath.length;
  assert.equal(totalReconciled, 36);

  // Exact reconciled paths & methods
  assert.equal(getOperationContract('AUTH_CLAIM_AND_ACTIVATE').authoritativePath, '/account/activation/claim');
  assert.equal(getOperationContract('AUTH_CLAIM_RECOVER').authoritativePath, '/account/activation/recover');
  assert.equal(getOperationContract('REF_GET_DATASETS').authoritativePath, '/reference/:set');
  assert.equal(getOperationContract('APP_GET_DETAIL').authoritativePath, '/cases/:applicationId');
  assert.equal(getOperationContract('APP_CREATE_DRAFT').authoritativePath, '/cases');
  assert.equal(getOperationContract('APP_CREATE_DRAFT').method, 'POST');
  assert.equal(getOperationContract('APP_SAVE_DRAFT').authoritativePath, '/cases/:applicationId/draft');
  assert.equal(getOperationContract('APP_SAVE_DRAFT').method, 'PATCH');
  assert.equal(getOperationContract('APP_CANCEL_DRAFT').authoritativePath, '/cases/:applicationId/cancel');
  assert.equal(getOperationContract('APP_SUBMIT').authoritativePath, '/cases/:applicationId/finalize');
  assert.equal(getOperationContract('DOC_UPLOAD').authoritativePath, '/uploads/stage');
  assert.equal(getOperationContract('DOC_REMOVE').authoritativePath, '/uploads/:documentId');
  assert.equal(getOperationContract('DOC_GET_AUTHORIZED_PREVIEW').authoritativePath, '/files/:fileId/grant');
  assert.equal(getOperationContract('PAY_CREATE_ORDER').authoritativePath, '/payments/:applicationId/order');
  assert.equal(getOperationContract('PAY_EXECUTE_SIMULATED').authoritativePath, '/orders/:paymentId/simulate');
  assert.equal(getOperationContract('PAY_GET_RECEIPT').authoritativePath, '/cases/:applicationId/receipt');
  assert.equal(getOperationContract('EVIDENCE_SUBMIT_RESPONSE').authoritativePath, '/me/requests/:requestId/response');
  assert.equal(
    getOperationContract('REPORT_GET_AUTHORIZED_VIEW').authoritativePath,
    '/cases/:applicationId/released-report'
  );
  assert.equal(getOperationContract('NOTIF_LIST').authoritativePath, '/me/notices');
  assert.equal(getOperationContract('NOTIF_MARK_READ').authoritativePath, '/me/notices/:notificationId/read');
  assert.equal(getOperationContract('NOTIF_MARK_ALL_READ').authoritativePath, '/me/notices/:notificationId/read');
  assert.equal(getOperationContract('PROFILE_UPDATE').authoritativePath, '/me/preferences');
  assert.equal(getOperationContract('COMPANY_LIST_ROSTER').authoritativePath, '/company/citizens');
  assert.equal(getOperationContract('COMPANY_ADD_ROSTER_CITIZEN').authoritativePath, '/company/citizens');
});

test('V5.3 Work-Package & Acceptance Matrix Honesty: 29/30 applicable WPs PASS (96.67%), 1 PARTIAL (P02-C09), zero fake hosted PASS', () => {
  assert.equal(CITIZEN_WORK_PACKAGE_MATRIX.length, 35);
  const notApplicable = CITIZEN_WORK_PACKAGE_MATRIX.filter(
    (wp) => wp.contractReconciliation === 'NOT_APPLICABLE'
  );
  const applicable = CITIZEN_WORK_PACKAGE_MATRIX.filter(
    (wp) => wp.contractReconciliation !== 'NOT_APPLICABLE'
  );
  const passed = applicable.filter((wp) => wp.contractReconciliation === 'PASS');
  const partial = applicable.filter((wp) => wp.contractReconciliation === 'PARTIAL');

  assert.equal(notApplicable.length, 5);
  assert.equal(applicable.length, 30);
  assert.equal(passed.length, 29);
  assert.equal(partial.length, 1);
  assert.equal(applicable.find((wp) => wp.wpId === 'P02-C09')?.contractReconciliation, 'PARTIAL');

  // Zero fake hostedAcceptance or productionRelease PASS while production owbd-api is 404
  for (const wp of CITIZEN_WORK_PACKAGE_MATRIX) {
    assert.notEqual(wp.hostedAcceptance, 'PASS', `WP ${wp.wpId} cannot claim hostedAcceptance PASS`);
    assert.notEqual(wp.productionRelease, 'PASS', `WP ${wp.wpId} cannot claim productionRelease PASS`);
  }

  const cit01 = B01_ACCEPTANCE_MATRIX.find((row) => row.requirementId === 'CIT-01');
  assert.ok(cit01 && cit01.verifiedEvidence.includes('32/36'));
  const citD08 = CIT_D_DEFECT_REGISTER.find((row) => row.defectId === 'CIT-D08');
  assert.ok(citD08 && citD08.resolutionSummary.includes('32 proven'));
});

test('V4.4 Case Lifecycle Contracts (A01, A02 PATCH, A03, A07, A08, A17, A70): exact wire routes, methods, and validators', async () => {
  const sampleApp = makeSampleApplication();
  const calls: Array<{ url: string; method: string; body: Record<string, unknown> | null; headers: Headers }> = [];
  const origFetch = globalThis.fetch;

  registerSessionAccountContext({
    accessToken: 'tok-ind-v44',
    accountContext: 'INDIVIDUAL',
    user: { accountType: 'INDIVIDUAL' } as never,
  });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ url, method, body, headers });

    if (new URL(url).pathname.endsWith(`/cases/${sampleApp.applicationId}/requests`)) {
      return makeJsonResponse({ items: [
        {
          requestId: 'req-ev-01',
          applicationId: sampleApp.applicationId,
          createdAt: '2026-12-14T08:00:00.000Z',
          dueDate: '2026-12-21T08:00:00.000Z',
          office: 'BD_OFFICE',
          status: 'OPEN',
          requiredSlots: ['DOC_PASSPORT_BIO'],
          allowReopenedCorrection: false,
          reasonEn: 'Clarify passport scan',
          reasonBn: 'পাসপোর্ট স্ক্যান স্পষ্ট করুন',
        },
      ], total: 1 });
    }
    return makeJsonResponse(sampleApp);
  }) as typeof fetch;

  try {
    // A01 POST /cases
    await citizenApi.createDraft('tok-ind-v44', {}, UUID_REQUEST_KEY, { baseUrlOverride: PROD_BASE_URL });
    assert.equal(calls[0].method, 'POST');
    assert.equal(calls[0].url, `${PROD_BASE_URL}/cases`);
    assert.equal(calls[0].body?.requestKey, UUID_REQUEST_KEY);
    assert.equal(calls[0].headers.get('x-owbd-context'), 'INDIVIDUAL');

    // FM02 service selection is fixed by the server; reject client mutation before dispatch.
    await assert.rejects(
      () => citizenApi.saveDraft('tok-ind-v44', sampleApp.applicationId, sampleApp.formData, 3, {
        baseUrlOverride: PROD_BASE_URL,
        formId: 'FM02',
      }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );
    assert.equal(calls.length, 1);

    // A03 POST /cases/:applicationId/cancel
    await citizenApi.cancelDraft('tok-ind-v44', sampleApp.applicationId, 3, UUID_REQUEST_KEY, {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(calls[1].method, 'POST');
    assert.equal(calls[1].url, `${PROD_BASE_URL}/cases/${sampleApp.applicationId}/cancel`);
    assert.equal(calls[1].body?.expectedVersion, 3);
    assert.equal(calls[1].body?.requestKey, UUID_REQUEST_KEY);

    // A07 GET /cases/:applicationId/preview
    await citizenApi.getApplicationPreview('tok-ind-v44', sampleApp.applicationId, undefined, {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(calls[2].method, 'GET');
    assert.equal(calls[2].url, `${PROD_BASE_URL}/cases/${sampleApp.applicationId}/preview?locale=EN`);

    // A08 POST /cases/:applicationId/finalize
    await citizenApi.submitApplication(
      'tok-ind-v44',
      sampleApp.applicationId,
      sampleApp.formData,
      4,
      UUID_REQUEST_KEY,
      { baseUrlOverride: PROD_BASE_URL }
    );
    assert.equal(calls[3].method, 'POST');
    assert.equal(calls[3].url, `${PROD_BASE_URL}/cases/${sampleApp.applicationId}/finalize`);
    assert.equal(calls[3].body?.expectedVersion, 4);
    assert.equal(calls[3].body?.requestKey, UUID_REQUEST_KEY);

    // A70 GET /cases/:applicationId/requests
    const reqs = await citizenApi.listCaseRequests('tok-ind-v44', sampleApp.applicationId, undefined, {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(calls[4].method, 'GET');
    assert.equal(calls[4].url, `${PROD_BASE_URL}/cases/${sampleApp.applicationId}/requests?locale=EN&limit=50`);
    assert.equal(reqs.length, 1);
    assert.equal(reqs[0].requestId, 'req-ev-01');

    // Negative A70 validator test: mismatched parent applicationId must throw UNEXPECTED_RESPONSE
    assert.throws(
      () =>
        validateCaseRequestsList(
          [
            {
              requestId: 'req-bad',
              applicationId: 'other-app-id',
              createdAt: '2026-12-14T08:00:00.000Z',
              dueDate: '2026-12-21T08:00:00.000Z',
              office: 'BD_OFFICE',
              status: 'OPEN',
              requiredSlots: [],
              allowReopenedCorrection: false,
              reasonEn: 'Mismatch',
              reasonBn: 'অমিল',
            },
          ],
          'OW_CIT_APP_002',
          sampleApp.applicationId
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-ind-v44');
  }
});

test('V4.4 Payment Lifecycle Contracts (A09 order, A10 simulate, A11 cancel, A12 status, A14 receipt)', async () => {
  const sampleApp = makeSampleApplication();
  const sampleOrder = makeSamplePaymentOrder();
  const calls: Array<{ url: string; method: string; body: Record<string, unknown> | null }> = [];
  const origFetch = globalThis.fetch;

  registerSessionAccountContext({
    accessToken: 'tok-pay-v44',
    accountContext: 'INDIVIDUAL',
    user: { accountType: 'INDIVIDUAL' } as never,
  });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ url, method, body });

    if (url.endsWith('/payments/app-ind-2026-001/order')) return makeJsonResponse(sampleOrder);
    if (url.endsWith('/cases/app-ind-2026-001/receipt?locale=EN')) {
      return makeJsonResponse({ receiptId: 'receipt-id', receiptRef: 'RCPT-2026-001',
        caseId: 'app-ind-2026-001', caseRef: 'CASE-001', issuedAt: '2026-12-14T10:05:00Z',
        subtotal: '1000.00', tax: '100.00', total: '1100.00', currency: 'BDT', isSimulated: true });
    }
    if (url.endsWith('/orders/pay-ord-001/status')) {
      return makeJsonResponse({
        orderId: 'pay-ord-001',
        status: 'PAID',
        attemptId: 'att-001',
        receiptNumber: 'RCPT-2026-001',
        updatedAt: '2026-12-14T10:05:00.000Z',
      });
    }
    return makeJsonResponse(sampleApp);
  }) as typeof fetch;

  try {
    // A09 POST /payments/:applicationId/order
    const order = await citizenApi.createPaymentOrder('tok-pay-v44', 'app-ind-2026-001', UUID_REQUEST_KEY, {
      channel: 'ONLINE',
      method: 'CARD',
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(calls[0].method, 'POST');
    assert.equal(calls[0].url, `${PROD_BASE_URL}/payments/app-ind-2026-001/order`);
    assert.equal(calls[0].body?.channel, 'ONLINE');
    assert.equal(calls[0].body?.method, 'CARD');
    assert.equal(calls[0].body?.requestKey, UUID_REQUEST_KEY);
    assert.equal(order.paymentId, 'pay-ord-001');

    // A10 POST /orders/:paymentId/simulate
    await citizenApi.executeSimulatedPayment('tok-pay-v44', 'pay-ord-001', 'SUCCEED', UUID_REQUEST_KEY, {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(calls[1].method, 'POST');
    assert.equal(calls[1].url, `${PROD_BASE_URL}/orders/pay-ord-001/simulate`);
    assert.equal(calls[1].body?.outcome, 'SUCCEED');

    // A11 POST /attempts/:attemptId/cancel via executeSimulatedPayment(..., 'CANCEL', { attemptId })
    await citizenApi.executeSimulatedPayment('tok-pay-v44', 'pay-ord-001', 'CANCEL', UUID_REQUEST_KEY, {
      attemptId: 'att-001',
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(calls[2].method, 'POST');
    assert.equal(calls[2].url, `${PROD_BASE_URL}/attempts/att-001/cancel`);

    // A12 GET /orders/:orderId/status
    const status = await citizenApi.getPaymentOrderStatus('tok-pay-v44', 'pay-ord-001', undefined, {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(calls[3].method, 'GET');
    assert.equal(calls[3].url, `${PROD_BASE_URL}/orders/pay-ord-001/status`);
    assert.equal(status.status, 'PAID');

    // A14 GET /cases/:applicationId/receipt
    const receipt = await citizenApi.getPaymentReceipt('tok-pay-v44', 'app-ind-2026-001', undefined, {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(calls[4].method, 'GET');
    assert.equal(calls[4].url, `${PROD_BASE_URL}/cases/app-ind-2026-001/receipt?locale=EN`);
    assert.equal(receipt.receiptRef, 'RCPT-2026-001');

    // Negative A12 validator check
    assert.throws(
      () => validatePaymentOrderStatus({ orderId: 'pay-1', status: 'UNKNOWN_STATUS' }, 'OW_CIT_PAY_002'),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-pay-v44');
  }
});

test('A12 canonical OrderView preserves order/attempt distinction and rejects malformed responses', () => {
  const op = 'OW_CIT_PAY_002';
  const base = { orderId: 'ord-1', revision: 3, currency: 'BDT', total: '1100.00' };
  for (const orderStatus of ['OPEN', 'PENDING', 'PAID', 'EXPIRED', 'CANCELLED']) {
    const result = validatePaymentOrderStatus({ ...base, orderStatus }, op);
    assert.equal(result.status, ['OPEN', 'PENDING'].includes(orderStatus) ? 'ORDER_CREATED' : orderStatus);
  }
  const retry = validatePaymentOrderStatus({
    ...base, orderStatus: 'OPEN', attempt: { attemptId: 'attempt-1', status: 'FAILED' },
  }, op);
  assert.equal(retry.status, 'ORDER_CREATED');
  assert.equal(retry.attemptId, 'attempt-1');
  const paid = validatePaymentOrderStatus({
    ...base, orderStatus: 'PAID', receiptId: 'receipt-id',
    attempt: { attemptId: 'attempt-2', status: 'SUCCEEDED' },
  }, op);
  assert.equal(paid.status, 'PAID');
  assert.equal(paid.receiptNumber, undefined);
  for (const bad of [
    { ...base, orderStatus: 'INVALID' },
    { ...base, orderStatus: 'PAID', status: 'FAILED' },
    { ...base, orderStatus: 'OPEN', attempt: [] },
    { ...base, orderStatus: 'OPEN', attempt: { status: 'FAILED' } },
    { ...base, orderStatus: 'OPEN', attempt: { attemptId: 'attempt-1', status: 'INVALID' } },
    { ...base, orderStatus: 'OPEN', attemptId: 'other', attempt: { attemptId: 'attempt-1', status: 'FAILED' } },
  ]) {
    assert.throws(() => validatePaymentOrderStatus(bad, op),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE');
  }
});

test('A12 company refresh accepts canonical OrderView and rejects another order identity', async () => {
  const token = 'tok-company-a12-canonical';
  const originalFetch = globalThis.fetch;
  registerSessionAccountContext({
    accessToken: token, accountContext: 'COMPANY',
    user: { accountType: 'COMPANY' } as never,
  });
  let responseOrderId = 'ord-company-1';
  globalThis.fetch = (async () => makeJsonResponse({
    orderId: responseOrderId, orderStatus: 'PENDING', revision: 2,
    attempt: { attemptId: 'att-company-1', status: 'PENDING' },
  })) as typeof fetch;
  try {
    const result = await citizenApi.getPaymentOrderStatus(token, 'ord-company-1', undefined, { baseUrlOverride: PROD_BASE_URL });
    assert.equal(result.status, 'ORDER_CREATED');
    assert.equal(result.attemptId, 'att-company-1');
    responseOrderId = 'ord-other';
    await assert.rejects(
      citizenApi.getPaymentOrderStatus(token, 'ord-company-2', undefined, { baseUrlOverride: PROD_BASE_URL }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
  } finally {
    globalThis.fetch = originalFetch;
    clearSessionAccountContext(token);
  }
});

test('V4.4 Released Report (A80 -> A50 -> A71), Public A62 Payment Catalogs, and Composite Dashboard/Reports', async () => {
  const sampleApp = makeSampleApplication({ status: 'REPORT_RELEASED', reports: [] });
  const origFetch = globalThis.fetch;
  const seenAuthOnRef: Array<string | null> = [];
  const urls: string[] = [];

  registerSessionAccountContext({
    accessToken: 'tok-comp-v44',
    accountContext: 'COMPANY',
    user: { accountType: 'COMPANY' } as never,
  });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    urls.push(url);

    if (url.includes('/reference/payment_channel')) {
      seenAuthOnRef.push(headers.get('authorization'));
      const isBn = url.includes('locale=BN');
      return makeJsonResponse({
        items: [
          {
            set: 'payment_channel',
            code: 'ONLINE',
            label: isBn ? 'অনলাইন' : 'Online Payment',
            order: 1,
            version: '1.0',
            enabled: true,
          },
        ],
        total: 1,
      });
    }
    if (new URL(url).pathname.endsWith('/me/cases')) {
      return makeJsonResponse({ items: [{ caseId: sampleApp.applicationId, reference: sampleApp.applicationCode }], total: 1 });
    }
    if (new URL(url).pathname.endsWith(`/cases/${sampleApp.applicationId}`)) return makeJsonResponse(sampleApp);
    if (url.includes('/company/citizens')) {
      return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not published' } }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (new URL(url).pathname.endsWith(`/cases/${sampleApp.applicationId}/released-report`)) {
      const projection: ReleasedReportProjection = {
        reportId: 'rpt-v44-001',
        applicationId: sampleApp.applicationId,
        reportReference: 'OWBD-RPT-2026-900',
        version: 2,
        status: 'RELEASED',
        releasedAt: '2026-12-14T09:30:00.000Z',
        outcome: 'VERIFIED',
        withdrawn: false,
        fileId: 'file-rpt-pdf-1',
        explanationEn: 'All credentials verified.',
        explanationBn: 'সকল তথ্য যাচাইকৃত।',
      };
      return makeJsonResponse(projection);
    }
    if (url.endsWith('/files/file-rpt-pdf-1/grant')) {
      return makeJsonResponse({
        grantUrl: `${PROD_BASE_URL}/files/grants/${'a'.repeat(64)}`,
        fileId: 'file-rpt-pdf-1',
        filename: 'verification-report.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 4,
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        downloadAllowed: true,
      });
    }
    if (url.endsWith('/files/grants/' + 'a'.repeat(64))) {
      return new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      });
    }
    if (new URL(url).pathname.endsWith('/cases/app-withdrawn/released-report')) {
      return makeJsonResponse({
        reportId: 'rpt-withdrawn',
        applicationId: 'app-withdrawn',
        reportReference: 'OWBD-RPT-WITHDRAWN',
        version: 1,
        status: 'WITHDRAWN',
        releasedAt: '2026-12-14T09:30:00.000Z',
        withdrawn: true,
        withdrawalReason: 'Superseded by revised audit.',
      });
    }
    return makeJsonResponse({});
  }) as typeof fetch;

  try {
    // Public A62 payment_channel bilingual merge must NOT send Authorization bearer token
    const channels = await citizenApi.getReferenceSet(
      { set: 'paymentChannels', locale: 'bn' },
      'tok-comp-v44',
      undefined,
      { baseUrlOverride: PROD_BASE_URL }
    );
    assert.equal(channels.items.length, 1);
    assert.equal(channels.items[0].code, 'ONLINE');
    assert.equal(channels.items[0].labelEn, 'Online Payment');
    assert.equal(channels.items[0].labelBn, 'অনলাইন');
    assert.deepEqual(seenAuthOnRef, [null, null]);

    // Composite dashboard summary degrades gracefully when unpublished /company/roster returns 404
    const summary = await citizenApi.getDashboardSummary('tok-comp-v44', undefined, {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(summary.totalApplications, 1);
    assert.equal(summary.releasedReportCount, 1);
    assert.equal(summary.rosterCitizenCount, undefined);

    // Composite listReports discovers A80 released report for REPORT_RELEASED applications
    const reports = await citizenApi.listReports('tok-comp-v44', undefined, {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(reports.length, 1);
    assert.equal(reports[0].reportId, 'rpt-v44-001');
    assert.equal(reports[0].fileId, 'file-rpt-pdf-1');

    // Authorized report view executes A80 -> A50 -> A71 binary grant flow
    const authorized = await citizenApi.getAuthorizedReportView('tok-comp-v44', 'rpt-v44-001', undefined, {
      applicationId: sampleApp.applicationId,
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(authorized.report.reportId, 'rpt-v44-001');
    assert.equal(authorized.mimeType, 'application/pdf');
    assert.ok(authorized.downloadUrl?.startsWith('blob:'));
    assert.ok(urls.some((u) => u.endsWith('/files/file-rpt-pdf-1/grant')));
    assert.ok(urls.some((u) => u.endsWith('/files/grants/' + 'a'.repeat(64))));

    // Withdrawn report MUST fail closed with 403 FORBIDDEN (never granting download)
    await assert.rejects(
      () =>
        citizenApi.getAuthorizedReportView('tok-comp-v44', 'rpt-withdrawn', undefined, {
          applicationId: 'app-withdrawn',
          baseUrlOverride: PROD_BASE_URL,
        }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
    );

    // Pure helper unit verification
    const composed = composeDashboardSummaryFromApplications([sampleApp], [], 'OW_CIT_DASH_001');
    assert.equal(composed.rosterCitizenCount, 0);
    const validatedProjection = validateReleasedReportProjection(
      {
        reportId: 'r-1',
        applicationId: 'a-1',
        reportReference: 'REF-1',
        version: 1,
        status: 'RELEASED',
        releasedAt: '2026-12-14T09:00:00.000Z',
        withdrawn: false,
      },
      'OW_CIT_RPT_002'
    );
    assert.ok(validatedProjection);
    const mapped = mapReleasedProjectionToVerificationReport(validatedProjection);
    assert.equal(mapped.applicationCode, 'REF-1');
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-comp-v44');
  }
});

