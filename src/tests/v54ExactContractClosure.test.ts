import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiClientError, unwrapApiResponseEnvelope } from '../api/client/httpClient';
import {
  buildCanonicalA02DraftBody,
  CANONICAL_A02_FIELD_ALLOWLIST,
  clearAllStableDraftRequestKeys,
  normalizeCaseViewToApplicationInput,
  resolvePublishedNoticeVersion,
  serializeCanonicalFM08Fields,
} from '../api/contracts/canonicalFieldMapper';
import {
  validateAuthClaimRecoveryResponse,
  validateClaimActivationAccountView,
  validateCompanyCitizenDetailResponse,
  validateCompanyCitizenPage,
  validateEvidenceRequestResponseView,
  validateCitizenApplication,
} from '../api/contracts/runtimeValidators';
import {
  citizenApi,
  clearSessionAccountContext,
  registerSessionAccountContext,
} from '../api/endpoints/citizenApi';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { createEmptyApplicationForm } from '../utilities/validation';
import type { CitizenApplication, CompanyRosterCitizenCreatePayload, EvidenceResponseDocumentReference } from '../api/contracts/types';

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

function makeCaseView(caseId: string, reference: string, revision: number) {
  const versionSuffix = String(revision).padStart(12, '0');
  return {
    caseId,
    reference,
    applicationVersionId: `00000000-0000-4000-8000-${versionSuffix}`,
    revision,
    entryChannel: 'CITIZEN',
    status: 'DRAFT',
    fields: {},
    documents: [],
    allowedActions: ['A02'],
    current: true,
  };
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

test('V5.4 Batch D (A02): canonical FM03-FM05 mutations only (FM02 server-fixed), no FM07, contactRoute FM03-only, upazila stripping, revision chaining, stable retry requestKey, and CaseView adaptation', async () => {
  clearAllStableDraftRequestKeys();
  const sampleApp = makeSampleApp({ revision: 2 });
  sampleApp.formData.fm05.fm05_application_comments = 'Synthetic canonical draft comment';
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
    // Match the installed SQL CaseView response instead of a legacy caseCode/version fixture.
    return makeEnvelope(makeCaseView(sampleApp.applicationId, sampleApp.applicationCode, rev));
  }) as typeof fetch;

  try {
    const saved = await citizenApi.saveDraft(
      'tok-v54-a02',
      sampleApp.applicationId,
      sampleApp.formData,
      2,
      { baseUrlOverride: PROD_BASE_URL, contactRoute: 'EMAIL' }
    );
    assert.equal(saved.revision, 5);
    assert.deepEqual(
      calls.map((c) => c.body.formId),
      ['FM03', 'FM04', 'FM05'],
      'Default A02 saveDraft must dispatch only client-editable canonical sections and never FM02 or FM07'
    );
    assert.deepEqual(
      calls.map((c) => c.body.expectedVersion),
      [2, 3, 4],
      'Each canonical section PATCH must chain the returned revision'
    );

    // contactRoute allowed strictly on FM03
    assert.equal(calls[0].body.contactRoute, 'EMAIL');
    assert.equal(calls[1].body.contactRoute, undefined);
    assert.equal(calls[2].body.contactRoute, undefined);

    // Excluded workspace aliases must not leak; address values use exact canonical FieldMap IDs.
    const fm03Fields = calls[0].body.fields as Record<string, unknown>;
    assert.equal('fm04_present_upazila' in fm03Fields, false);
    assert.equal('fm04_permanent_upazila' in fm03Fields, false);
    assert.equal('fm04_same_as_present' in fm03Fields, false);
    assert.equal(fm03Fields['F-0330'], sampleApp.formData.fm04.fm04_present_division);
    assert.equal('fm04_permanent_division' in fm03Fields, false);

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
          { baseUrlOverride: PROD_BASE_URL, formId: 'FM02', contactRoute: 'SMS' as never }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );

    // FM02 rejects without dispatch; editable FM03 retries reuse the same UUID requestKey.
    const retryKeys: string[] = [];
    let attempt = 0;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      attempt += 1;
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      retryKeys.push(String(body.requestKey));
      if (attempt === 1) {
        throw new TypeError('Simulated lost response network drop');
      }
      return makeEnvelope(makeCaseView(sampleApp.applicationId, sampleApp.applicationCode, 7));
    }) as typeof fetch;

    await assert.rejects(() =>
      citizenApi.saveDraft('tok-v54-a02', sampleApp.applicationId, sampleApp.formData, 6, {
        baseUrlOverride: PROD_BASE_URL,
        formId: 'FM02',
      })
    );
    assert.equal(retryKeys.length, 0, 'FM02 must be rejected before network dispatch');
    await assert.rejects(() =>
      citizenApi.saveDraft('tok-v54-a02', sampleApp.applicationId, sampleApp.formData, 6, {
        baseUrlOverride: PROD_BASE_URL,
        formId: 'FM03',
      })
    );
    const recovered = await citizenApi.saveDraft(
      'tok-v54-a02',
      sampleApp.applicationId,
      sampleApp.formData,
      6,
      { baseUrlOverride: PROD_BASE_URL, formId: 'FM03' }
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
    if (method === 'GET' && new URL(url).pathname.endsWith(`/cases/${sampleApp.applicationId}`)) {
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
        responseDocument: {
          fileId: '33333333-3333-4333-8333-333333333333',
          fieldId: 'F-0474',
          parentType: 'REQUEST_RESPONSE',
          parentId: 'req-v54-01',
          parentVersion: 1,
        },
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
    assert.ok(new URL(calls[1].url).pathname.endsWith(`/cases/${sampleApp.applicationId}`));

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

test('V5.4 Batch H (OW13-A04, A05, A06, H04): strict 4-field POST /company/citizens + editable canonical draft transfer, Page<CitizenRow>, { citizen, cases: Page<CaseRow> }, and fail-closed PATCH', async () => {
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
          ...makeCaseView('case-ow13-01', 'OWBD-2026-OW1301', 1),
          companyId: 'comp-dhaka-01',
          citizenId: 'cit-ow13-01',
        },
      });
    }
    if (method === 'PATCH' && url.endsWith('/cases/case-ow13-01/draft')) {
      caseRev += 1;
      return makeEnvelope({
        ...makeCaseView('case-ow13-01', 'OWBD-2026-OW1301', caseRev),
        companyId: 'comp-dhaka-01',
        citizenId: 'cit-ow13-01',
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

    // H01 Positive: strict 4-field POST /company/citizens + editable canonical FM03 draft transfer
    const created = await citizenApi.createCompanyRosterCitizen(
      'tok-v54-comp',
      rosterPayload,
      UUID_KEY_1,
      { baseUrlOverride: PROD_BASE_URL }
    );
    assert.equal(created.citizen.citizenId, 'cit-ow13-01');
    assert.equal(created.case?.applicationId, 'case-ow13-01');
    assert.equal(created.case?.revision, 2);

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

    // Identity, passport and contact aliases must be transferred only through canonical FM03.
    const transferCalls = calls.filter((call) => call.method === 'PATCH' && call.url.endsWith('/draft'));
    assert.deepEqual(
      transferCalls.map((c) => c.body?.formId),
      ['FM03']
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
    const listUrl = calls.find((call) => call.method === 'GET' && call.url.includes('/company/citizens?'))!.url;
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
    const detailUrl = calls.find((call) => call.method === 'GET' && call.url.includes('/company/citizens/cit-ow13-01'))!.url;
    assert.ok(detailUrl.includes('casesCursor=cursor-case-p1'));
    assert.ok(detailUrl.includes('casesLimit=5'));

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

test('FM08 A27 emits only F-0473 and one request-scoped F-0474 file ID, then reads the case back', async () => {
  const fileId = '33333333-3333-4333-8333-333333333333';
  assert.deepEqual(serializeCanonicalFM08Fields({ responseNote: 'Information response' }), {
    'F-0473': 'Information response',
  });
  assert.deepEqual(serializeCanonicalFM08Fields({
    responseNote: 'Information response', responseDocumentId: fileId,
  }), {
    'F-0473': 'Information response',
    'F-0474': fileId,
  });
  assert.throws(() => serializeCanonicalFM08Fields({
    responseNote: 'Information response', responseDocumentId: 'not-a-uuid',
  }));
  assert.throws(() => serializeCanonicalFM08Fields({ responseNote: 'x'.repeat(2001) }));

  const sampleApp = makeSampleApp();
  const originalFetch = globalThis.fetch;
  let submitBody: Record<string, unknown> | undefined;
  let calls = 0;
  const scopedDocument = {
    fileId,
    fieldId: 'F-0474',
    parentType: 'REQUEST_RESPONSE',
    parentId: 'request-fm08',
    parentVersion: 3,
  } as const;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls += 1;
    const url = new URL(String(input));
    if (url.pathname.endsWith('/me/requests/request-fm08/response')) {
      submitBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return makeEnvelope({
        requestId: 'request-fm08',
        caseId: sampleApp.applicationId,
        status: 'SUBMITTED',
        version: 2,
      });
    }
    if (url.pathname.endsWith(`/cases/${sampleApp.applicationId}`) && init?.method === 'GET') {
      return makeEnvelope({
        caseId: sampleApp.applicationId,
        reference: sampleApp.applicationCode,
        applicationVersionId: '44444444-4444-4444-8444-444444444444',
        revision: 4,
        status: 'EVIDENCE_REQUESTED',
        fields: {},
        documents: [],
        allowedActions: ['A27'],
      });
    }
    return makeEnvelope({}, 404);
  }) as typeof fetch;
  try {
    await assert.rejects(
      () => citizenApi.submitEvidenceRequestResponse(
        'tok-valid-fm08',
        sampleApp.applicationId,
        'request-fm08',
        'Information response',
        3,
        UUID_KEY_1,
        {
          baseUrlOverride: PROD_BASE_URL,
          responseDocument: { ...scopedDocument, parentId: 'request-other' },
        }
      ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );
    assert.equal(calls, 0, 'A27 must reject a document attached to a different REQUEST_RESPONSE parent before network dispatch');

    const updated = await citizenApi.submitEvidenceRequestResponse(
      'tok-valid-fm08',
      sampleApp.applicationId,
      'request-fm08',
      'Information response',
      3,
      UUID_KEY_1,
      { baseUrlOverride: PROD_BASE_URL, responseDocument: scopedDocument }
    );
    assert.equal(updated.updatedCase?.applicationId, sampleApp.applicationId);
    assert.equal(calls, 2);
    assert.deepEqual(submitBody, {
      fields: { 'F-0473': 'Information response', 'F-0474': fileId },
      expectedVersion: 3,
      requestKey: UUID_KEY_1,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('A04/A05 evidence upload is bound to REQUEST_RESPONSE and returns the authoritative parent version', async () => {
  const stageUrl = 'https://kxnwyeqyutuedowmrjll.supabase.co/storage/v1/object/upload/private/evidence/stage-01';
  const originalFetch = globalThis.fetch;
  const captured: Array<{ url: string; method: string; body?: Record<string, unknown>; headers?: Headers }> = [];
  const file = new File(['hello'], 'evidence.pdf', { type: 'application/pdf' });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const headers = new Headers(init?.headers);
    const rawBody = init?.body;
    const body = typeof rawBody === 'string' ? JSON.parse(rawBody) as Record<string, unknown> : undefined;
    captured.push({ url, method, body, headers });
    if (url.endsWith('/uploads/stage')) {
      return makeEnvelope({
        stageId: 'stage-01',
        expiresAt: '2099-01-01T00:00:00.000Z',
        uploadUrl: stageUrl,
        maxBytes: 100,
        requiredHeaders: { contentType: 'application/pdf' },
      });
    }
    if (url === stageUrl) return new Response(null, { status: 200 });
    if (url.endsWith('/uploads/stage-01/attach')) {
      return makeEnvelope({
        fileId: '66666666-6666-4666-8666-666666666666',
        linkId: '77777777-7777-4777-8777-777777777777',
        fieldId: 'F-0474',
        filename: 'evidence.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 5,
        sha256: '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
        status: 'ATTACHED',
        version: 1,
        allowedActions: ['UNLINK'],
        parentVersion: 4,
      });
    }
    return makeEnvelope({}, 404);
  }) as typeof fetch;
  try {
    const attachment = await citizenApi.uploadEvidenceResponseDocument(
      'tok-request-response-upload',
      'request-01',
      3,
      file,
      { baseUrlOverride: PROD_BASE_URL }
    );
    assert.equal(attachment.fieldId, 'F-0474');
    assert.equal(attachment.parentType, 'REQUEST_RESPONSE');
    assert.equal(attachment.parentId, 'request-01');
    assert.equal(attachment.parentVersion, 4);
    assert.equal(captured.length, 3);
    assert.deepEqual(captured[0].body, {
      parentType: 'REQUEST_RESPONSE',
      parentId: 'request-01',
      expectedVersion: 3,
      fieldId: 'F-0474',
      filename: 'evidence.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 5,
      sha256: '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
      requestKey: captured[0].body?.requestKey,
    });
    assert.match(String(captured[0].body?.requestKey), /^[0-9a-f-]{36}$/i);
    assert.deepEqual(captured[2].body, {
      expectedVersion: 3,
      requestKey: captured[2].body?.requestKey,
    });
    assert.match(String(captured[2].body?.requestKey), /^[0-9a-f-]{36}$/i);
    assert.equal(captured[1].headers?.get('content-type'), 'application/pdf');
    assert.equal(captured[1].headers?.has('authorization'), false);
    assert.equal(captured[1].headers?.has('apikey'), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('A02 canonical field groups and CaseView normalization keep server-only facts absent', () => {
  const formData = createEmptyApplicationForm();
  formData.fm02.fm03_given_names = 'Kamrul Hasan';
  formData.fm02.fm03_surname = 'Rahman';
  formData.fm02.fm03_current_nationalities = ['BGD', 'SRB'];
  formData.fm03.fm03_passport_type = 'DIPLOMATIC';
  formData.fm04.fm03_contact_route = 'EMAIL';
  formData.fm05.fm05_serbia_employer_name = 'Belgrade Works';
  formData.fm05.fm04_salary_currency = 'RSD';
  formData.fm05.fm05_expected_monthly_salary_eur = '125000.50';
  formData.fm05.fm05_application_comments = 'Synthetic test comment';

  assert.throws(() => buildCanonicalA02DraftBody({ formId: 'FM02', formData }));
  assert.deepEqual(buildCanonicalA02DraftBody({ formId: 'FM03', formData, contactRoute: 'EMAIL' }), {
    formId: 'FM03',
    fields: {
      'F-0005': 'Kamrul Hasan',
      'F-0003': 'Rahman',
      'F-0010': ['BGD', 'SRB'],
      'F-0016': 'DIPLOMATIC',
    },
    contactRoute: 'EMAIL',
  });
  const fm04 = buildCanonicalA02DraftBody({ formId: 'FM04', formData });
  assert.equal(fm04.fields['F-0091'], 'Belgrade Works');
  assert.equal(fm04.fields['F-0111'], '125000.50');
  assert.equal(fm04.fields['F-0799'], 'RSD');
  assert.equal(fm04.fields['R7X01'], undefined);
  assert.deepEqual(buildCanonicalA02DraftBody({ formId: 'FM05', formData }).fields, {
    'F-0267': 'Synthetic test comment',
  });

  // CaseView values are a baseline only: edited values win, and clearing an
  // existing value serializes SQL null rather than an invalid empty string.
  const edited = createEmptyApplicationForm();
  edited.fm02.fm03_given_names = 'Edited name';
  edited.fm02.fm03_current_nationalities = [];
  edited.fm03.fm03_passport_type = '';
  edited.fm04.fm04_mobile_number = '';
  edited.fm05.fm05_serbia_employer_name = '';
  edited.fm05.fm05_expected_monthly_salary_eur = '';
  edited.fm05.fm04_salary_currency = '';
  edited.fm05.fm05_application_comments = '';
  edited.canonicalDraftFields = {
    FM03: {
      'F-0005': 'Original name',
      'F-0010': ['BD', 'RS'],
      'F-0016': 'ORDINARY',
      'F-0068': '+8801712345678',
    },
    FM04: {
      'F-0091': 'Original employer',
      'F-0111': '125000',
      'F-0799': 'RSD',
    },
    FM05: { 'F-0267': 'Original comment' },
  };
  assert.deepEqual(buildCanonicalA02DraftBody({ formId: 'FM03', formData: edited }).fields, {
    'F-0005': 'Edited name',
    'F-0010': [],
    'F-0016': null,
    'F-0068': null,
  });
  assert.deepEqual(buildCanonicalA02DraftBody({ formId: 'FM04', formData: edited }).fields, {
    'F-0091': null,
    'F-0111': null,
    'F-0799': null,
  });
  assert.deepEqual(buildCanonicalA02DraftBody({ formId: 'FM05', formData: edited }).fields, {
    'F-0267': null,
  });
  assert.throws(() => {
    edited.fm05.fm05_expected_monthly_salary_eur = '0';
    edited.fm05.fm04_salary_currency = 'RSD';
    buildCanonicalA02DraftBody({ formId: 'FM04', formData: edited });
  });
  assert.throws(() => {
    edited.fm05.fm05_expected_monthly_salary_eur = '1.234';
    buildCanonicalA02DraftBody({ formId: 'FM04', formData: edited });
  });

  const raw = {
    caseId: 'case-canonical-01',
    reference: 'OWBD-CAN-0001',
    applicationVersionId: '55555555-5555-4555-8555-555555555555',
    revision: 2,
    status: 'DRAFT',
    fields: {},
    documents: [],
    allowedActions: ['A02'],
  };
  const normalized = normalizeCaseViewToApplicationInput(raw) as Record<string, unknown>;
  assert.equal('ownerAccountType' in normalized, false);
  assert.equal('ownerUserId' in normalized, false);
  assert.equal('paymentStatus' in normalized, false);
  assert.equal('isLocked' in normalized, false);
  assert.equal('createdAt' in normalized, false);
  assert.equal('updatedAt' in normalized, false);
  const validated = validateCitizenApplication(raw, 'A17');
  assert.equal(validated.applicationId, 'case-canonical-01');
  assert.equal(validated.projectionPartial, true);
  assert.equal(validated.ownerAccountType, undefined);
  assert.equal(validated.paymentStatus, undefined);
  assert.equal(validated.isLocked, undefined);
  assert.equal(validated.createdAt, undefined);
});



test('Rev41 A02 field groups stay canonical and FM08 remains on the A27 contract', () => {
  assert.deepEqual(CANONICAL_A02_FIELD_ALLOWLIST, {
    FM02: ['F-0029', 'F-0320', 'F-0321'],
    FM03: [
      'F-0005', 'F-0003', 'F-0004', 'F-0710', 'F-0006', 'F-0008', 'F-0009',
      'F-0011', 'F-0068', 'F-0069', 'F-0016', 'F-0017', 'F-0018', 'F-0217',
      'F-0019', 'F-0107', 'F-0020', 'F-0021', 'F-0336', 'F-0330', 'F-0331',
      'F-0334', 'F-0335', 'F-0010',
    ],
    FM04: ['F-0091', 'F-0122', 'F-0244', 'F-0123', 'F-0137', 'F-0139', 'F-0140', 'F-0110', 'F-0111', 'F-0799', 'R7X01'],
    FM05: ['F-0267'],
  });
  assert.deepEqual(
    serializeCanonicalFM08Fields({
      responseNote: 'Approved response text',
      responseDocumentId: '33333333-3333-4333-8333-333333333333',
    }),
    {
      'F-0473': 'Approved response text',
      'F-0474': '33333333-3333-4333-8333-333333333333',
    }
  );
});

test('A27 rejects F-0474 references with an invalid request parent, field, version, or UUID before dispatch', async () => {
  const sampleApp = makeSampleApp();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  const good = {
    fileId: '33333333-3333-4333-8333-333333333333',
    fieldId: 'F-0474',
    parentType: 'REQUEST_RESPONSE',
    parentId: 'request-parent-check',
    parentVersion: 3,
  } as const;
  const invalidReferences = [
    { ...good, parentType: 'APPLICATION_DRAFT' },
    { ...good, parentId: 'another-request' },
    { ...good, fieldId: 'F-0260' },
    { ...good, fileId: 'not-a-uuid' },
    { ...good, parentVersion: 2 },
  ] as unknown as EvidenceResponseDocumentReference[];

  globalThis.fetch = (async () => {
    calls += 1;
    return makeEnvelope({});
  }) as typeof fetch;
  try {
    for (const responseDocument of invalidReferences) {
      await assert.rejects(
        () =>
          citizenApi.submitEvidenceRequestResponse(
            'tok-valid-fm08-parent-check',
            sampleApp.applicationId,
            'request-parent-check',
            'Information response',
            3,
            UUID_KEY_1,
            { baseUrlOverride: PROD_BASE_URL, responseDocument }
          ),
        (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
      );
    }
    assert.equal(calls, 0, 'A27 must reject wrong parent scope before network dispatch');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('A27 full-app responses must carry matching authoritative request state without client fallbacks', async () => {
  const sampleApp = makeSampleApp();
  const originalFetch = globalThis.fetch;
  const requestId = 'request-full-app-response';
  let calls = 0;
  let responseApp: CitizenApplication = { ...sampleApp, evidenceRequests: [] };
  const makeFullAppResponse = (status: 'OPEN' | 'SUBMITTED', version?: number): CitizenApplication => ({
    ...sampleApp,
    evidenceRequests: [
      {
        requestId,
        applicationId: sampleApp.applicationId,
        createdAt: '2026-12-14T10:00:00.000Z',
        dueDate: '2026-12-20T10:00:00.000Z',
        office: 'SERBIA_OFFICE',
        status,
        reasonEn: 'Please provide the evidence response.',
        reasonBn: 'Please provide the evidence response.',
        requiredSlots: [],
        allowReopenedCorrection: false,
        ...(version !== undefined ? { version } : {}),
      },
    ],
  });
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calls += 1;
    const url = new URL(String(input));
    if (url.pathname.endsWith(`/me/requests/${requestId}/response`)) {
      return makeEnvelope(responseApp);
    }
    return makeEnvelope({}, 404);
  }) as typeof fetch;
  const submit = () =>
    citizenApi.submitEvidenceRequestResponse(
      'tok-valid-fm08-full-app',
      sampleApp.applicationId,
      requestId,
      'Information response',
      3,
      UUID_KEY_2,
      { baseUrlOverride: PROD_BASE_URL }
    );

  try {
    await assert.rejects(
      submit(),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );

    responseApp = makeFullAppResponse('OPEN', 4);
    await assert.rejects(
      submit(),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );

    responseApp = makeFullAppResponse('SUBMITTED', 4);
    const accepted = await submit();
    assert.equal(accepted.status, 'SUBMITTED');
    assert.equal(accepted.version, 4);
    assert.equal(accepted.applicantResponseNote, undefined, 'missing server response text stays unavailable');
    assert.equal(accepted.updatedCase?.applicationId, sampleApp.applicationId);
    assert.equal(calls, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('CaseView does not derive lifecycle timestamps from F-0323/F-0325 FieldMap values', () => {
  const raw = {
    caseId: 'case-caseview-time-01',
    reference: 'OWBD-CASEVIEW-TIME-01',
    applicationVersionId: '55555555-5555-4555-8555-555555555555',
    revision: 2,
    status: 'DRAFT',
    fields: {
      'F-0323': '2026-12-01T10:00:00.000Z',
      'F-0325': '2026-12-02T10:00:00.000Z',
    },
    documents: [],
    allowedActions: ['A02'],
  };
  const normalized = normalizeCaseViewToApplicationInput(raw) as Record<string, unknown>;
  assert.equal('createdAt' in normalized, false);
  assert.equal('submittedAt' in normalized, false);

  const caseViewTimestamps = normalizeCaseViewToApplicationInput({
    ...raw,
    createdAt: '2026-12-03T10:00:00.000Z',
    submittedAt: '2026-12-04T10:00:00.000Z',
  }) as Record<string, unknown>;
  assert.equal(caseViewTimestamps.createdAt, '2026-12-03T10:00:00.000Z');
  assert.equal(caseViewTimestamps.submittedAt, '2026-12-04T10:00:00.000Z');
});

test('Response envelope accepts additive backendVersion metadata and remains compatible with older meta', () => {
  const data = { accepted: true };
  const baseMeta = {
    contractVersion: '1.1',
    requestId: 'req-backend-version',
    serverTime: '2026-12-15T00:00:00.000Z',
  };
  assert.deepEqual(
    unwrapApiResponseEnvelope(
      { data, meta: { ...baseMeta, backendVersion: 'owbd-api-v2' } },
      'A27'
    ),
    data
  );
  assert.deepEqual(unwrapApiResponseEnvelope({ data, meta: baseMeta }, 'A27'), data);
});
