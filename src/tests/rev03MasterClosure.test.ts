import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { citizenApi } from '../api/endpoints/citizenApi';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { compareApplicationsBySubmittedDesc } from '../features/applications/applicationOrdering';
import { sanitizeNotificationActionPath } from '../app/configuration/sessionRules';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const HOSTED_TEST_BASE_URL = 'https://api.oneworldbd.example';

function buildHostedCaseDetailPayload(caseId: string, reference: string, submittedAt: string) {
  return {
    applicationId: caseId,
    applicationCode: reference,
    accountType: 'INDIVIDUAL',
    ownerUserId: 'usr-hosted-test',
    status: 'SERBIA_OFFICE_PROCESSING',
    paymentStatus: 'PAID',
    submittedAt,
    createdAt: submittedAt,
    updatedAt: submittedAt,
    revision: 1,
    allowedActions: ['VIEW_RECEIPT'],
    formData: {
      fm01: {},
      fm02: { fm02_full_name_en: `Applicant ${caseId}` },
      fm03: { fm03_passport_number: 'A12345678' },
      fm04: {},
      fm05: { fm05_serbia_employer_name: 'Belgrade Steel d.o.o.' },
      fm07: {},
      fm08: {},
    },
    documents: [],
    evidenceRequests: [],
    reports: [],
    timeline: [],
  };
}

test('Rev03 simulation isolation: individual (111111) and two company-submitted applicants (222222, 333333) have distinct receipts and zero cross-case access; unpaid (444444), cancelled (555555), and invalid (999999) are blocked', () => {
  const server = devSandboxServer;

  const s1 = server.loginWithSimulationCode('111111');
  const s2 = server.loginWithSimulationCode('222222');
  const s3 = server.loginWithSimulationCode('333333');

  assert.equal(s1.authMode, 'SIMULATION_CODE');
  assert.equal(s2.authMode, 'SIMULATION_CODE');
  assert.equal(s3.authMode, 'SIMULATION_CODE');

  assert.notEqual(s1.user.userId, s2.user.userId);
  assert.notEqual(s2.user.userId, s3.user.userId);
  assert.notEqual(s1.user.userId, s3.user.userId);

  const apps1 = server.listApplications(s1.accessToken);
  const apps2 = server.listApplications(s2.accessToken);
  const apps3 = server.listApplications(s3.accessToken);
  assert.ok(apps1.length > 0 && apps2.length > 0 && apps3.length > 0);

  const ids1 = new Set(apps1.map((a) => a.applicationId));
  const ids2 = new Set(apps2.map((a) => a.applicationId));
  const ids3 = new Set(apps3.map((a) => a.applicationId));

  for (const id of ids2) assert.equal(ids1.has(id), false, `s1 must not see s2 case ${id}`);
  for (const id of ids3) {
    assert.equal(ids1.has(id), false, `s1 must not see s3 case ${id}`);
    assert.equal(ids2.has(id), false, `s2 must not see s3 case ${id}`);
  }

  const s2CaseId = apps2[0].applicationId;
  const s3CaseId = apps3[0].applicationId;
  assert.throws(() => server.getApplicationDetail(s1.accessToken, s2CaseId));
  assert.throws(() => server.getApplicationDetail(s2.accessToken, s3CaseId));
  assert.throws(() => server.getPaymentReceipt(s1.accessToken, s2CaseId));

  const paid1 = apps1.find((a) => a.paymentStatus === 'PAID');
  const paid2 = apps2.find((a) => a.paymentStatus === 'PAID');
  const paid3 = apps3.find((a) => a.paymentStatus === 'PAID');
  assert.ok(paid1 && paid2 && paid3);

  const r1 = server.getPaymentReceipt(s1.accessToken, paid1.applicationId);
  const r2 = server.getPaymentReceipt(s2.accessToken, paid2.applicationId);
  const r3 = server.getPaymentReceipt(s3.accessToken, paid3.applicationId);
  assert.ok(r1.receiptNumber && r2.receiptNumber && r3.receiptNumber);
  assert.notEqual(r1.receiptNumber, r2.receiptNumber);
  assert.notEqual(r2.receiptNumber, r3.receiptNumber);
  assert.notEqual(r1.receiptNumber, r3.receiptNumber);

  for (const badCode of ['444444', '555555', '999999', '000000', 'abc123']) {
    assert.throws(
      () => server.loginWithSimulationCode(badCode),
      /Invalid or ineligible login code/i,
      `Code ${badCode} must be rejected`
    );
  }
});

