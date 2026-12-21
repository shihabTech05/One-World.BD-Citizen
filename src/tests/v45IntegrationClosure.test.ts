import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CITIZEN_API_OPERATIONS, getOperationContract } from '../api/contracts/operations';
import { CITIZEN_WORK_PACKAGE_MATRIX } from '../api/contracts/acceptanceMatrix';
import {
  validateClaimActivationResponse,
  validateHostedApplicationPage,
} from '../api/contracts/runtimeValidators';
import {
  citizenApi,
  clearSessionAccountContext,
  registerSessionAccountContext,
} from '../api/endpoints/citizenApi';
import { ApiClientError } from '../api/client/httpClient';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import type { CitizenApplication, VerificationReport } from '../api/contracts/types';

const WORKSPACE_ROOT = process.cwd();
const PROD_BASE_URL = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
const UUID_KEY = '22222222-3333-4444-8555-666666666666';

function makeEnvelope(data: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      data,
      meta: {
        contractVersion: '1.1',
        requestId: 'req-v45-test',
        serverTime: '2026-12-14T12:00:00.000Z',
      },
    }),
    {
      status,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

function makeApp(overrides: Partial<CitizenApplication> = {}): CitizenApplication {
  devSandboxServer.reset();
  const session = devSandboxServer.login('ariful.islam@example.test', 'dev-synthetic-pass');
  const base = structuredClone(devSandboxServer.listApplications(session.accessToken)[0]);
  const targetId = overrides.applicationId ?? base.applicationId;
  return {
    ...base,
    payment: base.payment ? { ...base.payment, applicationId: targetId } : undefined,
    evidenceRequests: base.evidenceRequests.map((req) => ({ ...req, applicationId: targetId })),
    reports: base.reports.map((rep) => ({ ...rep, applicationId: targetId })),
    ...overrides,
  };
}

test('V4.5 Batch A: .gitignore permanently blocks competing Bun lockfiles and npm package-lock.json is authoritative', () => {
  const gitignore = fs.readFileSync(path.join(WORKSPACE_ROOT, '.gitignore'), 'utf8');
  assert.match(gitignore, /^bun\.lock$/m);
  assert.match(gitignore, /^bun\.lockb$/m);
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'bun.lock')), false);
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'package-lock.json')), true);
});

