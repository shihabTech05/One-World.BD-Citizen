import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import {
  validateCitizenApplication,
  validateHostedPaymentReceipt,
} from '../api/contracts/runtimeValidators';
import { isProductionLoginRouteUnavailable } from '../features/authentication/authModalState';
import { normalizeBangladeshPhone, normalizeSimulationLoginCode } from '../app/configuration/sessionRules';
import { formatCurrencyAmount } from '../utilities/format';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

test('Rev05 — 100% EN / BN / SR localization parity for production gate and new lifecycle statuses', () => {
  const enKeys = flattenKeys(en as unknown as Record<string, unknown>);
  const bnKeys = flattenKeys(bn as unknown as Record<string, unknown>);
  const srKeys = flattenKeys(sr as unknown as Record<string, unknown>);

  assert.deepEqual(bnKeys, enKeys, 'Bangla dictionary keys must match English 1:1');
  assert.deepEqual(srKeys, enKeys, 'Serbian dictionary keys must match English 1:1');

  const requiredRev05Keys = [
    'auth.productionLoginUnavailableTitle',
    'auth.productionLoginUnavailableBody',
    'status.PAID_PENDING_REVIEW',
    'status.READY_FOR_TRANSFER',
    'status.TRANSFERRED',
    'common.statusUnavailable',
  ];
  for (const key of requiredRev05Keys) {
    assert.ok(enKeys.includes(key), `Missing Rev05 key in EN: ${key}`);
  }
});

test('Rev05 — Production login fails closed without legacy #login-email/#login-password or recovery fallbacks', () => {
  assert.equal(
    isProductionLoginRouteUnavailable({
      useDevSandbox: false,
      simulationIntegrationMode: false,
      configurationStatus: 'CONFIGURED_REMOTE',
    }),
    true
  );
  assert.equal(
    isProductionLoginRouteUnavailable({
      useDevSandbox: true,
      simulationIntegrationMode: false,
      configurationStatus: 'SANDBOX',
    }),
    false
  );
  assert.equal(
    isProductionLoginRouteUnavailable({
      useDevSandbox: false,
      simulationIntegrationMode: true,
      configurationStatus: 'CONFIGURED_REMOTE',
    }),
    false
  );
  assert.equal(
    isProductionLoginRouteUnavailable({
      useDevSandbox: false,
      simulationIntegrationMode: false,
      configurationStatus: 'UNCONFIGURED',
    }),
    false
  );

  const loginSrc = readSrc('src/features/authentication/LoginPage.tsx');
  assert.equal(
    loginSrc.includes('login-email') || loginSrc.includes('login-password'),
    false,
    'LoginPage must not include legacy #login-email or #login-password fallback inputs'
  );
  assert.equal(
    loginSrc.includes('/auth/recovery') || loginSrc.includes('/auth/activate'),
    false,
    'LoginPage must not link to legacy email recovery or activation fallback routes'
  );
  assert.ok(
    loginSrc.includes('isProductionLoginRouteUnavailable(appConfig)') &&
      loginSrc.includes('dict.auth.productionLoginUnavailableTitle') &&
      loginSrc.includes('dict.auth.productionLoginUnavailableBody'),
    'LoginPage must display explicit localized production unavailability notice and fail closed'
  );
});

