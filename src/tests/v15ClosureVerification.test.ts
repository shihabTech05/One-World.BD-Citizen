import test from 'node:test';
import { createIdempotencyKey } from '../utilities/format';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ApiClientError,
  buildContractRequestHeaders,
  buildWireTransportPayload,
  executeRemoteHttpRequest,
  unwrapApiResponseEnvelope,
} from '../api/client/httpClient';
import { completeManagedLogout, revokeManagedSessionGrants } from '../api/client/managedAuthClient';
import { CITIZEN_API_OPERATIONS, ALL_BACKEND_HANDOFF_GAPS } from '../api/contracts/operations';
import {
  validateCitizenApplication,
  validateHostedHelpResponse,
  validateHostedNoticePage,
  validateHostedAccountPreferences,
  validateHostedReferencePage,
  mergeHostedReferenceLocales,
  confirmHostedPreferenceWrite,
  validateNoticeReadConfirmation,
  validatePaymentOrder,
  validateReferenceDataset,
  validateVoidResponse,
  validateWellbeingArticles,
} from '../api/contracts/runtimeValidators';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { APP_REVISION, APP_VERSION } from '../app/configuration/env';
import {
  buildReleaseGateReport,
  evaluateLiveReleaseGate,
} from '../../scripts/verify-release-gate';

const WORKSPACE_ROOT = process.cwd();

function getSampleApplication(): Record<string, unknown> {
  devSandboxServer.reset();
  const session = devSandboxServer.login('ariful.islam@example.test', 'dev-synthetic-pass');
  const apps = devSandboxServer.listApplications(session.accessToken);
  assert.ok(apps.length >= 1);
  return structuredClone(apps[0]) as unknown as Record<string, unknown>;
}

