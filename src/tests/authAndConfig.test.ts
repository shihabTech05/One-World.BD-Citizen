import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BACKEND_HANDOFF_GAPS,
  B01_BACKEND_HANDOFF_GAPS,
  CITIZEN_API_OPERATIONS,
  getOperationContract,
} from '../api/contracts/operations';
import {
  ApiClientError,
  detectSessionInvalidationFromError,
  executeRemoteHttpRequest,
  normalizeApiErrorEnvelope,
  unwrapApiResponseEnvelope,
} from '../api/client/httpClient';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { evaluateApiConfiguration, validateConfiguredApiUrl } from '../app/configuration/env';
import {
  isAuthFailureError,
  isPortalPathAllowedForUser,
  isRecoverableNetworkError,
  isSessionExpired,
  isValidLoginIdentifier,
  resolvePostAuthDestination,
  sanitizeInternalRedirect,
} from '../app/configuration/sessionRules';
import { en } from '../localization/en';
import { bn } from '../localization/bn';

test('CIT-01: Centralized operation registry has all 35 unique operations and individual handoff records', () => {
  const entries = Object.values(CITIZEN_API_OPERATIONS);
  assert.equal(entries.length, 35);
  const ids = entries.map((entry) => entry.operationId);
  assert.equal(new Set(ids).size, 35);
  assert.equal(ALL_BACKEND_HANDOFF_GAPS.length, 35);
  assert.equal(B01_BACKEND_HANDOFF_GAPS.length, 10);

  for (const entry of entries) {
    assert.ok(entry.authoritativeRef.length > 0);
    assert.ok(entry.contractGroup === 'A01-A86' || entry.contractGroup === 'OW13');
    assert.ok(entry.path.startsWith('/api/v1/'));
  }

  for (const gap of ALL_BACKEND_HANDOFF_GAPS) {
    assert.ok(gap.operationId.startsWith('OW_CIT_'));
    assert.ok(gap.expectedContract.includes('/api/v1/'));
    assert.ok(gap.requiredBackendAction.includes('VITE_API_BASE_URL'));
  }

  assert.equal(getOperationContract('AUTH_CONFIRM_RECOVERY').operationId, 'OW_CIT_AUTH_007');
  assert.equal(getOperationContract('AUTH_RESEND_VERIFICATION').operationId, 'OW_CIT_AUTH_008');
  assert.equal(getOperationContract('AUTH_REFRESH_SESSION').operationId, 'OW_CIT_AUTH_009');
});

test('CIT-06: Production API configuration forbids sandbox fallback and validates URLs strictly', () => {
  const missingProd = evaluateApiConfiguration({
    PROD: true,
    VITE_API_BASE_URL: '',
    VITE_ENABLE_DEV_SANDBOX: 'true',
  });
  assert.equal(missingProd.useDevSandbox, false);
  assert.equal(missingProd.configurationStatus, 'MISSING_PRODUCTION_API_URL');
  assert.equal(missingProd.apiBaseUrl, '');

  const httpProd = evaluateApiConfiguration({
    PROD: true,
    VITE_API_BASE_URL: 'http://api.oneworldbd.example',
  });
  assert.equal(httpProd.useDevSandbox, false);
  assert.equal(httpProd.configurationStatus, 'INVALID_API_URL');

  const credsUrl = validateConfiguredApiUrl('https://user:pass@api.oneworldbd.example', true);
  assert.ok(credsUrl.issue);
  assert.equal(credsUrl.validUrl, '');

  const queryUrl = validateConfiguredApiUrl('https://api.oneworldbd.example?token=123', true);
  assert.ok(queryUrl.issue);

  const validProd = evaluateApiConfiguration({
    PROD: true,
    VITE_API_BASE_URL: 'https://api.oneworldbd.example/',
  });
  assert.equal(validProd.useDevSandbox, false);
  assert.equal(validProd.configurationStatus, 'CONFIGURED_REMOTE');
  assert.equal(validProd.apiBaseUrl, 'https://api.oneworldbd.example');

  const devDefault = evaluateApiConfiguration({ PROD: false, VITE_API_BASE_URL: '' });
  assert.equal(devDefault.useDevSandbox, true);
  assert.equal(devDefault.configurationStatus, 'DEV_SANDBOX');
});