test('V4.5 Batch C: listApplications exhaustively cursor-paginates GET /cases, rejects cursor cycles/mismatches, and feeds full-dataset dashboard KPIs', async () => {
  const appPage1 = makeApp({
    applicationId: 'app-pg-1',
    applicationCode: 'OWBD-2026-PG1',
    status: 'DRAFT',
    reports: [],
  });
  const appPage2A = makeApp({
    applicationId: 'app-pg-2a',
    applicationCode: 'OWBD-2026-PG2A',
    status: 'EVIDENCE_REQUESTED',
    reports: [],
  });
  const appPage2B = makeApp({
    applicationId: 'app-pg-2b',
    applicationCode: 'OWBD-2026-PG2B',
    status: 'REPORT_RELEASED',
    reports: [],
  });

  const origFetch = globalThis.fetch;
  const seenUrls: string[] = [];

  registerSessionAccountContext({
    accessToken: 'tok-v45-ind',
    accountContext: 'INDIVIDUAL',
    user: { accountType: 'INDIVIDUAL' } as never,
  });

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    seenUrls.push(url);
    const path = new URL(url).pathname;
    for (const app of [appPage1, appPage2A, appPage2B]) {
      if (path.endsWith('/cases/' + app.applicationId)) return makeEnvelope(app);
    }
    const index = (app: CitizenApplication) => ({ caseId: app.applicationId, reference: app.applicationCode });
    if (url.includes('cursor=cur-2')) return makeEnvelope({ items: [index(appPage2A), index(appPage2B)], total: 3 });
    return makeEnvelope({ items: [index(appPage1)], total: 3, nextCursor: 'cur-2' });
  }) as typeof fetch;

  try {
    const all = await citizenApi.listApplications('tok-v45-ind', undefined, {
      baseUrlOverride: PROD_BASE_URL,
      limit: 2,
    });
    assert.equal(all.length, 3);
    assert.deepEqual(
      all.map((a) => a.applicationId),
      ['app-pg-1', 'app-pg-2a', 'app-pg-2b']
    );
    assert.ok(seenUrls[0].includes('limit=2'));
    assert.ok(seenUrls[1].includes('cursor=cur-2'));

    // Dashboard KPIs MUST count page-2 items (never page-1 only)
    const summary = await citizenApi.getDashboardSummary('tok-v45-ind', undefined, {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(summary.totalApplications, 3);
    assert.equal(summary.draftCount, 1);
    assert.equal(summary.evidenceRequiredCount, 1);
    assert.equal(summary.releasedReportCount, 1);
    assert.equal(summary.activeCount, 2);

    // Cursor cycle must fail closed with UNEXPECTED_RESPONSE
    globalThis.fetch = (async () =>
      makeEnvelope({ items: [{ caseId: appPage1.applicationId, reference: appPage1.applicationCode }], total: 3, nextCursor: 'loop-cur' })) as typeof fetch;
    await assert.rejects(
      () =>
        citizenApi.listApplications('tok-v45-ind', undefined, {
          baseUrlOverride: PROD_BASE_URL,
        }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );

    // Invalid empty page with nextCursor rejected by validator
    assert.throws(
      () => validateHostedApplicationPage({ items: [], total: 2, nextCursor: 'bad' }, 'OW_CIT_APP_001'),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-v45-ind');
  }
});

test('V4.5 Batch D: Company roster remote mutations fail closed (UNAVAILABLE) with zero network calls and CompanyDashboardPage never fabricates 0', async () => {
  const origFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = (async () => {
    fetchCount += 1;
    return makeEnvelope({
      citizenId: 'cit-1',
      companyId: 'comp-1',
      fullNameEn: 'Test Worker',
      fullNameBn: 'টেস্ট কর্মী',
      passportNumber: 'A12345678',
      nidNumber: '19901234567890123',
      phone: '+8801711000001',
      email: 'worker@example.test',
      tradeCategory: 'WELDER',
      claimStatus: 'PRE_ENROLLMENT',
      activeApplicationCount: 0,
      revision: 1,
      createdAt: '2026-12-14T10:00:00.000Z',
      updatedAt: '2026-12-14T10:00:00.000Z',
    });
  }) as typeof fetch;

  registerSessionAccountContext({
    accessToken: 'tok-v45-comp',
    accountContext: 'COMPANY',
    user: { accountType: 'COMPANY' } as never,
  });

  try {
    // OW13-A04 strictly requires authoritative company expectedVersion before network dispatch
    await assert.rejects(
      () =>
        citizenApi.addCompanyRosterCitizen(
          'tok-v45-comp',
          {
            fullNameEn: 'Test Worker',
            fullNameBn: 'টেস্ট কর্মী',
            passportNumber: 'A12345678',
            nidNumber: '19901234567890123',
            phone: '+8801711000001',
            email: 'worker@example.test',
            tradeCategory: 'WELDER',
            authorityConfirmed: true,
            authorityNoticeVersion: 'v1.0-2026',
          },
          UUID_KEY,
          { baseUrlOverride: PROD_BASE_URL }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );

    await assert.rejects(
      () =>
        citizenApi.updateCompanyRosterCitizen(
          'tok-v45-comp',
          'cit-ros-001',
          {
            fullNameEn: 'Updated Worker',
            fullNameBn: 'আপডেটেড কর্মী',
            passportNumber: 'A12345678',
            nidNumber: '1234567890',
            phone: '+8801711000001',
            email: 'worker@example.test',
            tradeCategory: 'WELDER',
          },
          UUID_KEY,
          { baseUrlOverride: PROD_BASE_URL }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNAVAILABLE'
    );

    assert.equal(fetchCount, 0, 'Unpublished remote roster mutations must fail before network dispatch');

    const companyDashSource = fs.readFileSync(
      path.join(WORKSPACE_ROOT, 'src/features/company/CompanyDashboardPage.tsx'),
      'utf8'
    );
    assert.ok(companyDashSource.includes("summary.rosterCitizenCount ?? '—'"));
    assert.ok(companyDashSource.includes("summary.claimedCitizenCount ?? '—'"));
    assert.equal(companyDashSource.includes('summary.rosterCitizenCount ?? 0'), false);
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-v45-comp');
  }
});

test('V4.5 Batch E: A18 sends exact clientRef + requestKey without duplicate clientReference alias, and A19 enforces strict validation & activated INDIVIDUAL session', async () => {
  const origFetch = globalThis.fetch;
  const capturedBodies: Record<string, unknown>[] = [];

  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof init?.body === 'string') {
      capturedBodies.push(JSON.parse(init.body) as Record<string, unknown>);
    }
    return makeEnvelope({ accepted: true, cooldownSeconds: 60 });
  }) as typeof fetch;

  try {
    const rec = await citizenApi.recoverClaimActivation(
      { clientReference: 'CLM-2026-9910', passportNumber: 'E07219482' },
      UUID_KEY,
      { baseUrlOverride: PROD_BASE_URL }
    );
    assert.deepEqual(rec, { accepted: true, cooldownSeconds: 60 });
    assert.equal(capturedBodies.length, 1);
    const body = capturedBodies[0];
    assert.equal(body.clientRef, 'CLM-2026-9910');
    assert.equal('passportNumber' in body, false, 'A18 must send strictly { clientRef, requestKey }');
    assert.equal(body.requestKey, UUID_KEY);
    assert.equal('clientReference' in body, false, 'Duplicate clientReference alias must be removed');

    // A19 rejects invalid OTP format before any network call
    await assert.rejects(
      () =>
        citizenApi.claimAndActivateCitizen(
          {
            claimCode: 'CLM-2026-9910',
            passportNumber: 'E07219482',
            email: 'citizen@example.test',
            otpCode: '123',
          },
          UUID_KEY,
          { baseUrlOverride: PROD_BASE_URL }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );

    // validateClaimActivationResponse rejects unactivated or COMPANY session
    const baseSession = {
      sessionId: 'sess-claim-1',
      accessToken: 'tok-claim-1',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      accountContext: 'INDIVIDUAL',
      user: {
        userId: 'u-claim-1',
        accountType: 'INDIVIDUAL',
        fullNameEn: 'Claimed Citizen',
        fullNameBn: 'দাবিকৃত নাগরিক',
        email: 'citizen@example.test',
        phone: '+8801711223344',
        emailVerified: true,
        phoneVerified: true,
        accountActivated: false,
        preferredLanguage: 'en',
        permissions: ['CITIZEN_PORTAL_ACCESS'],
      },
    };
    assert.throws(
      () => validateClaimActivationResponse({ session: baseSession }, 'OW_CIT_CLAIM_001'),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('V4.5 Batch F: Approved simplified memory-only Managed Auth session design requires no cookie BFF and stores zero tokens in web storage', () => {
  const authProviderSrc = fs.readFileSync(
    path.join(WORKSPACE_ROOT, 'src/app/providers/AuthProvider.tsx'),
    'utf8'
  );
  const citizenApiSrc = fs.readFileSync(
    path.join(WORKSPACE_ROOT, 'src/api/endpoints/citizenApi.ts'),
    'utf8'
  );
  // Zero browser token persistence
  assert.equal(/localStorage\.setItem\([^)]*token/i.test(authProviderSrc), false);
  assert.equal(/sessionStorage\.setItem\([^)]*token/i.test(authProviderSrc), false);
  // Monotonic sessionGeneration & BroadcastChannel cross-tab sync preserved
  assert.ok(authProviderSrc.includes('sessionGeneration'));
  assert.ok(authProviderSrc.includes('BroadcastChannel'));
  // Approved simplified memory-only restoration fails closed to null without requiring a cookie BFF
  assert.ok(citizenApiSrc.includes('Approved simplified memory-only Managed Auth session lifecycle'));
});

test('V4.5 Batch G: A61 SR fetches EN without 422 or fabricated SR translations, and remote getReferenceDatasets composes live A62 catalogs without fabricating unpublished trades/cities', async () => {
  const origFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requestedUrls.push(url);
    assert.equal(new Headers(init?.headers).get('authorization'), null, 'Public A61/A62 must not send bearer token');

    if (url.includes('/help')) {
      const locale = url.includes('locale=BN') ? 'BN' : 'EN';
      return makeEnvelope({
        items: [
          {
            contentId: 'help-1',
            title: locale === 'BN' ? 'প্রাক-প্রস্থান নির্দেশিকা' : 'Pre-departure guidance',
            locale,
            status: 'PUBLISHED',
            body: locale === 'BN' ? 'বাংলা বিষয়বস্তু' : 'English guidance body',
            publishedAt: '2026-12-10T00:00:00.000Z',
          },
        ],
        total: 1,
      });
    }
    if (url.includes('/reference/project_division')) {
      const isBn = url.includes('locale=BN');
      return makeEnvelope({
        items: [{ set: 'project_division', code: 'DIV-DHK', label: isBn ? 'ঢাকা' : 'Dhaka', order: 1, version: '1.0', enabled: true }],
        total: 1,
      });
    }
    if (url.includes('/reference/project_district')) {
      const isBn = url.includes('locale=BN');
      return makeEnvelope({
        items: [{ set: 'project_district', code: 'DIS-DHK', parentCode: 'DIV-DHK', label: isBn ? 'ঢাকা' : 'Dhaka', order: 1, version: '1.0', enabled: true }],
        total: 1,
      });
    }
    if (url.includes('/reference/project_country')) {
      const isBn = url.includes('locale=BN');
      return makeEnvelope({
        items: [{ set: 'project_country', code: 'BD', label: isBn ? 'বাংলাদেশ' : 'Bangladesh', order: 1, version: '1.0', enabled: true }],
        total: 1,
      });
    }
    return makeEnvelope({ items: [], total: 0 });
  }) as typeof fetch;

  try {
    // SR UI queries EN backend content (zero locale=SR -> 422) and leaves titleSr undefined
    const srArticles = await citizenApi.getWellbeingContent(undefined, 'sr', {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(srArticles.length, 1);
    assert.equal(srArticles[0].titleEn, 'Pre-departure guidance');
    assert.equal(srArticles[0].titleSr, undefined);
    assert.ok(requestedUrls[0].includes('/help?locale=EN'));

    // BN UI queries BN backend content
    const bnArticles = await citizenApi.getWellbeingContent(undefined, 'bn', {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(bnArticles[0].titleBn, 'প্রাক-প্রস্থান নির্দেশিকা');
    assert.ok(requestedUrls[1].includes('/help?locale=BN'));

    // Remote getReferenceDatasets composes divisions, districts (with parentCode -> divisionCode), nationalities;
    // leaves unpublished trades and serbiaCities empty [] (zero fabricated fallback!)
    const ds = await citizenApi.getReferenceDatasets(undefined, 'en', 'tok-ignored', {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(ds.divisions.length, 1);
    assert.equal(ds.districts.length, 1);
    assert.equal(ds.districts[0].divisionCode, 'DIV-DHK');
    assert.equal(ds.nationalities?.length, 1);
    assert.deepEqual(ds.trades, []);
    assert.deepEqual(ds.serbiaCities, []);
    assert.ok(ds.documentSlots.length >= 5);

    // Unpublished trades set fails closed with UNAVAILABLE
    await assert.rejects(
      () =>
        citizenApi.getReferenceSet({ set: 'trades', locale: 'en' }, null, undefined, {
          baseUrlOverride: PROD_BASE_URL,
        }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNAVAILABLE'
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('V4.5/V5.2 Batch H: Remote A27 evidence response & sequential A02->A07->A08 reopened correction dispatch exact endpoints, while A70 requests are wired in UI', async () => {
  const sample = makeApp({ status: 'REOPENED_FOR_CORRECTION', isLocked: false, revision: 5 });
  const savedAfterDraft = { ...sample, revision: 6 };
  const finalizedApp = { ...sample, revision: 7, status: 'BD_OFFICE_INTAKE' as const, isLocked: true };
  const evidenceRespondedApp = {
    ...sample,
    revision: 6,
    status: 'BD_OFFICE_INTAKE' as const,
    isLocked: true,
    evidenceRequests: [
      {
        requestId: 'req-1',
        applicationId: sample.applicationId,
        createdAt: '2026-12-14T10:00:00.000Z',
        dueDate: '2026-12-20T10:00:00.000Z',
        office: 'SERBIA_OFFICE' as const,
        status: 'SUBMITTED' as const,
        reasonEn: 'Provide the requested evidence.',
        reasonBn: 'Provide the requested evidence.',
        requiredSlots: [],
        allowReopenedCorrection: false,
        version: 6,
      },
    ],
  };
  const calls: Array<{ url: string; method: string; body: Record<string, unknown> | null }> = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ url, method, body });
    if (url.endsWith(`/cases/${sample.applicationId}/draft`)) {
      return makeEnvelope(savedAfterDraft);
    }
    if (new URL(url).pathname.endsWith(`/cases/${sample.applicationId}/preview`)) {
      return makeEnvelope(savedAfterDraft);
    }
    if (url.endsWith('/me/requests/req-1/response')) {
      return makeEnvelope(evidenceRespondedApp);
    }
    return makeEnvelope(finalizedApp);
  }) as typeof fetch;

  registerSessionAccountContext({
    accessToken: 'tok-v45-evd',
    accountContext: 'INDIVIDUAL',
    user: { accountType: 'INDIVIDUAL' } as never,
  });

  try {
    // Short note rejected with VALIDATION_ERROR before any network call
    await assert.rejects(
      () =>
        citizenApi.respondToEvidenceRequest(
          'tok-v45-evd',
          sample.applicationId,
          'req-1',
          'ok',
          sample.revision,
          UUID_KEY,
          { baseUrlOverride: PROD_BASE_URL }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );
    assert.equal(calls.length, 0);

    // Reconciled A27 POST /me/requests/:requestId/response
    const respApp = await citizenApi.respondToEvidenceRequest(
      'tok-v45-evd',
      sample.applicationId,
      'req-1',
      'Uploaded updated high-resolution passport scan.',
      sample.revision,
      UUID_KEY,
      { baseUrlOverride: PROD_BASE_URL }
    );
    assert.equal(respApp.status, 'BD_OFFICE_INTAKE');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, 'POST');
    assert.ok(calls[0].url.endsWith('/me/requests/req-1/response'));
    assert.equal(
      (calls[0].body?.fields as Record<string, unknown>)?.['F-0473'],
      'Uploaded updated high-resolution passport scan.'
    );
    assert.equal(calls[0].body?.expectedVersion, sample.revision);
    assert.equal(calls[0].body?.requestKey, UUID_KEY);

    // Reconciled Citizen reopened correction resubmission: A02 PATCH /draft (FM05) -> A07 GET /preview -> A08 POST /finalize
    const corrApp = await citizenApi.resubmitReopenedCorrection(
      'tok-v45-evd',
      sample.applicationId,
      sample.formData,
      sample.revision,
      'Corrected employer contract reference.',
      UUID_KEY,
      { baseUrlOverride: PROD_BASE_URL, formIds: ['FM05'] }
    );
    assert.equal(corrApp.status, 'BD_OFFICE_INTAKE');
    const reopenedCalls = calls.slice(1);
    assert.equal(reopenedCalls.length, 3);
    assert.equal(reopenedCalls[0].method, 'PATCH');
    assert.ok(reopenedCalls[0].url.endsWith(`/cases/${sample.applicationId}/draft`));
    assert.equal(reopenedCalls[0].body?.expectedVersion, 5);
    assert.equal(reopenedCalls[0].body?.formId, 'FM05');
    assert.equal(reopenedCalls[1].method, 'GET');
    assert.ok(new URL(reopenedCalls[1].url).pathname.endsWith(`/cases/${sample.applicationId}/preview`));
    assert.equal(reopenedCalls[2].method, 'POST');
    assert.ok(reopenedCalls[2].url.endsWith(`/cases/${sample.applicationId}/finalize`));
    assert.equal(reopenedCalls[2].body?.expectedVersion, 6);
    assert.equal(reopenedCalls[2].body?.requestKey, UUID_KEY);
    assert.equal(
      (reopenedCalls[0].body?.fields as Record<string, unknown>)?.['F-0267'],
      'Corrected employer contract reference.',
      'Correction comments persist through canonical FM05 field F-0267'
    );
    assert.equal('correctionNote' in (reopenedCalls[2].body ?? {}), false);
    assert.equal(
      calls.some((c) => c.url.includes('/admin/corrections/')),
      false,
      'Citizen must never invoke Admin-only A56/A57 routes'
    );

    // Verify A70 listCaseRequests is actively wired in both tracking screens
    const evdPage = fs.readFileSync(
      path.join(WORKSPACE_ROOT, 'src/features/tracking/EvidenceResponsePage.tsx'),
      'utf8'
    );
    const detailPage = fs.readFileSync(
      path.join(WORKSPACE_ROOT, 'src/features/tracking/ApplicationDetailPage.tsx'),
      'utf8'
    );
    assert.ok(evdPage.includes('citizenApi.listCaseRequests'));
    assert.ok(detailPage.includes('citizenApi.listCaseRequests'));
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-v45-evd');
  }
});

test('V4.5 Batch I: listReports trusts authoritative A80 over stale embedded app.reports, and getAuthorizedReportView refuses missing applicationId (never substituting reportId)', async () => {
  const staleEmbeddedReport: VerificationReport = {
    reportId: 'rpt-stale-v1',
    applicationId: 'app-rpt-1',
    applicationCode: 'OWBD-2026-RPT1',
    applicantNameEn: 'Ariful Islam',
    applicantNameBn: 'আরিফুল ইসলাম',
    version: 1,
    status: 'RELEASED',
    issuedAt: '2026-12-01T10:00:00.000Z',
    officeOrigin: 'SERBIA_OFFICE',
    verificationSummaryEn: 'Old v1 report',
    verificationSummaryBn: 'পুরোনো রিপোর্ট',
    findings: [],
    downloadToken: 'stale-tok',
  };
  const appWithStaleWithdrawn = makeApp({
    applicationId: 'app-rpt-1',
    applicationCode: 'OWBD-2026-RPT1',
    status: 'REPORT_RELEASED',
    reports: [staleEmbeddedReport],
  });
  const appWithStaleReissued = makeApp({
    applicationId: 'app-rpt-2',
    applicationCode: 'OWBD-2026-RPT2',
    status: 'REPORT_RELEASED',
    reports: [{ ...staleEmbeddedReport, reportId: 'rpt-old-v1', applicationId: 'app-rpt-2' }],
  });

  const origFetch = globalThis.fetch;
  let fetchCount = 0;

  registerSessionAccountContext({
    accessToken: 'tok-v45-rpt',
    accountContext: 'INDIVIDUAL',
    user: { accountType: 'INDIVIDUAL' } as never,
  });

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    fetchCount += 1;
    const url = String(input);
    if (new URL(url).pathname.endsWith('/me/cases')) {
      return makeEnvelope({ items: [appWithStaleWithdrawn, appWithStaleReissued].map(a => ({ caseId: a.applicationId, reference: a.applicationCode })), total: 2 });
    }
    for (const app of [appWithStaleWithdrawn, appWithStaleReissued]) {
      if (new URL(url).pathname.endsWith('/cases/' + app.applicationId)) return makeEnvelope(app);
    }
    if (new URL(url).pathname.endsWith('/cases/app-rpt-1/released-report')) {
      // Authoritative A80 marks it WITHDRAWN, overriding stale embedded RELEASED
      return makeEnvelope({
        reportId: 'rpt-stale-v1',
        applicationId: 'app-rpt-1',
        reportReference: 'OWBD-RPT-1',
        version: 1,
        status: 'WITHDRAWN',
        releasedAt: '2026-12-01T10:00:00.000Z',
        withdrawn: true,
        withdrawalReason: 'Withdrawn by Serbia verification office.',
      });
    }
    if (new URL(url).pathname.endsWith('/cases/app-rpt-2/released-report')) {
      // Authoritative A80 returns reissued v2, overriding stale embedded v1
      return makeEnvelope({
        reportId: 'rpt-reissued-v2',
        applicationId: 'app-rpt-2',
        reportReference: 'OWBD-RPT-2',
        version: 2,
        status: 'RELEASED',
        releasedAt: '2026-12-14T10:00:00.000Z',
        withdrawn: false,
        fileId: 'file-rpt-v2',
        explanationEn: 'Reissued v2 verification report.',
      });
    }
    return makeEnvelope(null);
  }) as typeof fetch;

  try {
    const reports = await citizenApi.listReports('tok-v45-rpt', undefined, {
      baseUrlOverride: PROD_BASE_URL,
    });
    assert.equal(reports.length, 2);
    assert.equal(reports[0].status, 'WITHDRAWN', 'A80 withdrawal must override stale embedded RELEASED');
    assert.equal(reports[1].reportId, 'rpt-reissued-v2', 'A80 reissued v2 must override stale embedded v1');
    assert.equal(reports[1].version, 2);

    // Missing options.applicationId MUST fail closed with VALIDATION_ERROR (never substituting reportId)
    const countBefore = fetchCount;
    await assert.rejects(
      () =>
        citizenApi.getAuthorizedReportView('tok-v45-rpt', 'rpt-reissued-v2', undefined, {
          baseUrlOverride: PROD_BASE_URL,
        }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );
    assert.equal(fetchCount, countBefore, 'Missing applicationId must fail before network dispatch');

    // Mismatched reportId vs A80 projection fails closed with NOT_FOUND
    await assert.rejects(
      () =>
        citizenApi.getAuthorizedReportView('tok-v45-rpt', 'rpt-wrong-id', undefined, {
          applicationId: 'app-rpt-2',
          baseUrlOverride: PROD_BASE_URL,
        }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'NOT_FOUND'
    );
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-v45-rpt');
  }
});

test('V5.3 Governance & Metrics Honesty: 36/36 frontend contracts reconciled (32 standalone + 4 composite), 29/30 WPs PASS (96.67%), 1 PARTIAL, 0 fake hosted PASS', () => {
  const ops = Object.values(CITIZEN_API_OPERATIONS);
  assert.equal(ops.length, 36);
  assert.equal(ops.filter((op) => op.authoritativePath !== null).length, 32);
  assert.equal(ops.filter((op) => op.authoritativePath === null).length, 4);

  const reconciledFrontendOps = ops.filter(
    (op) =>
      op.handoffStatus === 'RECONCILED_FRONTEND_CONTRACT' ||
      op.handoffStatus === 'MANAGED_AUTH_PROVIDER' ||
      op.handoffStatus === 'PUBLIC_VALIDATION_V3_ONLY'
  );
  assert.equal(reconciledFrontendOps.length, 36);

  const applicableWps = CITIZEN_WORK_PACKAGE_MATRIX.filter(
    (wp) => wp.contractReconciliation !== 'NOT_APPLICABLE'
  );
  const partialIds = applicableWps
    .filter((wp) => wp.contractReconciliation === 'PARTIAL')
    .map((wp) => wp.wpId)
    .sort();
  assert.equal(applicableWps.length, 30);
  assert.equal(applicableWps.filter((wp) => wp.contractReconciliation === 'PASS').length, 29);
  assert.deepEqual(partialIds, ['P02-C09']);
});