test('V1.5 Fix 01: deep runtime validators reject empty/malformed nested FM02-FM07, collections, foreign keys, and ownership anomalies', () => {
  const validApp = getSampleApplication();
  const validatedValid = validateCitizenApplication(validApp, 'OW_CIT_APP_002');
  assert.equal(validatedValid.applicationId, validApp.applicationId);

  // Empty {} formData must fail
  const emptyFormApp = structuredClone(validApp);
  emptyFormApp.formData = {};
  assert.throws(
    () => validateCitizenApplication(emptyFormApp, 'OW_CIT_APP_002'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );

  // Unexpected null on required nested fm02 field or invalid enum must fail
  const badEnumApp = structuredClone(validApp);
  ((badEnumApp.formData as Record<string, unknown>).fm02 as Record<string, unknown>).fm02_gender = 'INVALID_GENDER';
  assert.throws(
    () => validateCitizenApplication(badEnumApp, 'OW_CIT_APP_002'),
    /invalid enum value for "fm02_gender"/i
  );

  const nullFieldApp = structuredClone(validApp);
  ((nullFieldApp.formData as Record<string, unknown>).fm03 as Record<string, unknown>).fm03_passport_number = null;
  assert.throws(
    () => validateCitizenApplication(nullFieldApp, 'OW_CIT_APP_002'),
    /requires string field "fm03_passport_number"/i
  );

  // Malformed document version / slotCode in nested documents[] must fail
  const badDocApp = structuredClone(validApp);
  (badDocApp.documents as Record<string, unknown>[])[0].version = 0;
  assert.throws(
    () => validateCitizenApplication(badDocApp, 'OW_CIT_APP_002'),
    /version must be >= 1/i
  );

  // Malformed timeline office must fail
  const badTimelineApp = structuredClone(validApp);
  (badTimelineApp.timeline as Record<string, unknown>[])[0].office = 'UNKNOWN_OFFICE';
  assert.throws(
    () => validateCitizenApplication(badTimelineApp, 'OW_CIT_APP_002'),
    /invalid enum value for "office"/i
  );

  // EvidenceRequest parent mismatch must fail
  const badEvidenceApp = structuredClone(validApp);
  badEvidenceApp.evidenceRequests = [
    {
      requestId: 'ev-1',
      applicationId: 'other-app-id',
      createdAt: '2026-12-01T10:00:00Z',
      dueDate: '2026-12-20T10:00:00Z',
      office: 'BD_OFFICE',
      status: 'OPEN',
      reasonEn: 'Need clear scan',
      reasonBn: 'স্পষ্ট স্ক্যান প্রয়োজন',
      requiredSlots: ['DOC_PASSPORT_BIO'],
      allowReopenedCorrection: false,
    },
  ];
  assert.throws(
    () => validateCitizenApplication(badEvidenceApp, 'OW_CIT_APP_002'),
    /does not match parent/i
  );

  // Nested reports & findings outcome validation
  const badReportFindingApp = structuredClone(validApp);
  badReportFindingApp.reports = [
    {
      reportId: 'rep-bad-1',
      applicationId: String(validApp.applicationId),
      applicationCode: String(validApp.applicationCode),
      applicantNameEn: 'Ariful Islam',
      applicantNameBn: 'আরিফুল ইসলাম',
      version: 1,
      status: 'RELEASED',
      issuedAt: '2026-12-05T10:00:00Z',
      officeOrigin: 'SERBIA_OFFICE',
      verificationSummaryEn: 'Summary',
      verificationSummaryBn: 'সারাংশ',
      findings: [
        {
          checkNameEn: 'Identity',
          checkNameBn: 'পরিচয়',
          outcome: 'UNKNOWN_OUTCOME',
          detailEn: 'Detail',
          detailBn: 'বিস্তারিত',
        },
      ],
      downloadToken: 'tok-1',
    },
  ];
  assert.throws(
    () => validateCitizenApplication(badReportFindingApp, 'OW_CIT_APP_002'),
    /invalid enum value for "outcome"/i
  );

  // Invalid allowedAction must fail
  const badActionApp = structuredClone(validApp);
  badActionApp.allowedActions = ['ADMIN_FORCE_APPROVE'];
  assert.throws(
    () => validateCitizenApplication(badActionApp, 'OW_CIT_APP_002'),
    /invalid allowedAction/i
  );

  // Ownership anomalies: COMPANY without submittedByCompanyId, INDIVIDUAL with submittedByCompanyId
  const companyMissingId = structuredClone(validApp);
  companyMissingId.ownerAccountType = 'COMPANY';
  delete companyMissingId.submittedByCompanyId;
  assert.throws(
    () => validateCitizenApplication(companyMissingId, 'OW_CIT_APP_002'),
    /submittedByCompanyId/i
  );

  const indWithCompanyId = structuredClone(validApp);
  indWithCompanyId.ownerAccountType = 'INDIVIDUAL';
  indWithCompanyId.submittedByCompanyId = 'comp-rogue';
  assert.throws(
    () => validateCitizenApplication(indWithCompanyId, 'OW_CIT_APP_002'),
    /must not carry submittedByCompanyId/i
  );

  // Negative PaymentOrder amount must fail
  assert.throws(
    () =>
      validatePaymentOrder(
        {
          paymentId: 'pay-1',
          orderReference: 'ORD-1',
          applicationId: 'app-1',
          amountBdt: -100,
          serviceFeeBdt: 1000,
          verificationFeeBdt: 0,
          currency: 'BDT',
          status: 'ORDER_CREATED',
          createdAt: '2026-12-01T00:00:00Z',
          expiresAt: '2026-12-02T00:00:00Z',
        },
        'OW_CIT_PAY_001'
      ),
    /non-negative/i
  );

  // ReferenceDataset broken parent foreign key & empty acceptedMimeTypes must fail
  assert.throws(
    () =>
      validateReferenceDataset(
        {
          divisions: [{ code: 'DHK', nameEn: 'Dhaka', nameBn: 'ঢাকা' }],
          districts: [{ code: 'DHK-01', divisionCode: 'MISSING', nameEn: 'Dhaka', nameBn: 'ঢাকা' }],
          upazilas: [],
          trades: [],
          serbiaCities: [],
          documentSlots: [],
        },
        'OW_CIT_REF_001'
      ),
    /unknown divisionCode/i
  );

  assert.throws(
    () =>
      validateReferenceDataset(
        {
          divisions: [{ code: 'DHK', nameEn: 'Dhaka', nameBn: 'ঢাকা' }],
          districts: [{ code: 'DHK-01', divisionCode: 'DHK', nameEn: 'Dhaka', nameBn: 'ঢাকা' }],
          upazilas: [],
          trades: [],
          serbiaCities: [],
          documentSlots: [
            { slotCode: 'DOC_PASSPORT_BIO', required: true, acceptedMimeTypes: [], maxSizeMb: 5 },
          ],
        },
        'OW_CIT_REF_001'
      ),
    /acceptedMimeTypes/i
  );

  // Hosted /help shape with `body` + `publishedAt` maps cleanly
  const hostedHelp = validateHostedHelpResponse(
    {
      items: [
        {
          contentId: 'cnt-1',
          title: 'Pre-departure Safety',
          locale: 'EN',
          status: 'PUBLISHED',
          body: 'Verify employer permit before travel.',
          publishedAt: '2026-12-13T04:11:26.755951+00:00',
        },
      ],
      total: 1,
    },
    'OW_CIT_PUBLIC_001'
  );
  assert.equal(hostedHelp.items[0].body, 'Verify employer permit before travel.');
  const mappedArticles = validateWellbeingArticles(hostedHelp, 'OW_CIT_PUBLIC_001');
  assert.equal(mappedArticles[0].summaryEn, 'Verify employer permit before travel.');
});

test('V1.5 Fix 01: httpClient validates envelope meta/requestId and blocks HTTP 204 / empty 2xx validator bypass', async () => {
  // Valid meta envelope passes
  const okData = unwrapApiResponseEnvelope<{ hello: string }>(
    {
      data: { hello: 'world' },
      meta: {
        contractVersion: '1.1',
        requestId: 'req-123',
        serverTime: '2026-12-13T10:00:00Z',
      },
    },
    'OW_CIT_PUBLIC_001'
  );
  assert.deepEqual(okData, { hello: 'world' });

  // Malformed meta (missing contractVersion / bad serverTime / missing requestId) fails
  assert.throws(
    () =>
      unwrapApiResponseEnvelope(
        {
          data: { hello: 'world' },
          meta: { contractVersion: '', serverTime: '2026-12-13T10:00:00Z', requestId: 'req-1' },
        },
        'OW_CIT_PUBLIC_001'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );
  assert.throws(
    () =>
      unwrapApiResponseEnvelope(
        {
          data: { hello: 'world' },
          meta: { contractVersion: '1.1', serverTime: 'not-a-date', requestId: 'req-1' },
        },
        'OW_CIT_PUBLIC_001'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );

  // httpClient source must have zero raw `return unwrapped as TResponse` casts
  const httpClientSrc = fs.readFileSync(
    path.join(WORKSPACE_ROOT, 'src/api/client/httpClient.ts'),
    'utf8'
  );
  assert.equal(/return\s+unwrapped\s+as\s+TResponse/.test(httpClientSrc), false);

  const originalFetch = globalThis.fetch;
  try {
    // Non-void endpoint returning HTTP 204 must be rejected cleanly
    globalThis.fetch = async () => new Response(null, { status: 204 });
    await assert.rejects(
      () =>
        executeRemoteHttpRequest({
          contract: CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
          baseUrlOverride: 'https://api.example.test',
          pathParams: { applicationId: 'app-1' },
          responseValidator: validateCitizenApplication,
        }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );

    // Non-void endpoint returning empty 200 body must be rejected cleanly
    globalThis.fetch = async () => new Response('', { status: 200 });
    await assert.rejects(
      () =>
        executeRemoteHttpRequest({
          contract: CITIZEN_API_OPERATIONS.APP_GET_DETAIL,
          baseUrlOverride: 'https://api.example.test',
          pathParams: { applicationId: 'app-1' },
          responseValidator: validateCitizenApplication,
        }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );

    // Explicit expectVoid endpoint succeeds on HTTP 204 and JSON envelope {}
    globalThis.fetch = async () => new Response(null, { status: 204 });
    await executeRemoteHttpRequest<void>({
      contract: CITIZEN_API_OPERATIONS.AUTH_LOGOUT,
      baseUrlOverride: 'https://api.example.test',
      expectVoid: true,
      responseValidator: validateVoidResponse,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('V1.5 Fix 02 & Fix 03: release gate blocks certified production when hosted checks are BLOCKED/SKIPPED/FAIL, aligns versions, and reconciles 36 operations', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(WORKSPACE_ROOT, 'package.json'), 'utf8')) as {
    version: string;
    scripts: Record<string, string>;
  };
  assert.equal(pkg.version, '3.2.2');
  assert.equal(APP_VERSION, 'R3.2.2');
  assert.equal(APP_REVISION, 'B01-V1.6');
  assert.ok(pkg.scripts['verify:release-gate']);

  const viteCfg = fs.readFileSync(path.join(WORKSPACE_ROOT, 'vite.config.ts'), 'utf8');
  assert.match(viteCfg, /version:\s*'R3\.2\.2'/);
  assert.match(viteCfg, /revision:\s*'B01-V1\\.6'/);
  assert.match(viteCfg, /certifiedRelease/);

  const workflowYml = fs.readFileSync(
    path.join(WORKSPACE_ROOT, '.github/workflows/citizen-pages.yml'),
    'utf8'
  );
  assert.match(workflowYml, /"version": "R3\.2\.2"/);
  assert.match(workflowYml, /"revision": "B01-V1\\.6"/);
  assert.match(workflowYml, /verify:release-gate -- --channel=certified-production/);
  assert.match(workflowYml, /deploy_preview:/);
  assert.match(workflowYml, /deploy_certified_production:/);

  // Certified release fails closed with exitCode=1 when production API returns 404 NOT_FOUND
  const mockFetch404: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('owbd-api-acceptance/help')) {
      return new Response(
        JSON.stringify({
          data: {
            items: [
              {
                contentId: 'c-1',
                title: 'Notice',
                locale: 'EN',
                status: 'PUBLISHED',
                body: 'Guidance text',
                publishedAt: '2026-12-13T04:11:26.755951+00:00',
              },
            ],
            total: 1,
          },
          meta: {
            contractVersion: '1.1',
            requestId: 'req-help-1',
            serverTime: '2026-12-13T10:00:00Z',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(
      JSON.stringify({ code: 'NOT_FOUND', message: 'Requested function was not found' }),
      { status: 404, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const certifiedBlocked = await evaluateLiveReleaseGate({
    channel: 'certified-production',
    env: {},
    fetchImpl: mockFetch404,
  });
  assert.equal(certifiedBlocked.exitCode, 1);
  assert.equal(certifiedBlocked.report.certifiedReleasePermitted, false);
  assert.equal(certifiedBlocked.report.checks.hostedPublicHelpContract, 'PASS');
  assert.equal(certifiedBlocked.report.checks.hostedProductionApiAvailability, 'BLOCKED');
  assert.equal(certifiedBlocked.report.evaluation.overallStatus, 'BLOCKED_PENDING_HOSTED_BACKEND');

  const previewAllowed = await evaluateLiveReleaseGate({
    channel: 'preview',
    env: {},
    fetchImpl: mockFetch404,
  });
  assert.equal(previewAllowed.exitCode, 0);
  assert.equal(previewAllowed.report.certifiedReleasePermitted, false);
  assert.equal(previewAllowed.report.releaseChannel, 'preview');

  const fullPassReport = buildReleaseGateReport({
    channel: 'certified-production',
    checks: {
      localUnitAndSecurity: 'PASS',
      hostedPublicHelpContract: 'PASS',
      hostedProductionApiAvailability: 'PASS',
      hostedManagedAuthFlows: 'PASS',
      hostedSessionRestoreAndLogout: 'PASS',
    },
  });
  assert.equal(fullPassReport.exitCode, 0);
  assert.equal(fullPassReport.report.certifiedReleasePermitted, true);

  // API registry reconciliation invariants: 36 operations, 32 standalone authoritative + 4 composite null
  const allOps = Object.values(CITIZEN_API_OPERATIONS);
  assert.equal(allOps.length, 36);
  const nonNullPaths = allOps.filter((op) => op.authoritativePath !== null);
  const nullPaths = allOps.filter((op) => op.authoritativePath === null);
  assert.equal(nonNullPaths.length, 32);
  assert.equal(nullPaths.length, 4);

  const a18Gap = ALL_BACKEND_HANDOFF_GAPS.find((g) => g.operationId === 'OW_CIT_CLAIM_002');
  assert.ok(a18Gap);
  assert.match(a18Gap.observedFailure, /401 UNAUTHENTICATED/i);
});

test('B01: public Supabase help does not send JSON as workspace context', () => {
  const headers = buildContractRequestHeaders({
    contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
    baseUrl: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api',
    hasBody: false,
  });
  assert.equal(headers['x-owbd-context'], undefined);
  assert.equal(headers.Authorization, undefined);
});

test('B01: acceptance-only URL cannot receive hosted credentials or certify production', async () => {
  const seen: string[] = [];
  const r = await evaluateLiveReleaseGate({
    channel: 'certified-production',
    env: {
      VITE_API_BASE_URL: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api-candidate',
      VITE_SUPABASE_URL: 'https://kxnwyeqyutuedowmrjll.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'test-public-key',
      OWBD_HOSTED_CITIZEN_TEST_TOKEN: 'test-only-token',
    },
    fetchImpl: async (input, init) => {
      seen.push(String(input));
      assert.equal(new Headers(init?.headers).has('authorization'), false);
      return new Response(
        JSON.stringify({
          data: {
            items: [
              {
                contentId: 'notice',
                title: 'Test',
                locale: 'EN',
                status: 'PUBLISHED',
                body: 'Test notice',
                publishedAt: '2026-12-13T00:00:00Z',
              },
            ],
            total: 1,
          },
          meta: {
            contractVersion: '1.1',
            requestId: 'mock-help',
            serverTime: '2026-12-13T00:00:00Z',
          },
        }),
        { status: 200 }
      );
    },
  });
  assert.equal(r.exitCode, 1);
  assert.equal(r.report.checks.hostedProductionApiAvailability, 'BLOCKED');
  assert.ok(seen.every((url) => url.includes('/owbd-api-acceptance/help')));
});

test('B01: successful provider and A78 reads do not certify unexecuted authentication lifecycle', async () => {
  const r = await evaluateLiveReleaseGate({
    channel: 'certified-production',
    env: {
      VITE_API_BASE_URL: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api',
      VITE_SUPABASE_URL: 'https://kxnwyeqyutuedowmrjll.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'test-public-key',
      OWBD_HOSTED_CITIZEN_TEST_TOKEN: 'test-only-token',
    },
    fetchImpl: async (input) => {
      const url = String(input);
      const data = url.endsWith('/auth/v1/user')
        ? { id: 'synthetic-subject' }
        : url.endsWith('/session/access')
          ? {
              data: {
                subjectId: 'synthetic-subject',
                activeRoles: ['CITIZEN'],
                allowedWorkspaces: ['CITIZEN'],
              },
            }
          : {
              data: {
                items: [
                  {
                    contentId: 'notice',
                    title: 'Test',
                    locale: 'EN',
                    status: 'PUBLISHED',
                    body: 'Test notice',
                    publishedAt: '2026-12-13T00:00:00Z',
                  },
                ],
                total: 1,
              },
              meta: {
                contractVersion: '1.1',
                requestId: 'mock-help',
                serverTime: '2026-12-13T00:00:00Z',
              },
            };
      return new Response(JSON.stringify(data), { status: 200 });
    },
  });
  assert.equal(r.report.checks.hostedProductionApiAvailability, 'PASS');
  assert.equal(r.report.checks.hostedManagedAuthFlows, 'BLOCKED');
  assert.equal(r.report.checks.hostedSessionRestoreAndLogout, 'BLOCKED');
  assert.equal(r.report.certifiedReleasePermitted, false);
  assert.equal(r.exitCode, 1);
  const workflow = fs.readFileSync(path.join(WORKSPACE_ROOT, '.github/workflows/citizen-pages.yml'), 'utf8');
  assert.match(
    workflow,
    /deploy_preview:\s*\n\s*if: github\.ref == 'refs\/heads\/main' && github\.event_name != 'pull_request' && needs\.build\.outputs\.release_channel == 'preview'/
  );
  assert.match(workflow, /\.releaseChannel == "preview" and \.certifiedRelease == false/);
});

test('B01 A77: scoped grant revocation precedes logout and a failed grant check never suppresses provider logout', async () => {
  const calls: string[] = [];
  await completeManagedLogout(
    async () => {
      calls.push('grants');
    },
    async () => {
      calls.push('provider');
    }
  );
  assert.deepEqual(calls, ['grants', 'provider']);
  calls.length = 0;
  await assert.rejects(
    () =>
      completeManagedLogout(
        async () => {
          calls.push('grants');
          throw new Error('transport');
        },
        async () => {
          calls.push('provider');
        }
      ),
    (error: unknown) => error instanceof ApiClientError && error.shape.code === 'UNAVAILABLE'
  );
  assert.deepEqual(calls, ['grants', 'provider']);
});

test('B01 A77: require actual grant revocation confirmation and never send token to non-production origins', async () => {
  const cfg = {
    apiBaseUrl: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api',
    supabaseAnonKey: 'test-public',
  };
  const meta = {
    contractVersion: '1.1',
    requestId: 'synthetic-revoke',
    serverTime: '2026-12-13T00:00:00Z',
  };
  let sent = 0;
  await revokeManagedSessionGrants('test-token', cfg, async (input, init) => {
    sent++;
    assert.equal(String(input), cfg.apiBaseUrl + '/session/revoke-file-grants');
    assert.equal(init?.method, 'POST');
    assert.equal(init?.body, '{}');
    assert.equal(init?.redirect, 'error');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-token');
    return new Response(JSON.stringify({ data: { accepted: true }, meta }), { status: 200 });
  });
  assert.equal(sent, 1);
  for (const data of [{}, { accepted: false }, null]) {
    await assert.rejects(() =>
      revokeManagedSessionGrants(
        'test-token',
        cfg,
        async () => new Response(JSON.stringify({ data, meta }), { status: 200 })
      )
    );
  }
  await assert.rejects(() =>
    revokeManagedSessionGrants('test-token', { ...cfg, apiBaseUrl: cfg.apiBaseUrl + '-candidate' }, async () => {
      sent++;
      throw new Error('must not call');
    })
  );
  assert.equal(sent, 1);
});

test('Citizen mutation request keys conform to FINAL R3 UUID contract without embedded business identifiers', () => {
  const keys = Array.from({ length: 128 }, () => createIdempotencyKey('private-business-reference'));
  for (const key of keys) {
    assert.match(key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  }
  assert.equal(new Set(keys).size, keys.length);
});

test('A77 missing production API config cannot certify file grant revocation and provider logout still runs', async () => {
  let providerCalls = 0;
  let networkCalls = 0;
  await assert.rejects(
    () =>
      completeManagedLogout(
        () =>
          revokeManagedSessionGrants(
            'test-token',
            { apiBaseUrl: '', supabaseAnonKey: 'test-public' },
            async () => {
              networkCalls++;
              throw new Error('must not call');
            }
          ),
        async () => {
          providerCalls++;
        }
      ),
    (error: unknown) => error instanceof ApiClientError && error.shape.code === 'UNAVAILABLE'
  );
  assert.equal(providerCalls, 1);
  assert.equal(networkCalls, 0);
});

test('A65/A66 exact Rev30 notice transport, strict page and acknowledgement validation', () => {
  const list = CITIZEN_API_OPERATIONS.NOTIF_LIST;
  const read = CITIZEN_API_OPERATIONS.NOTIF_MARK_READ;
  assert.equal(list.path, '/me/notices');
  assert.equal(read.path, '/me/notices/:notificationId/read');
  assert.equal(read.method, 'POST');
  assert.equal(read.requiresIdempotency, true);
  assert.equal(CITIZEN_API_OPERATIONS.NOTIF_MARK_ALL_READ.path, read.path);
  const id = '1b9d3510-7a88-46cb-a916-a3a3de19e8d8';
  const notice = {
    noticeId: id,
    type: 'PAYMENT',
    title: 'Payment',
    body: 'Confirmed',
    createdAt: '2026-12-14T00:00:00Z',
  };
  assert.equal(validateHostedNoticePage({ items: [notice], total: 1 }, 'A65').items[0].noticeId, id);
  assert.throws(() => validateHostedNoticePage({ items: [notice], total: 0 }, 'A65'));
  assert.throws(() => validateHostedNoticePage({ items: [], total: 1, nextCursor: 'x' }, 'A65'));
  assert.throws(() => validateNoticeReadConfirmation(notice, 'A66', id));
  const readNotice = { ...notice, readAt: '2026-12-14T00:01:00Z' };
  assert.doesNotThrow(() => validateNoticeReadConfirmation(readNotice, 'A66', id));
  assert.throws(() => validateNoticeReadConfirmation(readNotice, 'A66', 'different'));
});

test('A20/A85 canonical preference version and same-account readback are required', () => {
  const id = '12345678-1234-4234-8234-123456789abc';
  const before = validateHostedAccountPreferences(
    { accountId: id, revision: 3, status: 'ACTIVE', preferredLanguage: 'EN', allowedActions: ['A20'] },
    'A85'
  );
  const after = validateHostedAccountPreferences({ ...before, revision: 4, preferredLanguage: 'BN' }, 'A20');
  assert.doesNotThrow(() => confirmHostedPreferenceWrite(before, after, after, 'BN', 'A20'));
  assert.throws(() => confirmHostedPreferenceWrite(before, after, before, 'BN', 'A20'));
  assert.throws(() =>
    confirmHostedPreferenceWrite(
      before,
      after,
      { ...after, accountId: '12345678-1234-4234-8234-123456789abd' },
      'BN',
      'A20'
    )
  );
  assert.throws(() => validateHostedAccountPreferences({ ...before, revision: 0 }, 'A85'));
  assert.throws(() => validateHostedAccountPreferences({ ...before, preferredLanguage: 'SR' }, 'A85'));
  const contract = CITIZEN_API_OPERATIONS.PROFILE_UPDATE;
  assert.equal(contract.path, '/me/preferences');
  assert.equal(contract.method, 'PATCH');
  const wire = buildWireTransportPayload(contract, { preferredLanguage: 'BN' }, undefined, id, before.revision);
  assert.deepEqual(wire.effectiveBody, { preferredLanguage: 'BN', expectedVersion: 3, requestKey: id });
});

test('Hosted public guidance refuses a fabricated publication timestamp', () => {
  assert.throws(() =>
    validateWellbeingArticles(
      {
        total: 1,
        items: [
          {
            contentId: 'test',
            title: 'Guidance',
            locale: 'EN',
            status: 'PUBLISHED',
            body: 'Public information',
          },
        ],
      },
      'OW_CIT_PUBLIC_001'
    )
  );
});

test('A62 scoped catalog uses exact bilingual identity, version, parent and enabled state', () => {
  const row = {
    set: 'project_district',
    code: 'PBD-D01-01',
    label: 'Barguna',
    parentCode: 'PBD-D01',
    version: 'OWBD-OPTIONS-1.1',
    order: 1,
    enabled: true,
  };
  const en = validateHostedReferencePage({ items: [row], total: 1 }, 'A62');
  const bn = validateHostedReferencePage({ items: [{ ...row, label: 'বরগুনা' }], total: 1 }, 'A62');
  assert.deepEqual(mergeHostedReferenceLocales(en.items, bn.items, 'A62'), [
    { code: row.code, labelEn: row.label, labelBn: 'বরগুনা' },
  ]);
  assert.throws(() =>
    mergeHostedReferenceLocales(en.items, [{ ...bn.items[0], parentCode: 'wrong-parent' }], 'A62')
  );
  assert.throws(() =>
    mergeHostedReferenceLocales(en.items, [{ ...bn.items[0], version: 'different-version' }], 'A62')
  );
  assert.throws(() => validateHostedReferencePage({ items: [], total: 1, nextCursor: 'invalid' }, 'A62'));
  assert.deepEqual(
    mergeHostedReferenceLocales([{ ...row, enabled: false }], [{ ...row, label: 'বরগুনা', enabled: false }], 'A62'),
    []
  );
});