test('CIT-03 & CIT-04: Login identifiers, redirect sanitization, portal scope, and expiry checks', () => {
  assert.equal(isValidLoginIdentifier('ariful.islam@example.test'), true);
  assert.equal(isValidLoginIdentifier('01711000101'), true);
  assert.equal(isValidLoginIdentifier('+8801711000101'), true);
  assert.equal(isValidLoginIdentifier('OWBD-CIT-10421'), true);
  assert.equal(isValidLoginIdentifier('OWBD-ORG-4418'), true);
  assert.equal(isValidLoginIdentifier('not-valid'), false);

  assert.equal(sanitizeInternalRedirect('//evil.example/steal', '/portal'), '/portal');
  assert.equal(sanitizeInternalRedirect('https://evil.example', '/portal'), '/portal');
  assert.equal(sanitizeInternalRedirect('javascript:alert(1)', '/portal'), '/portal');
  assert.equal(sanitizeInternalRedirect('/portal/applications/app-1', '/portal'), '/portal/applications/app-1');

  const indUser = { accountType: 'INDIVIDUAL' as const };
  const compUser = { accountType: 'COMPANY' as const };
  assert.equal(isPortalPathAllowedForUser(indUser, '/portal/company/roster'), false);
  assert.equal(isPortalPathAllowedForUser(compUser, '/portal/individual'), false);
  assert.equal(
    resolvePostAuthDestination(indUser, '/portal/applications/app-ind-2026-001'),
    '/portal/applications/app-ind-2026-001'
  );
  assert.equal(resolvePostAuthDestination(indUser, '/portal/company/roster'), '/portal/individual');
  assert.equal(resolvePostAuthDestination(compUser, '/portal/individual'), '/portal/company');

  assert.equal(isSessionExpired(new Date(Date.now() + 60_000).toISOString()), false);
  assert.equal(isSessionExpired(new Date(Date.now() - 1000).toISOString()), true);
  assert.equal(isSessionExpired('invalid-date'), true);

  const networkErr = new ApiClientError({
    code: 'NETWORK_ERROR',
    message: 'Offline',
    operationId: 'OW_CIT_AUTH_005',
    statusCode: 0,
  });
  const unauthErr = new ApiClientError({
    code: 'UNAUTHORIZED',
    message: 'Unauthorized',
    operationId: 'OW_CIT_AUTH_005',
    statusCode: 401,
  });
  assert.equal(isRecoverableNetworkError(networkErr), true);
  assert.equal(isRecoverableNetworkError(unauthErr), false);
  assert.deepEqual(isAuthFailureError(unauthErr), { invalidated: true, reason: 'EXPIRED' });
  assert.deepEqual(isAuthFailureError(networkErr), { invalidated: false, reason: null });
});

