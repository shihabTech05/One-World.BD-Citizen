import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APPROVED_MANAGED_AUTH_ORIGIN, APPROVED_PRODUCTION_API_PATH } from '../app/configuration/env';

const APPROVED_PROD_API_URL = `${APPROVED_MANAGED_AUTH_ORIGIN}${APPROVED_PRODUCTION_API_PATH}`;
import { ApiClientError } from '../api/client/httpClient';
import { citizenApi } from '../api/endpoints/citizenApi';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('Dec27-01: Public journey exposes Country Selection (RS) + Application login modal without legacy Activate/Claim or passport-photo wording', () => {
  const layoutSrc = readSrc('src/app/layouts/PublicLayout.tsx');
  const homeSrc = readSrc('src/features/public/PublicHomePage.tsx');
  const loginSrc = readSrc('src/features/authentication/LoginPage.tsx');

  // Legacy public Activate/Claim and Activate Account entry points removed
  assert.equal(layoutSrc.includes('dict.nav.activateClaim'), false);
  assert.equal(layoutSrc.includes("openAuthModal('activate')"), false);
  assert.equal(layoutSrc.includes('/auth/activate'), false);
  assert.equal(homeSrc.includes('dict.publicHome.heroClaimLink'), false);
  assert.equal(homeSrc.includes('dict.publicHome.heroSecondaryCta'), false);
  assert.equal(homeSrc.includes("openAuthModal('activate')"), false);
  assert.equal(homeSrc.includes('/auth/activate'), false);

  // Country Selection (RS) + Application login action remain intact
  assert.equal(homeSrc.includes('value="RS"'), true);
  assert.equal(homeSrc.includes('countrySelectionLabel'), true);
  assert.equal(homeSrc.includes('applicationActionLabel'), true);
  assert.equal(homeSrc.includes("openAuthModal('login')"), true);

  // In-modal first-time 6-digit code flow remains inside LoginPage with duplicate-submit guard
  assert.equal(loginSrc.includes("handleNavigateSimStep('activateFirstTime')"), true);
  assert.equal(loginSrc.includes('if (submitting) return;'), true);
  assert.equal(loginSrc.includes('minHeight: 44'), true);

  // What to bring omits extra mandatory passport photo wording across EN/BN/SR
  assert.equal(en.publicHome.eligItem4, 'Police clearance certificate');
  assert.equal(bn.publicHome.eligItem4, 'পুলিশ ক্লিয়ারেন্স সনদ');
  assert.equal(sr.publicHome.eligItem4, 'Потврда о некажњавању');
});

test('Dec27-02: Repeated-cursor detection rejects looping /me/cases pagination fail-closed', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
    if (url.pathname.endsWith('/me/cases')) {
      calls += 1;
      assert.equal(url.searchParams.get('locale'), 'BN');
      return new Response(
        JSON.stringify({
          data: {
            items: [
              {
                caseId: `case-loop-${calls}`,
                reference: `OWBD-2026-LOOP-${calls}`,
                status: 'BD_OFFICE_INTAKE',
              },
            ],
            total: 3,
            nextCursor: 'cursor-repeat-1',
          },
          requestId: `req-loop-${calls}`,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Unexpected URL' } }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        citizenApi.listApplications('tok-loop-test', undefined, {
          baseUrlOverride: APPROVED_PROD_API_URL,
          locale: 'bn',
        }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
    assert.equal(calls, 2, 'Looping cursor must abort on the first repeated cursor');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Dec27-03: Two company-assisted cases expose independent receipts with company name context only and no cross-applicant leak', () => {
  devSandboxServer.reset();
  const companySession = devSandboxServer.login('rep@dhakatalent.example.test', 'dev-synthetic-pass');
  const receipt101 = devSandboxServer.getPaymentReceipt(companySession.accessToken, 'app-comp-2026-101');
  const receipt102 = devSandboxServer.getPaymentReceipt(companySession.accessToken, 'app-comp-2026-102');

  assert.equal(receipt101.applicationId, 'app-comp-2026-101');
  assert.equal(receipt102.applicationId, 'app-comp-2026-102');
  assert.ok(receipt101.receiptNumber && receipt102.receiptNumber);
  assert.notEqual(receipt101.paymentId, receipt102.paymentId);
  assert.notEqual(receipt101.receiptNumber, receipt102.receiptNumber);

  const ind222 = devSandboxServer.simulationFirstTime('01722222222', '222222');
  assert.equal(ind222.next, 'CREATE_PASSWORD');
  if (ind222.next !== 'CREATE_PASSWORD') {
    throw new Error('Expected CREATE_PASSWORD');
  }
  const indSession = devSandboxServer.simulationSetPassword({
    setupToken: ind222.setupToken,
    password: 'IndUserPass!2026',
    confirmPassword: 'IndUserPass!2026',
  });
  assert.throws(
    () => devSandboxServer.getPaymentReceipt(indSession.session.accessToken, 'app-comp-2026-101'),
    /authorized|forbidden|found|access/i
  );
  devSandboxServer.reset();
});

test('Dec27-04: Portal list, dashboard, profile, reports, detail, and evidence views pass active locale and key queries by language', () => {
  const listSrc = readSrc('src/features/applications/ApplicationsListPage.tsx');
  const dashSrc = readSrc('src/features/individual/IndividualDashboardPage.tsx');
  const profileSrc = readSrc('src/features/profile/ProfilePage.tsx');
  const reportsSrc = readSrc('src/features/reports/ReportsPage.tsx');
  const detailSrc = readSrc('src/features/tracking/ApplicationDetailPage.tsx');
  const evidenceSrc = readSrc('src/features/tracking/EvidenceResponsePage.tsx');

  for (const [name, src] of [
    ['ApplicationsListPage.tsx', listSrc],
    ['IndividualDashboardPage.tsx', dashSrc],
    ['ProfilePage.tsx', profileSrc],
  ] as const) {
    assert.ok(
      src.includes('citizenApi.listApplications(accessToken, signal, { locale: language })'),
      `${name} must pass { locale: language } to listApplications`
    );
    assert.ok(
      src.includes('[...citizenQueryKeys.applications(queryScope), language]'),
      `${name} must include language in applications queryKey`
    );
  }

  assert.ok(
    reportsSrc.includes('citizenApi.listReports(accessToken, signal, { locale: language })'),
    'ReportsPage.tsx must pass { locale: language } to listReports'
  );
  assert.ok(
    reportsSrc.includes('[...citizenQueryKeys.reports(queryScope), language]'),
    'ReportsPage.tsx must include language in reports queryKey'
  );
  assert.ok(
    detailSrc.includes('[...citizenQueryKeys.applicationDetail(queryScope, applicationId), language]') &&
      detailSrc.includes('[...citizenQueryKeys.caseRequests(queryScope, applicationId), language]') &&
      detailSrc.includes('[...citizenQueryKeys.paymentReceipt(queryScope, applicationId), language]'),
    'ApplicationDetailPage.tsx must scope queries by language'
  );
  assert.ok(
    evidenceSrc.includes('[...citizenQueryKeys.applicationDetail(queryScope, applicationId), language]') &&
      evidenceSrc.includes('[...citizenQueryKeys.caseRequests(queryScope, applicationId), language]'),
    'EvidenceResponsePage.tsx must scope queries by language'
  );
});
