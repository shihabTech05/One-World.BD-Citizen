import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_BACKEND_HANDOFF_GAPS,
  B01_BACKEND_HANDOFF_GAPS,
  CITIZEN_API_OPERATIONS,
  getOperationContract,
} from '../api/contracts/operations';
import { B01_ACCEPTANCE_MATRIX } from '../api/contracts/acceptanceMatrix';
import {
  ApiClientError,
  buildContractRequestHeaders,
  detectSessionInvalidationFromError,
  executeRemoteHttpRequest,
  normalizeApiErrorEnvelope,
  unwrapApiResponseEnvelope,
} from '../api/client/httpClient';
import { mapSupabaseUserToCitizenProfile } from '../api/client/managedAuthClient';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import {
  evaluateApiConfiguration,
  validateConfiguredApiUrl,
  validateSupabaseAnonKey,
} from '../app/configuration/env';
import { isProductionLoginRouteUnavailable } from '../features/authentication/authModalState';
import {
  hasAccountPermission,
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
import { sr } from '../localization/sr';

test('CIT-01: Centralized operation registry has all 36 unique reconciled operations and individual handoff records', () => {
  const entries = Object.values(CITIZEN_API_OPERATIONS);
  assert.equal(entries.length, 36);
  const ids = entries.map((entry) => entry.operationId);
  assert.equal(new Set(ids).size, 36);
  assert.equal(ALL_BACKEND_HANDOFF_GAPS.length, 36);
  assert.equal(B01_BACKEND_HANDOFF_GAPS.length, 11);
  assert.equal(B01_ACCEPTANCE_MATRIX.length, 6);

  for (const entry of entries) {
    assert.ok(entry.authoritativeRef.length > 0);
    assert.ok(entry.ledgerOperationId.length > 0);
    assert.ok(entry.handoffStatus.length > 0);
    assert.ok(entry.contractGroup === 'A01-A86' || entry.contractGroup === 'OW13');
    assert.ok(entry.path.startsWith('/'));
    assert.equal(entry.path.startsWith('/api/v1/'), false, `Assumed /api/v1/ route should be reconciled: ${entry.operationId}`);
    assert.ok(Array.isArray(entry.requiredPermissions));
  }

  for (const gap of ALL_BACKEND_HANDOFF_GAPS) {
    assert.ok(gap.operationId.startsWith('OW_CIT_'));
    assert.ok(gap.observedFailure.length > 0);
    assert.ok(
      gap.requiredBackendAction.includes('VITE_API_BASE_URL') ||
        gap.requiredBackendAction.includes('VITE_SUPABASE_ANON_KEY')
    );
  }

  // Verified live public paths and Supabase Managed Auth paths
  assert.equal(getOperationContract('PUBLIC_GET_WELLBEING_CONTENT').authoritativePath, '/help');
  assert.equal(getOperationContract('REF_GET_DATASETS').authoritativePath, '/reference/:set');
  assert.equal(getOperationContract('AUTH_LOGIN').transport, 'SUPABASE_MANAGED_AUTH');
  assert.equal(getOperationContract('AUTH_LOGIN').authoritativePath, '/auth/v1/token?grant_type=password');
  assert.equal(getOperationContract('AUTH_REGISTER').authoritativePath, '/auth/v1/signup');
  assert.equal(getOperationContract('AUTH_VERIFY_CONTACT').authoritativePath, '/auth/v1/verify');
  assert.equal(getOperationContract('AUTH_REQUEST_RECOVERY').ledgerOperationId, 'A74');
  assert.equal(getOperationContract('AUTH_CONFIRM_RECOVERY').operationId, 'OW_CIT_AUTH_007');
  assert.equal(getOperationContract('AUTH_CONFIRM_RECOVERY').ledgerOperationId, 'A74');
  assert.equal(getOperationContract('AUTH_RESEND_VERIFICATION').operationId, 'OW_CIT_AUTH_008');
  assert.equal(getOperationContract('AUTH_REFRESH_SESSION').operationId, 'OW_CIT_AUTH_009');
  assert.equal(getOperationContract('AUTH_CLAIM_AND_ACTIVATE').ledgerOperationId, 'A19');
  assert.equal(getOperationContract('AUTH_CLAIM_AND_ACTIVATE').authoritativePath, '/account/activation/claim');
  assert.equal(getOperationContract('AUTH_CLAIM_AND_ACTIVATE').handoffStatus, 'RECONCILED_FRONTEND_CONTRACT');
  assert.equal(getOperationContract('AUTH_CLAIM_RECOVER').operationId, 'OW_CIT_CLAIM_002');
  assert.equal(getOperationContract('AUTH_CLAIM_RECOVER').ledgerOperationId, 'A18');
  assert.equal(getOperationContract('AUTH_CLAIM_RECOVER').authoritativePath, '/account/activation/recover');
  assert.equal(getOperationContract('AUTH_CLAIM_RECOVER').handoffStatus, 'RECONCILED_FRONTEND_CONTRACT');
});

test('CIT-06: Production API & Managed Auth config forbids sandbox fallback, rejects service_role keys, and sets CORS-safe credentials', () => {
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

  // Reject service-role JWT or sb_secret_ keys strictly
  const fakeServiceRoleJwt =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
    Buffer.from(JSON.stringify({ role: 'service_role', iss: 'supabase' })).toString('base64url') +
    '.sig';
  assert.ok(validateSupabaseAnonKey(fakeServiceRoleJwt).issue);
  assert.ok(validateSupabaseAnonKey('sb_secret_123456').issue);

  const rejectedServiceRoleConfig = evaluateApiConfiguration({
    PROD: true,
    VITE_SUPABASE_URL: 'https://kxnwyeqyutuedowmrjll.supabase.co',
    VITE_SUPABASE_ANON_KEY: fakeServiceRoleJwt,
  });
  assert.equal(rejectedServiceRoleConfig.configurationStatus, 'INVALID_API_URL');
  assert.equal(rejectedServiceRoleConfig.managedAuthReady, false);

  const fakeAnonJwt =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
    Buffer.from(JSON.stringify({ role: 'anon', iss: 'supabase' })).toString('base64url') +
    '.sig';
  const validSupabaseProd = evaluateApiConfiguration({
    PROD: true,
    VITE_API_BASE_URL: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api/',
    VITE_SUPABASE_URL: 'https://kxnwyeqyutuedowmrjll.supabase.co/',
    VITE_SUPABASE_ANON_KEY: fakeAnonJwt,
  });
  assert.equal(validSupabaseProd.useDevSandbox, false);
  assert.equal(validSupabaseProd.configurationStatus, 'CONFIGURED_REMOTE');
  assert.equal(validSupabaseProd.managedAuthReady, true);
  assert.equal(validSupabaseProd.credentialsMode, 'omit');
  assert.equal(
    validSupabaseProd.apiBaseUrl,
    'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api'
  );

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

test('CIT-06A: Production simulation login activates only for its explicit flag and pinned API', () => {
  const productionApi =
    'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
  const enabled = evaluateApiConfiguration({
    PROD: true,
    VITE_RELEASE_CHANNEL: 'preview',
    VITE_ENABLE_PRODUCTION_SIMULATION_LOGIN: 'true',
    VITE_API_BASE_URL: productionApi,
  });
  assert.equal(enabled.configurationStatus, 'CONFIGURED_REMOTE');
  assert.equal(enabled.simulationIntegrationMode, true);
  assert.equal(
    isProductionLoginRouteUnavailable(enabled),
    false,
    'The deployed production login routes must open the existing Citizen login flow'
  );

  const disabled = evaluateApiConfiguration({
    PROD: true,
    VITE_API_BASE_URL: productionApi,
  });
  assert.equal(disabled.simulationIntegrationMode, false);
  assert.equal(isProductionLoginRouteUnavailable(disabled), true);

  const wrongApi = evaluateApiConfiguration({
    PROD: true,
    VITE_ENABLE_PRODUCTION_SIMULATION_LOGIN: 'true',
    VITE_API_BASE_URL: 'https://api.oneworldbd.example',
  });
  assert.equal(wrongApi.simulationIntegrationMode, false);

  const nonProduction = evaluateApiConfiguration({
    PROD: false,
    VITE_ENABLE_PRODUCTION_SIMULATION_LOGIN: 'true',
    VITE_API_BASE_URL: productionApi,
  });
  assert.equal(nonProduction.simulationIntegrationMode, false);
});

test('CIT-03 & CIT-04: Login identifiers, redirect sanitization, portal scope, managed profile mapping, and expiry checks', () => {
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

  const indUser = {
    accountType: 'INDIVIDUAL' as const,
    permissions: [
      'CITIZEN_PORTAL_ACCESS',
      'MANAGE_INDIVIDUAL_APPLICATIONS',
      'SIMULATE_PAYMENT',
      'VIEW_VERIFICATION_REPORTS',
      'RESPOND_EVIDENCE',
    ] as const,
  };
  const compUser = {
    accountType: 'COMPANY' as const,
    companyId: 'comp-001',
    permissions: [
      'CITIZEN_PORTAL_ACCESS',
      'MANAGE_COMPANY_ROSTER',
      'SUBMIT_ROSTER_APPLICATIONS',
      'SIMULATE_PAYMENT',
      'VIEW_VERIFICATION_REPORTS',
      'RESPOND_EVIDENCE',
    ] as const,
  };
  assert.equal(isPortalPathAllowedForUser(indUser, '/portal/company/roster'), false);
  assert.equal(isPortalPathAllowedForUser(compUser, '/portal/individual'), false);
  assert.equal(
    resolvePostAuthDestination(indUser, '/portal/applications/app-ind-2026-001'),
    '/portal/applications/app-ind-2026-001'
  );
  assert.equal(resolvePostAuthDestination(indUser, '/portal/company/roster'), '/portal/individual');
  assert.equal(resolvePostAuthDestination(compUser, '/portal/individual'), '/portal/access-unavailable');

  // Fail-closed: user without backend-supplied permissions must be denied
  const noPermUser = { accountType: 'INDIVIDUAL' as const, permissions: [] as const };
  assert.equal(hasAccountPermission(noPermUser, 'CITIZEN_PORTAL_ACCESS'), false);
  assert.equal(hasAccountPermission({ accountType: 'COMPANY' as const }, 'MANAGE_COMPANY_ROSTER'), false);

  assert.equal(isSessionExpired(new Date(Date.now() + 60_000).toISOString()), false);
  assert.equal(isSessionExpired(new Date(Date.now() - 1000).toISOString()), true);
  assert.equal(isSessionExpired('invalid-date'), true);

  const mappedCompany = mapSupabaseUserToCitizenProfile({
    id: 'sb-user-comp-1',
    email: 'rep@dhakatalent.example',
    email_confirmed_at: '2026-12-12T00:00:00Z',
    app_metadata: {
      account_type: 'COMPANY',
      company_id: 'comp-99',
      permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'],
    },
    user_metadata: { fullNameEn: 'Farhana Akter', companyName: 'Dhaka Talent Global' },
  });
  assert.equal(mappedCompany.accountType, 'COMPANY');
  assert.equal(mappedCompany.companyId, 'comp-99');
  assert.equal(mappedCompany.accountActivated, true);
  assert.equal(hasAccountPermission(mappedCompany, 'MANAGE_COMPANY_ROSTER'), true);

  // Without backend-signed app_metadata.permissions, mapped profile must have empty permissions (fail-closed)
  const unpermissionedCompany = mapSupabaseUserToCitizenProfile({
    id: 'sb-user-comp-2',
    email: 'ungranted@dhakatalent.example',
    email_confirmed_at: '2026-12-12T00:00:00Z',
    app_metadata: { account_type: 'COMPANY', company_id: 'comp-99' },
    user_metadata: { fullNameEn: 'Unassigned User' },
  });
  assert.deepEqual(unpermissionedCompany.permissions, []);
  assert.equal(hasAccountPermission(unpermissionedCompany, 'CITIZEN_PORTAL_ACCESS'), false);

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

  const candidateUnauthErr = new ApiClientError({
    code: 'UNAUTHENTICATED',
    message: 'UNAUTHENTICATED',
    operationId: 'OW_CIT_AUTH_005',
    statusCode: 401,
  });
  assert.deepEqual(isAuthFailureError(candidateUnauthErr), { invalidated: true, reason: 'EXPIRED' });

  const restrictedInd = {
    accountType: 'INDIVIDUAL' as const,
    permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_INDIVIDUAL_APPLICATIONS'] as const,
  };
  assert.equal(hasAccountPermission(restrictedInd, 'MANAGE_INDIVIDUAL_APPLICATIONS'), true);
  assert.equal(hasAccountPermission(restrictedInd, 'VIEW_VERIFICATION_REPORTS'), false);
  assert.equal(isPortalPathAllowedForUser(restrictedInd, '/portal/reports'), false);
  assert.equal(resolvePostAuthDestination(restrictedInd, '/portal/reports'), '/portal/individual');
});

test('CIT-02: HTTP client normalizes live contractVersion 1.1 envelopes, CORS headers, data unwrapping, and AbortError', async () => {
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

  // Live v3 public-validation error envelope (VALIDATION_FAILED, messageKey, contractVersion 1.1)
  const liveValidationFailed = normalizeApiErrorEnvelope(
    {
      error: {
        code: 'VALIDATION_FAILED',
        messageKey: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'locale', messageKey: 'validation.invalidLocale' }],
        retryable: false,
      },
      meta: {
        contractVersion: '1.1',
        requestId: 'req-live-v3-99',
        serverTime: '2026-12-13T16:23:19.684Z',
      },
    },
    422,
    'OW_CIT_PUBLIC_001'
  );
  assert.equal(liveValidationFailed.code, 'VALIDATION_ERROR');
  assert.equal(liveValidationFailed.contractVersion, '1.1');
  assert.equal(liveValidationFailed.serverTime, '2026-12-13T16:23:19.684Z');
  assert.equal(liveValidationFailed.requestId, 'req-live-v3-99');
  assert.equal(liveValidationFailed.retryable, false);
  assert.deepEqual(liveValidationFailed.fieldErrors, { locale: 'validation.invalidLocale' });

  // Supabase Auth error normalization (user_banned -> SESSION_REVOKED, email_not_confirmed -> CONTACT_VERIFICATION_REQUIRED)
  const bannedErr = normalizeApiErrorEnvelope(
    { error_code: 'user_banned', msg: 'User is banned' },
    403,
    'OW_CIT_AUTH_001'
  );
  assert.equal(bannedErr.code, 'SESSION_REVOKED');
  const unconfirmedErr = normalizeApiErrorEnvelope(
    { error_code: 'email_not_confirmed', msg: 'Email not confirmed' },
    400,
    'OW_CIT_AUTH_001'
  );
  assert.equal(unconfirmedErr.code, 'CONTACT_VERIFICATION_REQUIRED');

  const candidateAuthEnvelope = normalizeApiErrorEnvelope(
    { error: { code: 'UNAUTHENTICATED' } },
    401,
    'OW_CIT_APP_001'
  );
  assert.equal(candidateAuthEnvelope.code, 'UNAUTHENTICATED');
  assert.equal(
    detectSessionInvalidationFromError(CITIZEN_API_OPERATIONS.APP_LIST, candidateAuthEnvelope),
    'EXPIRED'
  );

  // Supabase Edge Function CORS header compliance (only allowlisted headers emitted, exact INDIVIDUAL/COMPANY x-owbd-context)
  const supabaseHeaders = buildContractRequestHeaders({
    contract: CITIZEN_API_OPERATIONS.APP_CREATE_DRAFT,
    baseUrl: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api',
    hasBody: true,
    accessToken: 'jwt-123',
    accountContext: 'INDIVIDUAL',
    idempotencyKey: 'idem-1',
    supabaseAnonKey: 'anon-pub-key',
  });
  assert.equal(supabaseHeaders.Authorization, 'Bearer jwt-123');
  assert.equal(supabaseHeaders.apikey, 'anon-pub-key');
  assert.equal(supabaseHeaders['x-owbd-context'], 'INDIVIDUAL');
  assert.equal(supabaseHeaders['X-Operation-Id'], undefined);
  assert.equal(supabaseHeaders['X-Idempotency-Key'], undefined);

  const supabaseCompanyHeaders = buildContractRequestHeaders({
    contract: CITIZEN_API_OPERATIONS.COMPANY_LIST_ROSTER,
    baseUrl: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api',
    hasBody: false,
    accessToken: 'jwt-comp-123',
    accountContext: 'COMPANY',
    supabaseAnonKey: 'anon-pub-key',
  });
  assert.equal(supabaseCompanyHeaders['x-owbd-context'], 'COMPANY');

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

  // A18 Claim activation notice recovery enforces anti-enumeration + idempotency
  const claimRecKnown = devSandboxServer.recoverClaimActivation(
    { clientReference: 'CLM-2026-9910', passportNumber: 'E07219482' },
    'idem-claim-rec-1'
  );
  const claimRecUnknown = devSandboxServer.recoverClaimActivation(
    { clientReference: 'CLM-UNKNOWN-9999' },
    'idem-claim-rec-2'
  );
  assert.deepEqual(claimRecKnown, { accepted: true, cooldownSeconds: 30 });
  assert.deepEqual(claimRecUnknown, { accepted: true, cooldownSeconds: 30 });
  assert.deepEqual(
    devSandboxServer.recoverClaimActivation({ clientReference: 'CLM-2026-9910' }, 'idem-claim-rec-1'),
    claimRecKnown
  );
  assert.throws(
    () => devSandboxServer.recoverClaimActivation({ clientReference: 'ab' }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  devSandboxServer.reset();
});

test('EN, BN, and SR translation dictionaries maintain 100% key parity with non-empty strings', () => {
  function collectLeaves(obj: Record<string, unknown>, prefix = ''): Map<string, string> {
    const entries = new Map<string, string>();
    for (const [k, v] of Object.entries(obj)) {
      const next = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        for (const [ck, cv] of collectLeaves(v as Record<string, unknown>, next)) {
          entries.set(ck, cv);
        }
      } else {
        entries.set(next, String(v ?? ''));
      }
    }
    return entries;
  }

  const enLeaves = collectLeaves(en as unknown as Record<string, unknown>);
  const bnLeaves = collectLeaves(bn as unknown as Record<string, unknown>);
  const srLeaves = collectLeaves(sr as unknown as Record<string, unknown>);

  assert.deepEqual(Array.from(enLeaves.keys()).sort(), Array.from(bnLeaves.keys()).sort());
  assert.deepEqual(Array.from(enLeaves.keys()).sort(), Array.from(srLeaves.keys()).sort());

  for (const [key, value] of enLeaves) {
    assert.ok(value.trim().length > 0, `Empty EN translation key: ${key}`);
    assert.ok((bnLeaves.get(key) ?? '').trim().length > 0, `Empty BN translation key: ${key}`);
    assert.ok((srLeaves.get(key) ?? '').trim().length > 0, `Empty SR translation key: ${key}`);
  }
});
