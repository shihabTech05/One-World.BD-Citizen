import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { evaluateLiveReleaseGate } from '../../scripts/verify-release-gate';
import {
  DEFAULT_DESTINATION_COUNTRY,
  isSupportedDestinationCode,
  resolveDestinationCountry,
} from '../app/configuration/destinationCountry';
import {
  getDefaultPortalHome,
  isEligibleIndividualClient,
  isPortalPathAllowedForUser,
  isRetiredCitizenPath,
  resolvePostAuthDestination,
  sanitizeNotificationActionPath,
} from '../app/configuration/sessionRules';
import { citizenApi } from '../api/endpoints/citizenApi';
import { ApiClientError } from '../api/client/httpClient';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const ROOT = process.cwd();

test('Office-led destination country helper supports Serbia (RS) only', () => {
  assert.equal(DEFAULT_DESTINATION_COUNTRY, 'RS');
  assert.equal(isSupportedDestinationCode('RS'), true);
  assert.equal(isSupportedDestinationCode('rs'), true);
  assert.equal(isSupportedDestinationCode('DE'), false);
  assert.equal(isSupportedDestinationCode(''), false);
  assert.equal(resolveDestinationCountry('RS'), 'RS');
  assert.equal(resolveDestinationCountry('DE'), 'RS');
  assert.equal(resolveDestinationCountry(null), 'RS');
});

test('Retired self-service, company, payment, and edit routes are detected and blocked', () => {
  const retiredPaths = [
    '/auth/register',
    '/auth/register/verify',
    '/portal/company',
    '/portal/company/roster',
    '/portal/company/citizens/123',
    '/portal/applications/new',
    '/portal/applications/app-1/edit',
    '/portal/applications/app-1/payment',
  ];
  for (const p of retiredPaths) {
    assert.equal(isRetiredCitizenPath(p), true, `Expected retired path: ${p}`);
  }

  const activePaths = [
    '/portal/individual',
    '/portal/applications',
    '/portal/applications/app-1',
    '/portal/applications/app-1/evidence',
    '/portal/reports',
    '/portal/notifications',
    '/portal/profile',
  ];
  for (const p of activePaths) {
    assert.equal(isRetiredCitizenPath(p), false, `Expected active path: ${p}`);
  }
});

test('Eligible individual client gating blocks company-only, unpermissioned, and retired paths', () => {
  const eligibleIndividual = {
    accountType: 'INDIVIDUAL' as const,
    permissions: ['CITIZEN_PORTAL_ACCESS', 'VIEW_VERIFICATION_REPORTS', 'RESPOND_EVIDENCE'] as const,
  };
  const companyUser = {
    accountType: 'COMPANY' as const,
    permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'] as const,
  };
  const noAccessUser = {
    accountType: 'INDIVIDUAL' as const,
    permissions: [] as const,
  };

  assert.equal(isEligibleIndividualClient(eligibleIndividual), true);
  assert.equal(isEligibleIndividualClient(companyUser), false);
  assert.equal(isEligibleIndividualClient(noAccessUser), false);

  assert.equal(getDefaultPortalHome(eligibleIndividual), '/portal/individual');
  assert.equal(getDefaultPortalHome(companyUser), '/portal/access-unavailable');
  assert.equal(getDefaultPortalHome(noAccessUser), '/portal/access-unavailable');

  assert.equal(isPortalPathAllowedForUser(eligibleIndividual, '/portal/individual'), true);
  assert.equal(isPortalPathAllowedForUser(eligibleIndividual, '/portal/applications'), true);
  assert.equal(isPortalPathAllowedForUser(eligibleIndividual, '/portal/reports'), true);
  assert.equal(isPortalPathAllowedForUser(eligibleIndividual, '/portal/applications/new'), false);
  assert.equal(isPortalPathAllowedForUser(eligibleIndividual, '/portal/applications/app-1/edit'), false);
  assert.equal(isPortalPathAllowedForUser(eligibleIndividual, '/portal/applications/app-1/payment'), false);
  assert.equal(isPortalPathAllowedForUser(eligibleIndividual, '/portal/company'), false);

  // User without VIEW_VERIFICATION_REPORTS cannot access /portal/reports
  const limitedIndividual = {
    accountType: 'INDIVIDUAL' as const,
    permissions: ['CITIZEN_PORTAL_ACCESS'] as const,
  };
  assert.equal(isPortalPathAllowedForUser(limitedIndividual, '/portal/reports'), false);

  assert.equal(resolvePostAuthDestination(companyUser, '/portal/individual'), '/portal/access-unavailable');
  assert.equal(resolvePostAuthDestination(eligibleIndividual, '/portal/applications/new'), '/portal/individual');
});