test('Rev03 Batch C/G: hosted cursor pagination fetches 21 and 51 cases completely, rejects repeated cursor cycles, keeps empty results empty, and honors AbortSignal on account switch', async () => {
  const originalFetch = globalThis.fetch;

  const createPaginatedFetch = (totalCount: number, pageSize: number, repeatCursor = false) => {
    const allCases = Array.from({ length: totalCount }, (_, i) => {
      const num = String(i + 1).padStart(4, '0');
      return {
        caseId: `case-${num}`,
        reference: `OWBD-2026-${num}`,
        submittedAt: '2026-12-20T10:00:00.000Z',
      };
    });

    return (async (input: string | URL | Request, init?: RequestInit) => {
      if (init?.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const url = new URL(rawUrl);

      if (url.pathname.endsWith('/cases')) {
        const cursor = url.searchParams.get('cursor');
        const offset = cursor ? Number.parseInt(cursor.replace('cur-', ''), 10) : 0;
        const slice = allCases.slice(offset, offset + pageSize);
        const nextOffset = offset + slice.length;
        const nextCursor =
          nextOffset < totalCount ? (repeatCursor && cursor ? cursor : `cur-${nextOffset}`) : null;
        return new Response(
          JSON.stringify({
            items: slice.map(({ caseId, reference }) => ({ caseId, reference })),
            total: totalCount,
            nextCursor,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const match = url.pathname.match(/\/cases\/([^/]+)$/);
      if (match) {
        const found = allCases.find((c) => c.caseId === match[1]);
        if (found) {
          return new Response(
            JSON.stringify(buildHostedCaseDetailPayload(found.caseId, found.reference, found.submittedAt)),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
      }
      return new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'Not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;
  };

  try {
    // 21 cases across 2 pages (limit 20)
    globalThis.fetch = createPaginatedFetch(21, 20);
    const list21 = await citizenApi.listApplications('tok-21', undefined, {
      limit: 20,
      baseUrlOverride: HOSTED_TEST_BASE_URL,
    });
    assert.equal(list21.length, 21);
    assert.equal(new Set(list21.map((a) => a.applicationId)).size, 21);

    // 51 cases across 2 pages (limit 50)
    globalThis.fetch = createPaginatedFetch(51, 50);
    const list51 = await citizenApi.listApplications('tok-51', undefined, {
      limit: 50,
      baseUrlOverride: HOSTED_TEST_BASE_URL,
    });
    assert.equal(list51.length, 51);
    assert.equal(new Set(list51.map((a) => a.applicationId)).size, 51);

    // Repeated cursor cycle fails closed with UNEXPECTED_RESPONSE (502)
    globalThis.fetch = createPaginatedFetch(60, 20, true);
    await assert.rejects(
      () =>
        citizenApi.listApplications('tok-cycle', undefined, {
          limit: 20,
          baseUrlOverride: HOSTED_TEST_BASE_URL,
        }),
      (err: unknown) => {
        const shape = (err as { shape?: { code?: string; statusCode?: number } })?.shape;
        return shape?.code === 'UNEXPECTED_RESPONSE' && shape?.statusCode === 502;
      }
    );

    // Empty case index stays empty
    globalThis.fetch = createPaginatedFetch(0, 20);
    const emptyList = await citizenApi.listApplications('tok-empty', undefined, {
      limit: 20,
      baseUrlOverride: HOSTED_TEST_BASE_URL,
    });
    assert.deepEqual(emptyList, []);

    // Pre-aborted signal (account switch / late response cancellation) rejects with AbortError
    const controller = new AbortController();
    controller.abort();
    globalThis.fetch = createPaginatedFetch(5, 20);
    await assert.rejects(
      () =>
        citizenApi.listApplications('tok-abort', controller.signal, {
          baseUrlOverride: HOSTED_TEST_BASE_URL,
        }),
      (err: unknown) => (err as { name?: string })?.name === 'AbortError'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Rev03 Batch C/G: deterministic ordering for equal submitted dates and missing timestamps', () => {
  const rows = [
    { applicationId: 'app-001', submittedAt: '2026-12-20T10:00:00.000Z', createdAt: '2026-12-19T10:00:00.000Z' },
    { applicationId: 'app-003', submittedAt: '2026-12-20T10:00:00.000Z', createdAt: '2026-12-19T10:00:00.000Z' },
    { applicationId: 'app-002', submittedAt: '2026-12-21T10:00:00.000Z', createdAt: '2026-12-19T10:00:00.000Z' },
    { applicationId: 'app-004', submittedAt: undefined, createdAt: '' },
  ];

  const sortedA = [...rows].sort(compareApplicationsBySubmittedDesc).map((r) => r.applicationId);
  const sortedB = [...rows].reverse().sort(compareApplicationsBySubmittedDesc).map((r) => r.applicationId);
  assert.deepEqual(sortedA, ['app-002', 'app-003', 'app-001', 'app-004']);
  assert.deepEqual(sortedA, sortedB);
});

test('Rev03 Batch D: A80 released vs withdrawn vs superseded vs 403/500 fails closed in hosted download authorization', async () => {
  const originalFetch = globalThis.fetch;

  const mockA80Response = (status: number, body: unknown) => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;
  };

  try {
    // Withdrawn report must fail closed (403 FORBIDDEN)
    mockA80Response(200, {
      reportId: 'rep-withdrawn',
      applicationId: 'case-1',
      reportReference: 'OWBD-2026-0001',
      version: 1,
      status: 'WITHDRAWN',
      withdrawn: true,
      releasedAt: '2026-12-20T10:00:00.000Z',
      fileId: 'file-1',
    });
    await assert.rejects(
      () =>
        citizenApi.getAuthorizedReportView('tok-a80', 'rep-withdrawn', undefined, {
          applicationId: 'case-1',
          baseUrlOverride: HOSTED_TEST_BASE_URL,
        }),
      (err: unknown) => (err as { shape?: { code?: string; statusCode?: number } })?.shape?.code === 'FORBIDDEN'
    );

    // Superseded report must fail closed (403 FORBIDDEN)
    mockA80Response(200, {
      reportId: 'rep-old',
      applicationId: 'case-1',
      reportReference: 'OWBD-2026-0001',
      version: 1,
      status: 'SUPERSEDED',
      withdrawn: false,
      releasedAt: '2026-12-20T10:00:00.000Z',
      fileId: 'file-1',
    });
    await assert.rejects(
      () =>
        citizenApi.getAuthorizedReportView('tok-a80', 'rep-old', undefined, {
          applicationId: 'case-1',
          baseUrlOverride: HOSTED_TEST_BASE_URL,
        }),
      (err: unknown) => (err as { shape?: { code?: string; statusCode?: number } })?.shape?.code === 'FORBIDDEN'
    );

    // 403 and 500 from A80 must propagate as errors and never authorize download
    mockA80Response(403, { code: 'FORBIDDEN', message: 'Denied' });
    await assert.rejects(
      () =>
        citizenApi.getAuthorizedReportView('tok-a80', 'rep-1', undefined, {
          applicationId: 'case-1',
          baseUrlOverride: HOSTED_TEST_BASE_URL,
        }),
      (err: unknown) => (err as { shape?: { statusCode?: number } })?.shape?.statusCode === 403
    );

    mockA80Response(500, { code: 'INTERNAL_ERROR', message: 'Backend fault' });
    await assert.rejects(
      () =>
        citizenApi.getAuthorizedReportView('tok-a80', 'rep-1', undefined, {
          applicationId: 'case-1',
          baseUrlOverride: HOSTED_TEST_BASE_URL,
        }),
      (err: unknown) => (err as { shape?: { statusCode?: number } })?.shape?.statusCode === 500
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Rev03 Batch D/E: empty A70 clears stale evidence actions, A80 + permission gates fail closed, and ReportViewer clears state on status change', () => {
  const detailSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/tracking/ApplicationDetailPage.tsx'),
    'utf8'
  );
  const profileSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/profile/ProfilePage.tsx'),
    'utf8'
  );
  const reportsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/reports/ReportsPage.tsx'),
    'utf8'
  );
  const evidenceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/tracking/EvidenceResponsePage.tsx'),
    'utf8'
  );
  const viewerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/design-system/components/ReportViewer.tsx'),
    'utf8'
  );

  // ApplicationDetailPage: fail-closed A70 + A80 + VIEW_VERIFICATION_REPORTS permission gate
  assert.equal(detailSrc.includes('requestsQuery.data.length > 0'), false);
  assert.match(detailSrc, /requestsQuery\.data\s*!==\s*undefined/);
  assert.equal(detailSrc.includes('embeddedReleased'), false);
  assert.match(detailSrc, /releasedReportQuery\.isSuccess/);
  assert.match(detailSrc, /hasAccountPermission\(user,\s*'VIEW_VERIFICATION_REPORTS'\)/);

  // ProfilePage & ReportsPage: require VIEW_VERIFICATION_REPORTS permission without stale embedded report fallback
  assert.match(profileSrc, /hasAccountPermission\(user,\s*'VIEW_VERIFICATION_REPORTS'\)/);
  assert.equal(profileSrc.includes("app.reports.some((rep) => rep.status === 'RELEASED')"), false);
  assert.match(reportsSrc, /hasAccountPermission\(user,\s*'VIEW_VERIFICATION_REPORTS'\)/);

  // EvidenceResponsePage: reject submission when A70 errored/absent & handle VERSION_CHANGED cleanly
  assert.match(evidenceSrc, /requestsQuery\.isError\s*\|\|\s*requestsQuery\.data\s*===\s*undefined/);
  assert.match(evidenceSrc, /pinnedResolution\.status\s*===\s*'VERSION_CHANGED'/);

  // ReportViewer: revoke object URLs and clear messages on reportId/status changes
  assert.match(viewerSrc, /\[report\.reportId,\s*report\.status\]/);
});

test('Rev03 Batch E/G: in-app notifications read transitions, permission-aware path sanitization, read-only receipt retrieval, and logout token revocation', () => {
  const session = devSandboxServer.loginWithSimulationCode('111111');
  const notifications = devSandboxServer.listNotifications(session.accessToken);
  assert.ok(notifications.length > 0);

  // Mark individual notification as read
  const unread = notifications.find((n) => !n.read) ?? notifications[0];
  devSandboxServer.markNotificationRead(session.accessToken, unread.notificationId);
  const afterOne = devSandboxServer.listNotifications(session.accessToken);
  assert.equal(afterOne.find((n) => n.notificationId === unread.notificationId)?.read, true);

  // Mark all notifications as read
  devSandboxServer.markAllNotificationsRead(session.accessToken);
  const afterAll = devSandboxServer.listNotifications(session.accessToken);
  assert.equal(afterAll.every((n) => n.read), true);

  // Path sanitization blocks retired paths, external URLs, and /portal/reports without permission
  const userWithoutReportPerm = {
    ...session.user,
    permissions: (session.user.permissions ?? []).filter((p) => p !== 'VIEW_VERIFICATION_REPORTS'),
  };
  assert.equal(sanitizeNotificationActionPath('/portal/applications/new', session.user), null);
  assert.equal(sanitizeNotificationActionPath('/portal/company', session.user), null);
  assert.equal(sanitizeNotificationActionPath('/portal/applications/app-1/payment', session.user), null);
  assert.equal(sanitizeNotificationActionPath('https://evil.example/phish', session.user), null);
  assert.equal(sanitizeNotificationActionPath('/portal/reports', session.user), '/portal/reports');
  assert.equal(sanitizeNotificationActionPath('/portal/reports', userWithoutReportPerm), null);

  // Read-only receipt retrieval returns receipt without mutating application payment status or creating orders
  const appsBefore = devSandboxServer.listApplications(session.accessToken);
  const paidApp = appsBefore.find((a) => a.paymentStatus === 'PAID');
  assert.ok(paidApp);
  const receipt = devSandboxServer.getPaymentReceipt(session.accessToken, paidApp.applicationId);
  assert.equal(receipt.status, 'PAID');
  const appsAfter = devSandboxServer.listApplications(session.accessToken);
  assert.equal(appsAfter.length, appsBefore.length);

  // Logout revokes token so subsequent protected operations fail closed
  devSandboxServer.logout(session.accessToken);
  assert.throws(() => devSandboxServer.getSession(session.accessToken));
  assert.throws(() => devSandboxServer.listApplications(session.accessToken));
  assert.throws(() => devSandboxServer.getPaymentReceipt(session.accessToken, paidApp.applicationId));
  assert.throws(() => devSandboxServer.listNotifications(session.accessToken));
});

test('Rev03 Batch F: EN, BN, and SR include meaningful action button labels', () => {
  assert.equal(en.common.retry, 'Try again');
  assert.equal(bn.common.retry, 'আবার চেষ্টা করুন');
  assert.equal(en.tracking.viewApplication, 'View application');
  assert.equal(bn.tracking.viewApplication, 'আবেদন দেখুন');
  assert.equal(en.tracking.viewReceipt, 'View receipt');
  assert.equal(bn.tracking.viewReceipt, 'রসিদ দেখুন');
  assert.equal(en.tracking.viewReport, 'View released report');
  assert.equal(bn.tracking.viewReport, 'প্রকাশিত প্রতিবেদন দেখুন');
  assert.equal(en.tracking.respondEvidence, 'Respond to request');
  assert.equal(bn.tracking.respondEvidence, 'অনুরোধের জবাব দিন');
  assert.equal(en.notifications.markRead, 'Mark as read');
  assert.equal(bn.notifications.markRead, 'পড়া হয়েছে চিহ্নিত করুন');
  assert.equal(en.auth.simulationCodeLabel, 'Enter login code');
  assert.equal(bn.auth.simulationCodeLabel, 'লগইন কোড লিখুন');
  assert.equal(en.publicHome.countrySelectionLabel, 'Country Selection');
  assert.equal(bn.publicHome.countrySelectionLabel, 'দেশ নির্বাচন');
  assert.equal(en.publicHome.applicationActionLabel, 'Application');
  assert.equal(bn.publicHome.applicationActionLabel, 'আবেদন');
  assert.equal(en.nav.signIn, 'Log In');
  assert.equal(bn.nav.signIn, 'লগ ইন');

  // Serbian parity for all new/updated keys
  assert.ok(sr.common.retry.length > 0);
  assert.ok(sr.tracking.viewApplication.length > 0);
  assert.ok(sr.tracking.viewReceipt.length > 0);
  assert.ok(sr.tracking.viewReport.length > 0);
  assert.ok(sr.tracking.respondEvidence.length > 0);
  assert.ok(sr.notifications.markRead.length > 0);
  assert.ok(sr.auth.simulationCodeLabel.length > 0);
});