test('Rev05 — Documented statuses (PAID_PENDING_REVIEW, READY_FOR_TRANSFER, TRANSFERRED) and unknown status degrade safely', () => {
  const newStatuses = ['PAID_PENDING_REVIEW', 'READY_FOR_TRANSFER', 'TRANSFERRED'] as const;

  const statusChipSrc = readSrc('src/design-system/components/StatusChip.tsx');
  const listSrc = readSrc('src/features/applications/ApplicationsListPage.tsx');
  const dashboardSrc = readSrc('src/features/individual/IndividualDashboardPage.tsx');
  const profileSrc = readSrc('src/features/profile/ProfilePage.tsx');
  const detailSrc = readSrc('src/features/tracking/ApplicationDetailPage.tsx');

  for (const status of newStatuses) {
    assert.ok(statusChipSrc.includes(status), `StatusChip missing tone mapping for ${status}`);
    assert.ok(listSrc.includes(status), `ApplicationsListPage missing status filter/visual for ${status}`);
    assert.ok(detailSrc.includes(status) || status === 'PAID_PENDING_REVIEW', `ApplicationDetailPage check for ${status}`);
  }
  assert.ok(
    statusChipSrc.includes('dict.common.statusUnavailable'),
    'StatusChip must fall back to dict.common.statusUnavailable for unrecognized statuses'
  );
  assert.ok(
    dashboardSrc.includes('READY_FOR_TRANSFER') &&
      dashboardSrc.includes('TRANSFERRED') &&
      profileSrc.includes('READY_FOR_TRANSFER') &&
      profileSrc.includes('TRANSFERRED'),
    'Dashboard and Profile views must handle documented transfer stages'
  );

  // Runtime validator should accept new documented statuses + valid uppercase future tokens cleanly
  devSandboxServer.reset();
  const baseSession = devSandboxServer.loginWithSimulationCode('222222');
  const apps = devSandboxServer.listApplications(baseSession.accessToken);
  assert.ok(apps.length >= 1);
  const sample = apps[0];

  for (const status of [...newStatuses, 'FUTURE_STAGE_REVIEW']) {
    const validated = validateCitizenApplication({ ...sample, status }, 'TEST_STATUS_ACCEPT');
    assert.equal(validated.status, status);
  }

  assert.throws(
    () => validateCitizenApplication({ ...sample, status: 'invalid lowercase status!' }, 'TEST_STATUS_REJECT'),
    /status/i
  );
});

test('Rev05 — Receipts strip hardcoded fee/PAID defaults and validate dynamic currencies & totals', () => {
  const receiptCompSrc = readSrc('src/design-system/components/PaymentReceiptComponents.tsx');
  const profileSrc = readSrc('src/features/profile/ProfilePage.tsx');
  const detailSrc = readSrc('src/features/tracking/ApplicationDetailPage.tsx');

  // Ensure no hardcoded 1000 / 100 fee fallbacks or static PAID chips remain
  assert.equal(
    /\?\?\s*(?:1000|100|1100|5500)\b/.test(receiptCompSrc),
    false,
    'PaymentReceiptComponents must not hardcode fallback fee amounts'
  );
  for (const [name, src] of [
    ['PaymentReceiptComponents.tsx', receiptCompSrc],
    ['ProfilePage.tsx', profileSrc],
    ['ApplicationDetailPage.tsx', detailSrc],
  ] as const) {
    assert.equal(
      src.includes('<StatusChip status="PAID"'),
      false,
      `${name} must render receipt status dynamically rather than hardcoding "PAID"`
    );
  }

  // Dynamic receipt runtime validation
  const validEurReceipt = validateHostedPaymentReceipt(
    {
      receiptId: 'rcpt-eur-001',
      receiptRef: 'OWBD-RCP-EUR-1',
      caseId: 'case-123',
      caseRef: 'OWBD-2026-0123',
      issuedAt: '2026-12-20T10:00:00.000Z',
      subtotal: '100.00',
      tax: '15.00',
      total: '115.00',
      currency: 'EUR',
      status: 'PAID',
      isSimulated: true,
    },
    'A14_TEST',
    'case-123'
  );
  assert.equal(validEurReceipt.currency, 'EUR');
  assert.equal(validEurReceipt.status, 'PAID');
  assert.equal(validEurReceipt.total, 115);

  assert.equal(formatCurrencyAmount(115, 'EUR', 'en'), 'EUR 115.00');
  assert.equal(formatCurrencyAmount(1100, 'BDT', 'bn'), '৳ ১,১০০.০০');
  assert.equal(formatCurrencyAmount(115, 'EUR', 'sr'), '115.00 EUR');

  assert.throws(
    () =>
      validateHostedPaymentReceipt(
        {
          receiptId: 'rcpt-bad-001',
          receiptRef: 'OWBD-RCP-BAD',
          caseId: 'case-123',
          caseRef: 'OWBD-2026-0123',
          issuedAt: '2026-12-20T10:00:00.000Z',
          subtotal: '100.00',
          tax: '10.00',
          total: '999.00',
          currency: 'BDT',
          isSimulated: true,
        },
        'A14_TEST',
        'case-123'
      ),
    /reconcile/i
  );
});