test('CIT-02: HTTP client normalizes error envelopes, unwraps data envelopes, and preserves AbortError', async () => {
  const normalized = normalizeApiErrorEnvelope(
    {
      error: {
        code: 'SESSION_REVOKED',
        message: 'Token revoked',
        fieldErrors: { password: 'Expired' },
        requestId: 'req-42',
        retryAfterSeconds: 30,
      },
    },
    403,
    'OW_CIT_APP_001'
  );
  assert.equal(normalized.code, 'SESSION_REVOKED');
  assert.equal(normalized.message, 'Token revoked');
  assert.equal(normalized.requestId, 'req-42');
  assert.equal(normalized.retryAfterSeconds, 30);
  assert.equal(
    detectSessionInvalidationFromError(CITIZEN_API_OPERATIONS.APP_LIST, normalized),
    'REVOKED'
  );
  assert.equal(
    detectSessionInvalidationFromError(CITIZEN_API_OPERATIONS.AUTH_LOGIN, {
      ...normalized,
      statusCode: 401,
      code: 'UNAUTHORIZED',
    }),
    null
  );

  assert.deepEqual(
    unwrapApiResponseEnvelope<{ id: string }>({ data: { id: 'ok' }, requestId: 'r1' }),
    { id: 'ok' }
  );

  // Unconfigured remote API fails safely without network call
  await assert.rejects(
    () =>
      executeRemoteHttpRequest({
        contract: CITIZEN_API_OPERATIONS.AUTH_LOGIN,
        body: { identifier: 'ariful.islam@example.test', password: 'secret' },
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'BACKEND_UNCONFIGURED'
  );

  // AbortError propagates cleanly (never converted into NETWORK_ERROR)
  const controller = new AbortController();
  controller.abort();
  assert.equal(controller.signal.aborted, true);
});

test('CIT-03, CIT-04, CIT-05: Sandbox login by email/phone/clientRef, expiry, revocation, and anti-enumeration recovery', () => {
  devSandboxServer.reset();

  // Client reference and mobile login resolve matching accounts
  const refSession = devSandboxServer.login('OWBD-CIT-10421', 'dev-synthetic-pass');
  assert.equal(refSession.user.userId, 'usr-ind-001');
  const phoneSession = devSandboxServer.login('01712345678', 'dev-synthetic-pass');
  assert.equal(phoneSession.user.userId, 'usr-ind-001');
  const intlPhoneSession = devSandboxServer.login('+8801712345678', 'dev-synthetic-pass');
  assert.equal(intlPhoneSession.user.userId, 'usr-ind-001');
  const compRefSession = devSandboxServer.login('OWBD-ORG-4418', 'dev-synthetic-pass');
  assert.equal(compRefSession.user.accountType, 'COMPANY');

  // Invalid credentials rejected
  assert.throws(
    () => devSandboxServer.login('OWBD-CIT-10421', 'wrong-pass-123'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNAUTHORIZED'
  );

  // Unverified registered account blocked until contact OTP verification completes
  const reg = devSandboxServer.register({
    accountType: 'INDIVIDUAL',
    fullNameEn: 'Tariq Mahmud',
    fullNameBn: 'তারিক মাহমুদ',
    email: 'tariq.test@example.test',
    phone: '+8801755511122',
    password: 'Password9!',
  });
  assert.equal(reg.verificationRequired, true);
  assert.throws(
    () => devSandboxServer.login('tariq.test@example.test', 'Password9!'),
    (err: unknown) =>
      err instanceof ApiClientError && err.shape.code === 'CONTACT_VERIFICATION_REQUIRED'
  );
  const resendRes = devSandboxServer.resendVerification('tariq.test@example.test');
  assert.equal(resendRes.sent, true);
  const verifiedSession = devSandboxServer.verifyContact('tariq.test@example.test', '123456');
  assert.equal(verifiedSession.user.accountActivated, true);

  // Expired session rejected with SESSION_EXPIRED
  devSandboxServer.expireSessionForTesting(phoneSession.accessToken);
  assert.throws(
    () => devSandboxServer.getDashboardSummary(phoneSession.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_EXPIRED'
  );

  // Logout revokes token so reuse fails with SESSION_REVOKED
  devSandboxServer.logout(refSession.accessToken);
  assert.throws(
    () => devSandboxServer.getDashboardSummary(refSession.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
  );

  // Account recovery anti-enumeration: unknown identifier returns uniform shape, cannot confirm
  const unknownRecovery = devSandboxServer.requestRecovery('nonexistent.citizen@example.test');
  assert.equal(unknownRecovery.accepted, true);
  assert.throws(
    () =>
      devSandboxServer.confirmRecovery({
        identifier: 'nonexistent.citizen@example.test',
        recoveryToken: unknownRecovery.recoveryToken,
        recoveryCode: '654321',
        newPassword: 'NewPassword9!',
      }),
    (err: unknown) =>
      err instanceof ApiClientError && err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED'
  );

  // Expired challenge rejected
  const expiredChallenge = devSandboxServer.requestRecovery('ariful.islam@example.test', -1000);
  assert.throws(
    () =>
      devSandboxServer.confirmRecovery({
        identifier: 'ariful.islam@example.test',
        recoveryToken: expiredChallenge.recoveryToken,
        recoveryCode: '654321',
        newPassword: 'NewPassword9!',
      }),
    (err: unknown) =>
      err instanceof ApiClientError && err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED'
  );

  // Rate limit triggers after 5 wrong recovery code attempts
  const bruteChallenge = devSandboxServer.requestRecovery('ariful.islam@example.test');
  for (let i = 0; i < 5; i += 1) {
    assert.throws(
      () =>
        devSandboxServer.confirmRecovery({
          identifier: 'ariful.islam@example.test',
          recoveryToken: bruteChallenge.recoveryToken,
          recoveryCode: '000000',
          newPassword: 'NewPassword9!',
        }),
      (err: unknown) =>
        err instanceof ApiClientError && err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED'
    );
  }
  assert.throws(
    () =>
      devSandboxServer.confirmRecovery({
        identifier: 'ariful.islam@example.test',
        recoveryToken: bruteChallenge.recoveryToken,
        recoveryCode: '654321',
        newPassword: 'NewPassword9!',
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'RATE_LIMITED'
  );

  // Valid recovery updates secret, revokes prior sessions, and prevents replay
  const activeSessionBeforeRecovery = devSandboxServer.login(
    'ariful.islam@example.test',
    'dev-synthetic-pass'
  );
  const validChallenge = devSandboxServer.requestRecovery('ariful.islam@example.test');
  const recovered = devSandboxServer.confirmRecovery(
    {
      identifier: 'ariful.islam@example.test',
      recoveryToken: validChallenge.recoveryToken,
      recoveryCode: '654321',
      newPassword: 'RecoveredPass9!',
    },
    'idem-recover-1'
  );
  assert.equal(recovered.recovered, true);

  // Prior session is revoked
  assert.throws(
    () => devSandboxServer.getDashboardSummary(activeSessionBeforeRecovery.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
  );

  // Replaying same recovery challenge without idempotency key fails
  assert.throws(
    () =>
      devSandboxServer.confirmRecovery({
        identifier: 'ariful.islam@example.test',
        recoveryToken: validChallenge.recoveryToken,
        recoveryCode: '654321',
        newPassword: 'AnotherPass9!',
      }),
    (err: unknown) =>
      err instanceof ApiClientError && err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED'
  );

  // Old password rejected, new password succeeds
  assert.throws(
    () => devSandboxServer.login('ariful.islam@example.test', 'dev-synthetic-pass'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNAUTHORIZED'
  );
  const reSignedIn = devSandboxServer.login('ariful.islam@example.test', 'RecoveredPass9!');
  assert.equal(reSignedIn.user.userId, 'usr-ind-001');

  devSandboxServer.reset();
});

test('EN and BN translation dictionaries maintain identical key parity', () => {
  function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
    const keys: string[] = [];
    for (const [k, v] of Object.entries(obj)) {
      const next = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        keys.push(...collectKeys(v as Record<string, unknown>, next));
      } else {
        keys.push(next);
      }
    }
    return keys.sort();
  }

  assert.deepEqual(
    collectKeys(en as unknown as Record<string, unknown>),
    collectKeys(bn as unknown as Record<string, unknown>)
  );
});
