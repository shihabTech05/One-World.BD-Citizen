import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClientError } from '../api/client/httpClient';
import {
  clearAllStableDraftRequestKeys,
  resolvePublishedNoticeVersion,
  serializeCanonicalFM08Fields,
} from '../api/contracts/canonicalFieldMapper';
import {
  validateAuthClaimRecoveryResponse,
  validateClaimActivationAccountView,
  validateCompanyCitizenDetailResponse,
  validateCompanyCitizenPage,
  validateEvidenceRequestResponseView,
} from '../api/contracts/runtimeValidators';
import {
  citizenApi,
  clearSessionAccountContext,
  registerSessionAccountContext,
} from '../api/endpoints/citizenApi';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import type { CitizenApplication, CompanyRosterCitizenCreatePayload } from '../api/contracts/types';

const PROD_BASE_URL = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
const UUID_KEY_1 = '11111111-1111-4111-8111-111111111111';
const UUID_KEY_2 = '22222222-2222-4222-8222-222222222222';
const ACCOUNT_UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function makeEnvelope(data: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      data,
      meta: {
        requestId: 'req-v54-001',
        serverTime: '2026-12-14T10:00:00.000Z',
        contractVersion: '1.0.0',
      },
    }),
    {
      status,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

function makeSampleApp(overrides?: Partial<CitizenApplication>): CitizenApplication {
  devSandboxServer.reset();
  const base = devSandboxServer.listApplications(
    devSandboxServer.login('ariful.islam@example.test', 'dev-synthetic-pass').accessToken
  )[0];
  return {
    ...base,
    ...overrides,
  };
}

test('V5.4 Batch B (A19): preserves exact opaque token bytes, consumes AccountView (ACTIVE), and rejects PENDING_ACTIVATION or missing token', async () => {
  const origFetch = globalThis.fetch;
  const captured: Array<{ url: string; method: string; body: Record<string, unknown>; auth: string | null }> = [];
  const opaqueMixedCaseToken = 'opaque_TokEn-9aBcDeFgHiJk_2026.xYz=';

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    captured.push({
      url: String(input),
      method: (init?.method ?? 'GET').toUpperCase(),
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {},
      auth: headers.get('authorization'),
    });
    return makeEnvelope({
      accountId: ACCOUNT_UUID,
      revision: 2,
      status: 'ACTIVE',
      clientRef: 'OWBD-CL-2026-0091',
      preferredLanguage: 'EN',
      allowedActions: ['CREATE_CASE', 'VIEW_CASE'],
    });
  }) as typeof fetch;

  try {
    const result = await citizenApi.claimAndActivateCitizen(
      { token: opaqueMixedCaseToken },
      UUID_KEY_1,
      { baseUrlOverride: PROD_BASE_URL, accessToken: 'bearer-v54-a19' }
    );

    assert.equal(captured.length, 1);
    assert.equal(captured[0].method, 'POST');
    assert.ok(captured[0].url.endsWith('/account/activation/claim'));
    assert.equal(captured[0].auth, 'Bearer bearer-v54-a19');
    assert.deepEqual(captured[0].body, {
      token: opaqueMixedCaseToken,
      requestKey: UUID_KEY_1,
    });
    assert.ok(result.accountView);
    assert.equal(result.accountView.accountId, ACCOUNT_UUID);
    assert.equal(result.accountView.status, 'ACTIVE');
    assert.equal(result.accountView.revision, 2);

    // Must NOT substitute unverified claimCode when token is absent remotely
    await assert.rejects(
      () =>
        citizenApi.claimAndActivateCitizen(
          { claimCode: 'CLM-2026-9910' },
          UUID_KEY_2,
          { baseUrlOverride: PROD_BASE_URL, accessToken: 'bearer-v54-a19' }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );

    // Must reject PENDING_ACTIVATION AccountView fail-closed
    assert.throws(
      () =>
        validateClaimActivationAccountView(
          {
            accountId: ACCOUNT_UUID,
            revision: 1,
            status: 'PENDING_ACTIVATION',
            preferredLanguage: 'EN',
            allowedActions: [],
          },
          'OW_CIT_CLAIM_001'
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('V5.4 Batch C (A18): exact { clientRef, requestKey } wire body and zero fabricated cooldownSeconds', async () => {
  const origFetch = globalThis.fetch;
  const capturedBodies: Record<string, unknown>[] = [];

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof init?.body === 'string') {
      capturedBodies.push(JSON.parse(init.body) as Record<string, unknown>);
    }
    // Real AcceptedView without cooldownSeconds
    return makeEnvelope({ accepted: true });
  }) as typeof fetch;

  try {
    const res = await citizenApi.recoverClaimActivation(
      { clientReference: 'CLM-2026-9910' },
      UUID_KEY_1,
      { baseUrlOverride: PROD_BASE_URL }
    );
    assert.equal(res.accepted, true);
    assert.equal(res.cooldownSeconds, undefined, 'Must never fabricate cooldownSeconds when backend omits it');
    assert.deepEqual(capturedBodies[0], {
      clientRef: 'CLM-2026-9910',
      requestKey: UUID_KEY_1,
    });

    assert.throws(
      () => validateAuthClaimRecoveryResponse({ accepted: true, cooldownSeconds: -5 }, 'OW_CIT_CLAIM_002'),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('V5.4 Batch D (A02): canonical FM02-FM05 only (no FM07), contactRoute FM03-only, upazila stripping, revision chaining, stable retry requestKey, and CaseView adaptation', async () => {
  clearAllStableDraftRequestKeys();
  const sampleApp = makeSampleApp({ revision: 2 });
  sampleApp.formData.fm04.fm04_present_upazila = 'Dhanmondi';
  sampleApp.formData.fm04.fm04_permanent_upazila = 'Sadar';
  sampleApp.formData.fm04.fm04_same_as_present = true;

  const origFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: Record<string, unknown> }> = [];
  let rev = 2;

  registerSessionAccountContext({
    accessToken: 'tok-v54-a02',
    accountContext: 'INDIVIDUAL',
    user: { accountType: 'INDIVIDUAL' } as never,
  });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
    calls.push({
      url: String(input),
      method: (init?.method ?? 'GET').toUpperCase(),
      body,
    });
    rev += 1;
    // Canonical backend CaseView projection (uses caseId + version instead of full CitizenApplication)
    return makeEnvelope({
      caseId: sampleApp.applicationId,
      caseCode: sampleApp.applicationCode,
      status: 'DRAFT',
      version: rev,
      createdAt: sampleApp.createdAt,
      updatedAt: '2026-12-14T10:15:00.000Z',
    });
  }) as typeof fetch;

  try {
    const saved = await citizenApi.saveDraft(
      'tok-v54-a02',
      sampleApp.applicationId,
      sampleApp.formData,
      2,
      { baseUrlOverride: PROD_BASE_URL, contactRoute: 'EMAIL' }
    );
    assert.equal(saved.revision, 6);
    assert.deepEqual(
      calls.map((c) => c.body.formId),
      ['FM02', 'FM03', 'FM04', 'FM05'],
      'Default A02 saveDraft must strictly dispatch FM02..FM05 and never FM07'
    );
    assert.deepEqual(
      calls.map((c) => c.body.expectedVersion),
      [2, 3, 4, 5],
      'Each canonical section PATCH must chain the returned revision'
    );

    // contactRoute allowed strictly on FM03
    assert.equal(calls[0].body.contactRoute, undefined);
    assert.equal(calls[1].body.contactRoute, 'EMAIL');
    assert.equal(calls[2].body.contactRoute, undefined);
    assert.equal(calls[3].body.contactRoute, undefined);

    // Excluded UI-only FM04 keys must be stripped
    const fm04Fields = calls[2].body.fields as Record<string, unknown>;
    assert.equal('fm04_present_upazila' in fm04Fields, false);
    assert.equal('fm04_permanent_upazila' in fm04Fields, false);
    assert.equal('fm04_same_as_present' in fm04Fields, false);
    assert.equal(fm04Fields.fm04_permanent_division, sampleApp.formData.fm04.fm04_present_division);

    // Negative: FM07 MUST be rejected before network dispatch
    await assert.rejects(
      () =>
        citizenApi.saveDraft(
          'tok-v54-a02',
          sampleApp.applicationId,
          sampleApp.formData,
          6,
          { baseUrlOverride: PROD_BASE_URL, formId: 'FM07' as never }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );

    // Negative: contactRoute on FM02 MUST be rejected before network dispatch
    await assert.rejects(
      () =>
        citizenApi.saveDraft(
          'tok-v54-a02',
          sampleApp.applicationId,
          sampleApp.formData,
          6,
          { baseUrlOverride: PROD_BASE_URL, formId: 'FM02', contactRoute: 'SMS' }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );

    // Stable UUID requestKey persisted across lost-response network retry
    const retryKeys: string[] = [];
    let attempt = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      attempt += 1;
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      retryKeys.push(String(body.requestKey));
      if (attempt === 1) {
        throw new TypeError('Simulated lost response network drop');
      }
      return makeEnvelope({
        caseId: sampleApp.applicationId,
        caseCode: sampleApp.applicationCode,
        status: 'DRAFT',
        version: 7,
        createdAt: sampleApp.createdAt,
        updatedAt: '2026-12-14T10:20:00.000Z',
      });
    }) as typeof fetch;

    await assert.rejects(() =>
      citizenApi.saveDraft('tok-v54-a02', sampleApp.applicationId, sampleApp.formData, 6, {
        baseUrlOverride: PROD_BASE_URL,
        formId: 'FM02',
      })
    );
    const recovered = await citizenApi.saveDraft(
      'tok-v54-a02',
      sampleApp.applicationId,
      sampleApp.formData,
      6,
      { baseUrlOverride: PROD_BASE_URL, formId: 'FM02' }
    );
    assert.equal(recovered.revision, 7);
    assert.equal(retryKeys.length, 2);
    assert.equal(retryKeys[0], retryKeys[1], 'Lost-response retry MUST reuse exact stable UUID requestKey');
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-v54-a02');
    clearAllStableDraftRequestKeys();
  }
});

test('V5.4 Batch E (A08 & Live Notice Resolution): resolves published consent & authority notice versions from GET /help', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    makeEnvelope({
      items: [
        {
          contentId: '328b547e-9b3c-4c2b-8d3a-476ceac1d217',
          category: 'NOTICE',
          locale: 'EN',
          status: 'PUBLISHED',
          title: 'Citizen representation acknowledgement',
          version: 3,
          revision: 3,
        },
        {
          contentId: 'dbbf52c5-19f8-48a2-8cdf-1488c7547397',
          category: 'NOTICE',
          locale: 'EN',
          status: 'PUBLISHED',
          title: 'Demonstration application consent',
          version: 2,
          revision: 2,
        },
      ],
      total: 2,
    })) as typeof fetch;

  try {
    const notices = await citizenApi.getPublishedNotices(undefined, 'en', {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(notices.length, 2);
    const consent = resolvePublishedNoticeVersion(notices, 'CONSENT');
    const authority = resolvePublishedNoticeVersion(notices, 'AUTHORITY');
    assert.equal(consent?.versionToken, 'v2');
    assert.equal(authority?.versionToken, 'v3');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('V5.4 Batch F (A27): validates RequestView response and executes authorized A17 case readback refresh', async () => {
  const sampleApp = makeSampleApp({ status: 'BD_OFFICE_INTAKE', revision: 4 });
  const origFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: Record<string, unknown> | null }> = [];

  registerSessionAccountContext({
    accessToken: 'tok-v54-a27',
    accountContext: 'INDIVIDUAL',
    user: { accountType: 'INDIVIDUAL' } as never,
  });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ url, method, body });

    if (method === 'POST' && url.endsWith('/me/requests/req-v54-01/response')) {
      return makeEnvelope({
        requestId: 'req-v54-01',
        caseId: sampleApp.applicationId,
        status: 'RESPONDED',
        version: 2,
        respondedAt: '2026-12-14T10:30:00.000Z',
        applicantResponseNote: 'Uploaded clear passport bio page.',
      });
    }
    if (method === 'GET' && url.endsWith(`/cases/${sampleApp.applicationId}`)) {
      return makeEnvelope(sampleApp);
    }
    return makeEnvelope({}, 404);
  }) as typeof fetch;

  try {
    const view = await citizenApi.submitEvidenceRequestResponse(
      'tok-v54-a27',
      sampleApp.applicationId,
      'req-v54-01',
      'Uploaded clear passport bio page.',
      1,
      UUID_KEY_1,
      {
        baseUrlOverride: PROD_BASE_URL,
        replacementSlotDocuments: ['33333333-3333-4333-8333-333333333333'],
      }
    );

    assert.equal(view.requestId, 'req-v54-01');
    assert.equal(view.status, 'SUBMITTED');
    assert.equal(view.version, 2);
    assert.equal(view.updatedCase?.applicationId, sampleApp.applicationId);

    assert.equal(calls.length, 2, 'A27 RequestView MUST be followed by authorized A17 case readback');
    assert.equal(calls[0].method, 'POST');
    assert.ok(calls[0].url.endsWith('/me/requests/req-v54-01/response'));
    assert.equal(calls[0].body?.expectedVersion, 1);
    assert.equal(calls[0].body?.requestKey, UUID_KEY_1);
    assert.deepEqual(calls[0].body?.fields, {
      'F-0473': 'Uploaded clear passport bio page.',
      'F-0474': '33333333-3333-4333-8333-333333333333',
    });
    assert.equal(calls[1].method, 'GET');
    assert.ok(calls[1].url.endsWith(`/cases/${sampleApp.applicationId}`));

    // Negative: mismatched requestId rejected fail-closed
    assert.throws(
      () =>
        validateEvidenceRequestResponseView(
          { requestId: 'req-other', caseId: sampleApp.applicationId, status: 'SUBMITTED', version: 2 },
          'OW_CIT_EVD_001',
          'req-v54-01'
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-v54-a27');
  }
});

test('V5.4 Batch H (OW13-A04, A05, A06, H04): strict 4-field POST /company/citizens + FM02-FM05 draft transfer, Page<CitizenRow>, { citizen, cases: Page<CaseRow> }, and fail-closed PATCH', async () => {
  const origFetch = globalThis.fetch;
  const calls: Array<{ url: string; method: string; body: Record<string, unknown> | null; headers: Headers }> = [];
  let caseRev = 1;

  registerSessionAccountContext({
    accessToken: 'tok-v54-comp',
    accountContext: 'COMPANY',
    user: { accountType: 'COMPANY', companyId: 'comp-dhaka-01' } as never,
  });

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ url, method, body, headers });

    if (method === 'POST' && url.endsWith('/company/citizens')) {
      return makeEnvelope({
        citizen: {
          citizenId: 'cit-ow13-01',
          companyId: 'comp-dhaka-01',
          clientRef: 'OWBD-CIT-2026-01',
          status: 'PRE_ENROLLMENT',
          revision: 1,
          createdAt: '2026-12-14T11:00:00.000Z',
        },
        case: {
          caseId: 'case-ow13-01',
          caseCode: 'OWBD-2026-OW1301',
          companyId: 'comp-dhaka-01',
          citizenId: 'cit-ow13-01',
          status: 'DRAFT',
          version: 1,
          createdAt: '2026-12-14T11:00:00.000Z',
          updatedAt: '2026-12-14T11:00:00.000Z',
        },
      });
    }
    if (method === 'PATCH' && url.endsWith('/cases/case-ow13-01/draft')) {
      caseRev += 1;
      return makeEnvelope({
        caseId: 'case-ow13-01',
        caseCode: 'OWBD-2026-OW1301',
        companyId: 'comp-dhaka-01',
        citizenId: 'cit-ow13-01',
        status: 'DRAFT',
        version: caseRev,
        createdAt: '2026-12-14T11:00:00.000Z',
        updatedAt: '2026-12-14T11:01:00.000Z',
      });
    }
    if (method === 'GET' && url.includes('/company/citizens/cit-ow13-01')) {
      return makeEnvelope({
        citizen: {
          citizenId: 'cit-ow13-01',
          companyId: 'comp-dhaka-01',
          clientRef: 'OWBD-CIT-2026-01',
          passportMasked: 'A****5678',
          status: 'PRE_ENROLLMENT',
          revision: 2,
          createdAt: '2026-12-14T11:00:00.000Z',
        },
        cases: {
          items: [
            {
              caseId: 'case-ow13-01',
              caseCode: 'OWBD-2026-OW1301',
              status: 'DRAFT',
              version: 5,
              updatedAt: '2026-12-14T11:01:00.000Z',
            },
          ],
          total: 2,
          nextCursor: 'cursor-case-p2',
        },
      });
    }
    if (method === 'GET' && url.includes('/company/citizens?')) {
      return makeEnvelope({
        items: [
          {
            citizenId: 'cit-ow13-01',
            companyId: 'comp-dhaka-01',
            clientRef: 'OWBD-CIT-2026-01',
            passportMasked: 'A****5678',
            status: 'PRE_ENROLLMENT',
            caseCount: 1,
            createdAt: '2026-12-14T11:00:00.000Z',
          },
        ],
        total: 3,
        nextCursor: 'cursor-cit-p2',
      });
    }
    return makeEnvelope({}, 404);
  }) as typeof fetch;

  const rosterPayload: CompanyRosterCitizenCreatePayload = {
    fullNameEn: 'Kamrul Hasan',
    fullNameBn: 'কামরুল হাসান',
    passportNumber: 'A12345678',
    nidNumber: '1991123456789',
    phone: '+8801712345678',
    email: 'kamrul@example.test',
    tradeCategory: 'WELDER',
    authorityConfirmed: true,
    authorityNoticeVersion: 'v3',
    expectedVersion: 4,
  };

  try {
    // H01 Negative: missing expectedVersion MUST NOT default to 1
    await assert.rejects(
      () =>
        citizenApi.createCompanyRosterCitizen(
          'tok-v54-comp',
          { ...rosterPayload, expectedVersion: undefined },
          UUID_KEY_1,
          { baseUrlOverride: PROD_BASE_URL }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );
    assert.equal(calls.length, 0);

    // H01 Positive: strict 4-field POST /company/citizens + canonical FM02-FM05 draft transfer
    const created = await citizenApi.createCompanyRosterCitizen(
      'tok-v54-comp',
      rosterPayload,
      UUID_KEY_1,
      { baseUrlOverride: PROD_BASE_URL }
    );
    assert.equal(created.citizen.citizenId, 'cit-ow13-01');
    assert.equal(created.case?.applicationId, 'case-ow13-01');
    assert.equal(created.case?.revision, 5);

    // Verify POST /company/citizens body contains STRICTLY the 4 exact OW13-A04 keys (ZERO personal fields!)
    assert.equal(calls[0].method, 'POST');
    assert.ok(calls[0].url.endsWith('/company/citizens'));
    assert.equal(calls[0].headers.get('x-owbd-context'), 'COMPANY');
    assert.deepEqual(Object.keys(calls[0].body ?? {}).sort(), [
      'authorityConfirmed',
      'authorityNoticeVersion',
      'expectedVersion',
      'requestKey',
    ]);
    assert.equal(calls[0].body?.expectedVersion, 4);
    assert.equal(calls[0].body?.authorityConfirmed, true);
    assert.equal(calls[0].body?.authorityNoticeVersion, 'v3');
    assert.equal(calls[0].body?.requestKey, UUID_KEY_1);

    // Verify canonical FM02-FM05 draft transfer occurred on the new DRAFT case
    const transferCalls = calls.slice(1, 5);
    assert.deepEqual(
      transferCalls.map((c) => c.body?.formId),
      ['FM02', 'FM03', 'FM04', 'FM05']
    );

    // H02: OW13-A05 paginated list with locale, search, status, sort, limit, cursor & masked row
    const page = await citizenApi.listCompanyRosterPage('tok-v54-comp', undefined, {
      baseUrlOverride: PROD_BASE_URL,
      locale: 'bn',
      search: 'OWBD',
      status: 'PRE_ENROLLMENT',
      sort: 'created_desc',
      limit: 10,
      cursor: 'cursor-cit-p1',
    });
    assert.equal(page.total, 3);
    assert.equal(page.nextCursor, 'cursor-cit-p2');
    assert.equal(page.items[0].passportMasked, 'A****5678');
    const listUrl = calls[5].url;
    assert.ok(listUrl.includes('locale=BN'));
    assert.ok(listUrl.includes('search=OWBD'));
    assert.ok(listUrl.includes('status=PRE_ENROLLMENT'));
    assert.ok(listUrl.includes('sort=created_desc'));
    assert.ok(listUrl.includes('limit=10'));
    assert.ok(listUrl.includes('cursor=cursor-cit-p1'));

    // H03: OW13-A06 detail returning { citizen, cases: Page<CaseRow> } with separate case pagination
    const detail = await citizenApi.getCompanyRosterCitizenDetailWithCases(
      'tok-v54-comp',
      'cit-ow13-01',
      undefined,
      {
        baseUrlOverride: PROD_BASE_URL,
        locale: 'en',
        casesCursor: 'cursor-case-p1',
        casesLimit: 5,
      }
    );
    assert.equal(detail.citizen.citizenId, 'cit-ow13-01');
    assert.equal(detail.cases.items.length, 1);
    assert.equal(detail.cases.total, 2);
    assert.equal(detail.cases.nextCursor, 'cursor-case-p2');
    assert.ok(calls[6].url.includes('casesCursor=cursor-case-p1'));
    assert.ok(calls[6].url.includes('casesLimit=5'));

    // H04: remote roster PATCH stays fail-closed (503 UNAVAILABLE) with 0 extra network calls
    const countBeforePatch = calls.length;
    await assert.rejects(
      () =>
        citizenApi.updateCompanyRosterCitizen(
          'tok-v54-comp',
          'cit-ow13-01',
          {
            fullNameEn: 'Edited',
            fullNameBn: 'সম্পাদিত',
            passportNumber: 'A12345678',
            nidNumber: '1991123456789',
            phone: '+8801712345678',
            email: 'kamrul@example.test',
            tradeCategory: 'WELDER',
          },
          UUID_KEY_2,
          { baseUrlOverride: PROD_BASE_URL }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNAVAILABLE'
    );
    assert.equal(calls.length, countBeforePatch);

    // Negative validator checks for invalid page cursor / detail payload
    assert.throws(
      () => validateCompanyCitizenPage({ items: [], nextCursor: 'bad-cursor' }, 'OW_CIT_COMP_001'),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
    assert.throws(
      () =>
        validateCompanyCitizenDetailResponse(
          {
            citizen: {
              citizenId: 'cit-1',
              companyId: 'comp-1',
              clientRef: 'REF-1',
              status: 'ACTIVE',
              createdAt: '2026-12-14T11:00:00.000Z',
            },
            cases: { items: [], nextCursor: 'orphan-cursor' },
          },
          'OW_CIT_COMP_001'
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-v54-comp');
  }
});

test('FM08 SQL contract: reject aliases, conflicting text, multiple documents and non-UUID document IDs before remote dispatch', async () => {
  assert.deepEqual(serializeCanonicalFM08Fields({ responseNote: 'Information response' }), {
    'F-0473': 'Information response',
  });
  assert.throws(() => serializeCanonicalFM08Fields({
    responseNote: 'Information response', extraFields: { applicantResponseNote: 'unexpected' },
  }));
  assert.throws(() => serializeCanonicalFM08Fields({
    responseNote: 'Information response', extraFields: { 'F-0473': 'changed' },
  }));
  assert.throws(() => serializeCanonicalFM08Fields({
    responseNote: 'Information response', replacementSlotDocuments: ['not-a-uuid'],
  }));
  assert.throws(() => serializeCanonicalFM08Fields({
    responseNote: 'Information response',
    replacementSlotDocuments: ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'],
  }));
  assert.throws(() => serializeCanonicalFM08Fields({ responseNote: 'x'.repeat(2001) }));
  const sampleApp = makeSampleApp();
  const originalFetch = globalThis.fetch;
  let count = 0;
  globalThis.fetch = (async () => { count++; return makeEnvelope({}); }) as typeof fetch;
  try {
    await assert.rejects(() => citizenApi.submitEvidenceRequestResponse(
      'tok-invalid-fm08', sampleApp.applicationId, 'request-fm08', 'Information response',
      1, UUID_KEY_1, { baseUrlOverride: PROD_BASE_URL, fields: { unexpected: true } },
    ), (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR');
    assert.equal(count, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