test('Rev05 — Simulation first-time (Bengali digits), interrupted recovery, login, profile, receipt, notifications & isolation', () => {
  devSandboxServer.reset();

  // Bengali digits normalized seamlessly
  assert.equal(normalizeBangladeshPhone('০১৭২২২২২২২২'), '+8801722222222');
  assert.equal(normalizeSimulationLoginCode('২২২২২২'), '222222');

  // Step 1: First-time verification issues memory-only setupToken
  const first = devSandboxServer.simulationFirstTime('০১৭২২২২২২২২', '২২২২২২');
  assert.equal(first.next, 'CREATE_PASSWORD');
  if (first.next !== 'CREATE_PASSWORD') {
    throw new Error('Expected CREATE_PASSWORD');
  }
  assert.ok(first.setupToken);

  // Interrupted setup 409 SETUP_BUSY can be cleared and retried cleanly
  devSandboxServer.simulateSetupBusyForTesting(first.setupToken, 5);
  assert.throws(
    () =>
      devSandboxServer.simulationSetPassword({
        setupToken: first.setupToken,
        password: 'ValidPass!2026',
        confirmPassword: 'ValidPass!2026',
      }),
    (err: unknown) =>
      Boolean(err && typeof err === 'object' && 'shape' in err && (err as { shape: { code: string } }).shape.code === 'SETUP_BUSY')
  );
  devSandboxServer.clearSetupBusyForTesting(first.setupToken);

  // Step 2: Set password completes and issues managed session
  const setupResult = devSandboxServer.simulationSetPassword({
    setupToken: first.setupToken,
    password: 'ValidPass!2026',
    confirmPassword: 'ValidPass!2026',
  });
  assert.ok(setupResult.session.accessToken);

  // Logout & Step 3: Returning mobile + password login
  devSandboxServer.logout(setupResult.session.accessToken);
  const loginRes = devSandboxServer.simulationLogin({
    phone: '01722222222',
    password: 'ValidPass!2026',
  });
  const tokenA = loginRes.session.accessToken;
  const casesA = devSandboxServer.listApplications(tokenA);
  assert.ok(casesA.length >= 1);
  const caseA = casesA[0];

  // Forgot-password always fails closed with 503 RECOVERY_UNAVAILABLE
  assert.throws(
    () => devSandboxServer.simulationForgotPassword(),
    (err: unknown) =>
      Boolean(
        err &&
          typeof err === 'object' &&
          'shape' in err &&
          (err as { shape: { code: string } }).shape.code === 'RECOVERY_UNAVAILABLE'
      )
  );

  // Profile, receipt, reports, notifications, and refresh
  const profileA = devSandboxServer.getSimulationCaseProfile(tokenA, caseA.applicationId);
  assert.equal(profileA.caseId, caseA.applicationId);

  const receiptA = devSandboxServer.getPaymentReceipt(tokenA, caseA.applicationId);
  assert.equal(receiptA.applicationId, caseA.applicationId);

  const noticesBefore = devSandboxServer.listNotifications(tokenA);
  const unreadBefore = noticesBefore.filter((n) => !n.read);
  if (unreadBefore.length > 0) {
    devSandboxServer.markNotificationRead(tokenA, unreadBefore[0].notificationId);
    const noticesAfter = devSandboxServer.listNotifications(tokenA);
    assert.equal(
      noticesAfter.filter((n) => !n.read).length,
      unreadBefore.length - 1,
      'Unread count must decrease only after markNotificationRead'
    );
  }

  // Independent second applicant (333333 / 01733333333) cannot access applicant A's case
  const firstB = devSandboxServer.simulationFirstTime('01733333333', '333333');
  assert.equal(firstB.next, 'CREATE_PASSWORD');
  if (firstB.next !== 'CREATE_PASSWORD') {
    throw new Error('Expected CREATE_PASSWORD');
  }
  const resultB = devSandboxServer.simulationSetPassword({
    setupToken: firstB.setupToken,
    password: 'AnotherPass!2026',
    confirmPassword: 'AnotherPass!2026',
  });
  assert.throws(
    () => devSandboxServer.getSimulationCaseProfile(resultB.session.accessToken, caseA.applicationId),
    /authorized|found|access/i
  );

  // Session refresh succeeds before logout and fails after logout
  const refreshedA = devSandboxServer.refreshSession(tokenA);
  assert.ok(refreshedA.accessToken);
  devSandboxServer.logout(refreshedA.accessToken);
  assert.throws(() => devSandboxServer.getSession(refreshedA.accessToken));
});