test('Notification action path sanitizer drops retired, external, and unauthorized targets', () => {
  const eligibleIndividual = {
    accountType: 'INDIVIDUAL' as const,
    permissions: ['CITIZEN_PORTAL_ACCESS', 'VIEW_VERIFICATION_REPORTS'] as const,
  };

  assert.equal(sanitizeNotificationActionPath('/portal/company/roster', eligibleIndividual), null);
  assert.equal(sanitizeNotificationActionPath('/portal/applications/app-1/payment', eligibleIndividual), null);
  assert.equal(sanitizeNotificationActionPath('/portal/applications/app-1/edit', eligibleIndividual), null);
  assert.equal(sanitizeNotificationActionPath('https://evil.example/phish', eligibleIndividual), null);
  assert.equal(
    sanitizeNotificationActionPath('/portal/applications/app-1/evidence', eligibleIndividual),
    '/portal/applications/app-1/evidence'
  );
  assert.equal(
    sanitizeNotificationActionPath('/portal/reports', eligibleIndividual),
    '/portal/reports'
  );
});

test('A27 evidence response enforces Unicode 2000-char limit and rejects short note without attachment', async () => {
  const overLimit = 'অ'.repeat(2001);
  await assert.rejects(
    () =>
      citizenApi.submitEvidenceRequestResponse(
        'test-token',
        'app-1',
        'req-1',
        overLimit,
        1,
        'idem-unicode-limit'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  await assert.rejects(
    () =>
      citizenApi.submitEvidenceRequestResponse(
        'test-token',
        'app-1',
        'req-1',
        'ok',
        1,
        'idem-short-note'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );
});

test('ReportViewer requires authorized server callback and removes client-side synthetic blob synthesis', () => {
  const viewerSrc = fs.readFileSync(
    path.join(ROOT, 'src/design-system/components/ReportViewer.tsx'),
    'utf8'
  );
  assert.equal(
    viewerSrc.includes("typeof onAuthorizeDownload === 'function'"),
    true,
    'ReportViewer must require onAuthorizeDownload before enabling download'
  );
  assert.equal(
    viewerSrc.includes('dict.reports.exportHeading'),
    false,
    'ReportViewer must not synthesize a local report text file when server callback is absent'
  );
});

test('Localized essential labels match Execution Master wording across EN/BN/SR', () => {
  assert.equal(en.nav.signIn, 'Log In');
  assert.equal(en.nav.signOut, 'Log Out');
  assert.equal(en.nav.applications, 'My applications');
  assert.equal(bn.nav.signIn, 'লগ ইন');
  assert.equal(bn.nav.signOut, 'লগ আউট');
  assert.equal(bn.nav.applications, 'আমার আবেদনসমূহ');
  assert.ok(sr.nav.signIn.length > 0 && sr.nav.signOut.length > 0 && sr.nav.applications.length > 0);
  assert.equal(en.publicHome.countrySelectionLabel, 'Country Selection');
  assert.equal(en.publicHome.applicationActionLabel, 'Application');
});

test('Offline release gate stays BLOCKED_PENDING_HOSTED_BACKEND when clean and FAILS when public/assets/aistudio exists', async () => {
  const cleanDir = fs.mkdtempSync(path.join(os.tmpdir(), 'owbd-gate-clean-'));
  const dirtyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'owbd-gate-dirty-'));
  try {
    const previewClean = await evaluateLiveReleaseGate({
      channel: 'preview',
      offline: true,
      workspaceRoot: cleanDir,
    });
    assert.equal(previewClean.report.checks.localUnitAndSecurity, 'PASS');
    assert.equal(previewClean.report.evaluation.overallStatus, 'BLOCKED_PENDING_HOSTED_BACKEND');
    assert.equal(previewClean.report.certifiedReleasePermitted, false);
    assert.equal(previewClean.exitCode, 0);

    const certifiedClean = await evaluateLiveReleaseGate({
      channel: 'certified-production',
      offline: true,
      workspaceRoot: cleanDir,
    });
    assert.equal(certifiedClean.report.checks.localUnitAndSecurity, 'PASS');
    assert.equal(certifiedClean.report.evaluation.overallStatus, 'BLOCKED_PENDING_HOSTED_BACKEND');
    assert.equal(certifiedClean.report.certifiedReleasePermitted, false);
    assert.equal(certifiedClean.exitCode, 1);

    fs.mkdirSync(path.join(dirtyDir, 'public', 'assets', 'aistudio'), { recursive: true });
    const previewDirty = await evaluateLiveReleaseGate({
      channel: 'preview',
      offline: true,
      workspaceRoot: dirtyDir,
    });
    assert.equal(previewDirty.report.checks.localUnitAndSecurity, 'FAIL');
    assert.equal(previewDirty.report.evaluation.overallStatus, 'FAILED');
    assert.equal(previewDirty.report.certifiedReleasePermitted, false);
    assert.equal(previewDirty.exitCode, 1);
  } finally {
    fs.rmSync(cleanDir, { recursive: true, force: true });
    fs.rmSync(dirtyDir, { recursive: true, force: true });
  }
});

