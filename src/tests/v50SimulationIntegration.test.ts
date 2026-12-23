import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVED_CANDIDATE_API_PATH,
  APPROVED_CANDIDATE_API_URL,
  APPROVED_MANAGED_AUTH_ORIGIN,
  APPROVED_PRODUCTION_API_PATH,
  evaluateApiConfiguration,
  isApprovedCandidateApiUrl,
} from '../app/configuration/env';
import {
  CITIZEN_API_OPERATIONS,
  SIMULATION_BACKEND_CONTRACTS,
} from '../api/contracts/operations';
import { ApiClientError } from '../api/client/httpClient';
import {
  extractApiRequestId,
  formatUserFacingApiError,
} from '../api/contracts/runtimeValidators';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { citizenApi } from '../api/endpoints/citizenApi';
import { managedAuthClient } from '../api/client/managedAuthClient';
import {
  isSyntheticProviderEmailAlias,
  isValidBdPhone,
  normalizeBangladeshPhone,
  normalizeBengaliDigits,
  normalizeSimulationLoginCode,
  sanitizeCitizenDisplayEmail,
  validateSimulationPasswordPolicy,
} from '../utilities/validation';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const SAMPLE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.signatureplaceholder';

function createJwtLikeToken(subject: string, expOffsetSeconds = 3600): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: subject,
      role: 'authenticated',
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  ).toString('base64url');
  return `${header}.${payload}.sig`;
}

test('V50-01: Candidate v50 contracts stay isolated from 36 canonical Citizen operations', () => {
  assert.equal(Object.keys(CITIZEN_API_OPERATIONS).length, 36);
  assert.equal(SIMULATION_BACKEND_CONTRACTS.SIM_FIRST_TIME.method, 'POST');
  assert.equal(SIMULATION_BACKEND_CONTRACTS.SIM_FIRST_TIME.path, '/account/simulation/first-time');
  assert.equal(SIMULATION_BACKEND_CONTRACTS.SIM_SET_PASSWORD.method, 'POST');
  assert.equal(SIMULATION_BACKEND_CONTRACTS.SIM_SET_PASSWORD.path, '/account/simulation/set-password');
  assert.equal(SIMULATION_BACKEND_CONTRACTS.SIM_LOGIN.method, 'POST');
  assert.equal(SIMULATION_BACKEND_CONTRACTS.SIM_LOGIN.path, '/account/simulation/login');
  assert.equal(SIMULATION_BACKEND_CONTRACTS.SIM_FORGOT_PASSWORD.method, 'POST');
  assert.equal(SIMULATION_BACKEND_CONTRACTS.SIM_FORGOT_PASSWORD.path, '/account/simulation/forgot-password');
  assert.equal(SIMULATION_BACKEND_CONTRACTS.SIM_GET_CASE_PROFILE.method, 'GET');
  assert.equal(SIMULATION_BACKEND_CONTRACTS.SIM_GET_CASE_PROFILE.path, '/account/simulation/profile/:caseId');
});

test('V50-02: Environment configuration enforces non-production candidate opt-in and fail-closed production origin', () => {
  assert.equal(isApprovedCandidateApiUrl(APPROVED_CANDIDATE_API_URL), true);
  assert.equal(
    isApprovedCandidateApiUrl(`https://kxnwyeqyutuedowmrjll.supabase.co${APPROVED_PRODUCTION_API_PATH}`),
    false
  );
  assert.equal(
    isApprovedCandidateApiUrl('https://evil.example.com/functions/v1/owbd-api-candidate'),
    false
  );

  // Default (no opt-in) rejects owbd-api-candidate even in dev
  const defaultCandidate = evaluateApiConfiguration({
    PROD: false,
    MODE: 'development',
    VITE_API_BASE_URL: APPROVED_CANDIDATE_API_URL,
    VITE_SUPABASE_URL: APPROVED_MANAGED_AUTH_ORIGIN,
    VITE_SUPABASE_ANON_KEY: SAMPLE_ANON_KEY,
  });
  assert.equal(defaultCandidate.simulationIntegrationMode, false);
  assert.equal(defaultCandidate.configurationStatus, 'INVALID_API_URL');

  // Production build rejects owbd-api-candidate EVEN IF opt-in flag is set
  const prodCandidate = evaluateApiConfiguration({
    PROD: true,
    MODE: 'production',
    VITE_ENABLE_CANDIDATE_SIMULATION_MODE: 'true',
    VITE_API_BASE_URL: APPROVED_CANDIDATE_API_URL,
    VITE_SUPABASE_URL: APPROVED_MANAGED_AUTH_ORIGIN,
    VITE_SUPABASE_ANON_KEY: SAMPLE_ANON_KEY,
  });
  assert.equal(prodCandidate.simulationIntegrationMode, false);
  assert.equal(prodCandidate.configurationStatus, 'INVALID_API_URL');

  // Certified-production channel rejects owbd-api-candidate EVEN IF PROD=false
  const certifiedCandidate = evaluateApiConfiguration({
    PROD: false,
    MODE: 'staging',
    VITE_RELEASE_CHANNEL: 'certified-production',
    VITE_ENABLE_CANDIDATE_SIMULATION_MODE: 'true',
    VITE_API_BASE_URL: APPROVED_CANDIDATE_API_URL,
    VITE_SUPABASE_URL: APPROVED_MANAGED_AUTH_ORIGIN,
    VITE_SUPABASE_ANON_KEY: SAMPLE_ANON_KEY,
  });
  assert.equal(certifiedCandidate.simulationIntegrationMode, false);
  assert.equal(certifiedCandidate.configurationStatus, 'INVALID_API_URL');

  // Explicit non-production opt-in approves ONLY exact owbd-api-candidate URL
  const nonProdCandidate = evaluateApiConfiguration({
    PROD: false,
    MODE: 'development',
    VITE_ENABLE_CANDIDATE_SIMULATION_MODE: 'true',
    VITE_API_BASE_URL: APPROVED_CANDIDATE_API_URL,
    VITE_SUPABASE_URL: APPROVED_MANAGED_AUTH_ORIGIN,
    VITE_SUPABASE_ANON_KEY: SAMPLE_ANON_KEY,
  });
  assert.equal(nonProdCandidate.simulationIntegrationMode, true);
  assert.equal(nonProdCandidate.configurationStatus, 'CONFIGURED_REMOTE');
  assert.equal(nonProdCandidate.apiBaseUrl, APPROVED_CANDIDATE_API_URL);
  assert.equal(nonProdCandidate.useDevSandbox, false);

  // Even with non-production opt-in, arbitrary host is still rejected
  const arbitraryHostCandidate = evaluateApiConfiguration({
    PROD: false,
    MODE: 'development',
    VITE_ENABLE_CANDIDATE_SIMULATION_MODE: 'true',
    VITE_API_BASE_URL: `https://untrusted.example.com${APPROVED_CANDIDATE_API_PATH}`,
    VITE_SUPABASE_URL: APPROVED_MANAGED_AUTH_ORIGIN,
    VITE_SUPABASE_ANON_KEY: SAMPLE_ANON_KEY,
  });
  assert.equal(arbitraryHostCandidate.configurationStatus, 'INVALID_API_URL');
});

test('V50-03: Phone normalization, Bengali digits, password policy (code points & UTF-8 bytes), and synthetic email scrubbing', () => {
  assert.equal(normalizeBengaliDigits('০১৭২২২২২২২২'), '01722222222');
  assert.equal(normalizeBangladeshPhone('01722222222'), '+8801722222222');
  assert.equal(normalizeBangladeshPhone('8801722222222'), '+8801722222222');
  assert.equal(normalizeBangladeshPhone('+880 1722-222222'), '+8801722222222');
  assert.equal(normalizeBangladeshPhone('০১৭২২-২২২২২২'), '+8801722222222');
  assert.equal(normalizeBangladeshPhone('+8801122222222'), null);
  assert.equal(normalizeBangladeshPhone('12345'), null);
  assert.equal(isValidBdPhone('০১৭১২৩৪৫৬৭৮'), true);

  assert.equal(normalizeSimulationLoginCode(' ২২২২২২ '), '222222');
  assert.equal(normalizeSimulationLoginCode(' 111111 '), '111111');

  // Password policy: min 8 Unicode code points, max 72 UTF-8 bytes, no control chars
  assert.equal(validateSimulationPasswordPolicy('short7!', 'short7!').reason, 'minLength');
  assert.equal(validateSimulationPasswordPolicy('ValidPass1!', 'Different1!').reason, 'mismatch');
  assert.equal(validateSimulationPasswordPolicy('Valid\nPass1!', 'Valid\nPass1!').reason, 'controlChars');
  assert.equal(validateSimulationPasswordPolicy('Valid\x00Pass1!', 'Valid\x00Pass1!').reason, 'controlChars');
  assert.equal(validateSimulationPasswordPolicy('a'.repeat(73), 'a'.repeat(73)).reason, 'maxBytes');
  // 25 Bengali characters = 75 UTF-8 bytes (>72 bytes even though only 25 code points)
  const bengaliTooLong = 'ক'.repeat(25);
  assert.equal(validateSimulationPasswordPolicy(bengaliTooLong, bengaliTooLong).reason, 'maxBytes');
  // 8 Bengali characters = 24 UTF-8 bytes (valid)
  const bengaliValid = 'কখগঘঙচছজ';
  assert.equal(validateSimulationPasswordPolicy(bengaliValid, bengaliValid).valid, true);
  assert.equal(validateSimulationPasswordPolicy('StrongPass9!', 'StrongPass9!').valid, true);

  // Synthetic provider email alias detection & scrubbing
  assert.equal(isSyntheticProviderEmailAlias('sim-cit-22201@sim.owbd.internal'), true);
  assert.equal(isSyntheticProviderEmailAlias('case.123@simulation.oneworld.bd'), true);
  assert.equal(isSyntheticProviderEmailAlias('citizen@example.invalid'), true);
  assert.equal(isSyntheticProviderEmailAlias('rahim.real@gmail.com'), false);
  assert.equal(sanitizeCitizenDisplayEmail('sim-cit-22201@sim.owbd.internal'), '');
  assert.equal(sanitizeCitizenDisplayEmail('rahim.real@gmail.com'), 'rahim.real@gmail.com');
});

test('V50-04: Exact HTTP wire payloads, redirect:error, and zero legacy/direct-Supabase fallback on candidate v50', async () => {
  const originalFetch = globalThis.fetch;
  const recordedCalls: Array<{
    url: string;
    method: string;
    redirect: RequestRedirect | undefined;
    authHeader: string | null;
    body: unknown;
  }> = [];

  const accessToken = createJwtLikeToken('sim-subject-222');
  const refreshToken = 'sim-refresh-token-v50';

  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);
    const rawBody = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    recordedCalls.push({
      url,
      method,
      redirect: init?.redirect,
      authHeader: headers.get('Authorization'),
      body: rawBody,
    });

    if (url === `${APPROVED_CANDIDATE_API_URL}/account/simulation/first-time`) {
      return new Response(
        JSON.stringify({
          next: 'CREATE_PASSWORD',
          setupToken: 'setup-tok-v50-opaque-123456',
          expiresAt: new Date(Date.now() + 600_000).toISOString(),
          caseId: 'app-2026-22201',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url === `${APPROVED_CANDIDATE_API_URL}/account/simulation/set-password`) {
      return new Response(
        JSON.stringify({
          next: 'PROFILE',
          caseId: 'app-2026-22201',
          session: {
            access_token: accessToken,
            refresh_token: refreshToken,
            token_type: 'bearer',
            expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url === `${APPROVED_CANDIDATE_API_URL}/account/simulation/login`) {
      return new Response(
        JSON.stringify({
          next: 'PROFILE',
          caseId: 'app-2026-22201',
          session: {
            access_token: accessToken,
            refresh_token: refreshToken,
            token_type: 'bearer',
            expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url === `${APPROVED_CANDIDATE_API_URL}/account/simulation/forgot-password`) {
      return new Response(
        JSON.stringify({
          error: {
            code: 'RECOVERY_UNAVAILABLE',
            message: 'Password recovery is unavailable in simulation.',
          },
          requestId: 'req-v50-forgot-99',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url === `${APPROVED_CANDIDATE_API_URL}/account/simulation/profile/app-2026-22201`) {
      return new Response(
        JSON.stringify({
          clientRef: 'OWBD-CIT-22201',
          caseId: 'app-2026-22201',
          applicationVersionId: 'ver-22201-v1',
          reference: 'OWBD-2026-22201',
          status: 'SERBIA_OFFICE_PROCESSING',
          officeStage: 'Serbia Office Verification',
          personal: {
            fullNameEn: 'Kamrul Hasan',
            phone: '+8801722222222',
            email: 'sim-cit-22201@sim.owbd.internal',
          },
          submittingCompany: {
            name: 'Meghna Skilled Mobility Ltd.',
          },
          declaredEmployer: {
            name: 'Novi Sad Metalworks d.o.o.',
            roleTitle: 'Certified MIG Welder',
          },
          documents: [
            {
              fileId: 'doc-sim-1',
              fieldId: 'DOC_PASSPORT_BIO',
              reference: 'passport_bio_sim.pdf',
              result: 'UPLOADED',
              version: 1,
              simulatedReference: true,
            },
          ],
          allowedActions: ['VIEW_APPLICATION', 'VIEW_RECEIPT'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (url === `${APPROVED_CANDIDATE_API_URL}/session/access`) {
      return new Response(
        JSON.stringify({
          subjectId: 'sim-subject-222',
          activeRoles: ['CITIZEN_INDIVIDUAL'],
          allowedWorkspaces: ['CITIZEN_INDIVIDUAL'],
          accountStatus: 'ACTIVE',
          isActive: true,
          accountActivated: true,
          clientRef: 'OWBD-CIT-22201',
          fullNameEn: 'Kamrul Hasan',
          phone: '+8801722222222',
          email: 'sim-cit-22201@sim.owbd.internal',
          preferredLanguage: 'en',
          allowedActions: ['A78', 'A23', 'A33', 'A36', 'A40', 'A46', 'A48'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: `Unexpected URL ${url}` } }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    globalThis.fetch = mockFetch;

    const remoteOpts = {
      baseUrlOverride: APPROVED_CANDIDATE_API_URL,
      allowCandidateSimulation: true,
    };

    // 1. First-time verification
    const firstTimeRes = await citizenApi.simulationFirstTime(
      { phone: '০১৭২২২২২২২২', code: '২২২২২২' },
      remoteOpts
    );
    assert.equal(firstTimeRes.next, 'CREATE_PASSWORD');
    if (firstTimeRes.next !== 'CREATE_PASSWORD') {
      assert.fail('Expected CREATE_PASSWORD');
    }
    assert.equal(firstTimeRes.setupToken, 'setup-tok-v50-opaque-123456');

    // 2. Set password (also establishes AuthSession internally with synthetic email stripped!)
    const setPwOutcome = await citizenApi.simulationSetPassword(
      {
        setupToken: firstTimeRes.setupToken,
        password: 'MyStrongPassword9!',
        confirmPassword: 'MyStrongPassword9!',
      },
      remoteOpts
    );
    assert.equal(setPwOutcome.response.next, 'PROFILE');
    assert.equal(setPwOutcome.response.session.access_token, accessToken);
    assert.equal(setPwOutcome.session.authMode, 'SIMULATION_PASSWORD');
    assert.equal(setPwOutcome.session.activeCaseId, 'app-2026-22201');
    assert.equal(setPwOutcome.session.user.email, '');

    // 3. Direct token session establishment test
    const directSession = await managedAuthClient.establishSessionFromSimulationTokens(
      setPwOutcome.response.session,
      {
        caseId: setPwOutcome.response.caseId,
        phone: '+8801722222222',
        baseUrlOverride: APPROVED_CANDIDATE_API_URL,
        allowCandidateSimulation: true,
        fetchImpl: mockFetch,
      }
    );
    assert.equal(directSession.authMode, 'SIMULATION_PASSWORD');
    assert.equal(directSession.activeCaseId, 'app-2026-22201');
    assert.equal(directSession.user.email, '');

    // 4. Returning login
    const loginOutcome = await citizenApi.simulationLogin(
      { phone: '01722222222', password: 'MyStrongPassword9!' },
      remoteOpts
    );
    assert.equal(loginOutcome.response.next, 'PROFILE');
    assert.equal(loginOutcome.session.authMode, 'SIMULATION_PASSWORD');

    // 5. Forgot password returns 503 RECOVERY_UNAVAILABLE with requestId
    await assert.rejects(
      () => citizenApi.simulationForgotPassword(remoteOpts),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.shape.code === 'RECOVERY_UNAVAILABLE' &&
        err.shape.statusCode === 503 &&
        extractApiRequestId(err) === 'req-v50-forgot-99'
    );

    // 6. Case-scoped profile projection
    const caseProfile = await citizenApi.getSimulationCaseProfile(
      accessToken,
      'app-2026-22201',
      undefined,
      remoteOpts
    );
    assert.equal(caseProfile.caseId, 'app-2026-22201');
    assert.equal(caseProfile.officeStage, 'Serbia Office Verification');
    assert.equal(caseProfile.documents[0]?.simulatedReference, true);
    const subCompany = caseProfile.submittingCompany;
    assert.equal(
      typeof subCompany === 'object' && subCompany !== null ? subCompany.name : subCompany,
      'Meghna Skilled Mobility Ltd.'
    );

    // Verify wire details: exact paths, exact JSON keys, redirect:'error', ZERO legacy/Supabase password grant calls
    const firstTimeCall = recordedCalls.find((c) => c.url.endsWith('/account/simulation/first-time'))!;
    assert.equal(firstTimeCall.method, 'POST');
    assert.equal(firstTimeCall.redirect, 'error');
    assert.deepEqual(firstTimeCall.body, { phone: '+8801722222222', code: '222222' });

    const setPwCall = recordedCalls.find((c) => c.url.endsWith('/account/simulation/set-password'))!;
    assert.equal(setPwCall.method, 'POST');
    assert.equal(setPwCall.redirect, 'error');
    assert.deepEqual(setPwCall.body, {
      setupToken: 'setup-tok-v50-opaque-123456',
      password: 'MyStrongPassword9!',
      confirmPassword: 'MyStrongPassword9!',
    });

    const loginCall = recordedCalls.find((c) => c.url.endsWith('/account/simulation/login'))!;
    assert.equal(loginCall.method, 'POST');
    assert.equal(loginCall.redirect, 'error');
    assert.deepEqual(loginCall.body, { phone: '+8801722222222', password: 'MyStrongPassword9!' });

    const forgotCall = recordedCalls.find((c) => c.url.endsWith('/account/simulation/forgot-password'))!;
    assert.equal(forgotCall.method, 'POST');
    assert.equal(forgotCall.redirect, 'error');
    assert.deepEqual(forgotCall.body, {});

    const profileCall = recordedCalls.find((c) => c.url.endsWith('/account/simulation/profile/app-2026-22201'))!;
    assert.equal(profileCall.method, 'GET');
    assert.equal(profileCall.redirect, 'error');
    assert.equal(profileCall.authHeader, `Bearer ${accessToken}`);

    // Strictly zero forbidden legacy or direct-Supabase password grant paths
    assert.equal(
      recordedCalls.some((c) => c.url.includes('/auth/simulation/code-login')),
      false
    );
    assert.equal(
      recordedCalls.some((c) => c.url.includes('/auth/v1/token?grant_type=password')),
      false
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('V50-05: Full stateful sandbox flows — first-time setup, returning login, interrupted setup recovery, 409 SETUP_BUSY, expiry, and cross-case isolation', async () => {
  devSandboxServer.reset();

  // 1. First-time applicant usr-ind-222 using Bengali digits
  const ft = await citizenApi.simulationFirstTime({ phone: '০১৭২২২২২২২২', code: '২২২২২২' });
  assert.equal(ft.next, 'CREATE_PASSWORD');
  if (ft.next !== 'CREATE_PASSWORD') {
    assert.fail('Expected CREATE_PASSWORD');
  }
  assert.ok(ft.setupToken);

  // 2. Simulate 409 SETUP_BUSY with retryAfterSeconds
  devSandboxServer.simulateSetupBusyForTesting(ft.setupToken, 12);
  await assert.rejects(
    () =>
      citizenApi.simulationSetPassword({
        setupToken: ft.setupToken,
        password: 'FirstPassword9!',
        confirmPassword: 'FirstPassword9!',
      }),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.code === 'SETUP_BUSY' &&
      err.shape.statusCode === 409 &&
      err.shape.retryAfterSeconds === 12
  );
  devSandboxServer.clearSetupBusyForTesting(ft.setupToken);

  // 3. Simulate interrupted setup (503 TEMPORARILY_UNAVAILABLE), then recover with a REPLACEMENT password
  devSandboxServer.simulateInterruptedSetupForTesting(ft.setupToken);
  await assert.rejects(
    () =>
      citizenApi.simulationSetPassword({
        setupToken: ft.setupToken,
        password: 'FirstPassword9!',
        confirmPassword: 'FirstPassword9!',
      }),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.code === 'TEMPORARILY_UNAVAILABLE' &&
      err.shape.statusCode === 503
  );

  // Retry with a different replacement password while setupToken is still valid -> succeeds!
  const setOutcome = await citizenApi.simulationSetPassword({
    setupToken: ft.setupToken,
    password: 'ReplacementPass8!',
    confirmPassword: 'ReplacementPass8!',
  });
  assert.equal(setOutcome.response.next, 'PROFILE');
  assert.ok(setOutcome.session.accessToken);
  assert.equal(setOutcome.response.caseId, 'app-ind-2026-222');
  assert.equal(setOutcome.session.authMode, 'SIMULATION_PASSWORD');

  // 4. Subsequent first-time call returns LOGIN without setupToken
  const secondFt = await citizenApi.simulationFirstTime({ phone: '01722222222', code: '222222' });
  assert.equal(secondFt.next, 'LOGIN');
  assert.equal('setupToken' in secondFt, false);

  // 5. Returning login with wrong password fails with 401 UNAVAILABLE (mapped to neutral credentials error)
  try {
    await citizenApi.simulationLogin({ phone: '01722222222', password: 'WrongPassword9!' });
    assert.fail('Expected 401 UNAVAILABLE for wrong password');
  } catch (err) {
    assert.ok(err instanceof ApiClientError);
    assert.equal(err.shape.code, 'UNAVAILABLE');
    assert.equal(err.shape.statusCode, 401);
    assert.equal(formatUserFacingApiError(err, en), en.auth.simulationInvalidCredentials);
  }

  // Compare with 503 UNAVAILABLE which maps to serverUnavailable (NOT invalid credentials)
  const serverDownErr = new ApiClientError({
    code: 'UNAVAILABLE',
    message: 'Service temporarily unavailable.',
    operationId: SIMULATION_BACKEND_CONTRACTS.SIM_LOGIN.operationId,
    statusCode: 503,
  });
  assert.equal(formatUserFacingApiError(serverDownErr, en), en.errors.serverUnavailable);

  // 6. Returning login with the replacement password succeeds
  const loginOutcome222 = await citizenApi.simulationLogin({
    phone: '01722222222',
    password: 'ReplacementPass8!',
  });
  assert.equal(loginOutcome222.response.next, 'PROFILE');
  assert.equal(loginOutcome222.session.authMode, 'SIMULATION_PASSWORD');

  // 7. Second independent applicant usr-ind-333 (self-applicant, no POA/company required)
  const ft333 = await citizenApi.simulationFirstTime({ phone: '+8801733333333', code: '333333' });
  assert.equal(ft333.next, 'CREATE_PASSWORD');
  if (ft333.next !== 'CREATE_PASSWORD') {
    assert.fail('Expected CREATE_PASSWORD for usr-ind-333');
  }

  // Test expired setupToken -> 401 UNAVAILABLE
  devSandboxServer.expireSimulationSetupTokenForTesting(ft333.setupToken);
  await assert.rejects(
    () =>
      citizenApi.simulationSetPassword({
        setupToken: ft333.setupToken,
        password: 'ApplicantThree9!',
        confirmPassword: 'ApplicantThree9!',
      }),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.code === 'UNAVAILABLE' &&
      err.shape.statusCode === 401
  );

  // Fresh setupToken succeeds
  const ft333Fresh = await citizenApi.simulationFirstTime({ phone: '01733333333', code: '333333' });
  if (ft333Fresh.next !== 'CREATE_PASSWORD') {
    assert.fail('Expected CREATE_PASSWORD on fresh verification for usr-ind-333');
  }
  const setOutcome333 = await citizenApi.simulationSetPassword({
    setupToken: ft333Fresh.setupToken,
    password: 'ApplicantThree9!',
    confirmPassword: 'ApplicantThree9!',
  });
  assert.equal(setOutcome333.response.next, 'PROFILE');

  // 8. Case-scoped profiles and strict cross-case isolation between usr-ind-222 and usr-ind-333
  const profile222 = await citizenApi.getSimulationCaseProfile(
    loginOutcome222.session.accessToken,
    'app-ind-2026-222'
  );
  assert.equal(profile222.clientRef, 'OWBD-CIT-22201');
  assert.ok(profile222.documents.every((d) => d.simulatedReference === true));

  const profile333 = await citizenApi.getSimulationCaseProfile(
    setOutcome333.session.accessToken,
    'app-ind-2026-333'
  );
  assert.equal(profile333.clientRef, 'OWBD-CIT-33301');
  assert.equal(profile333.submittingCompany, undefined); // Self-applicant works without company/POA

  // Cross-case access denied
  await assert.rejects(
    () => citizenApi.getSimulationCaseProfile(loginOutcome222.session.accessToken, 'app-ind-2026-333'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // 9. Shared-phone ambiguity fails closed with 401 UNAVAILABLE
  devSandboxServer.registerSharedPhoneAmbiguityForTesting('+8801722222222');
  await assert.rejects(
    () => citizenApi.simulationLogin({ phone: '01722222222', password: 'ReplacementPass8!' }),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.code === 'UNAVAILABLE' &&
      err.shape.statusCode === 401
  );

  // 10. Forgot password returns truthful 503 RECOVERY_UNAVAILABLE
  await assert.rejects(
    () => citizenApi.simulationForgotPassword(),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.code === 'RECOVERY_UNAVAILABLE' &&
      err.shape.statusCode === 503
  );

  devSandboxServer.reset();
});

test('V50-06: EN/BN/SR dictionaries maintain 100% non-empty parity for all Rev04 keys', () => {
  const authKeys: Array<keyof typeof en.auth> = [
    'firstTimeTabLabel',
    'returningTabLabel',
    'phoneNumberLabel',
    'phoneNumberPlaceholder',
    'firstTimeCodeHelper',
    'continueAction',
    'setPasswordTitle',
    'setPasswordSubtitle',
    'setPasswordAction',
    'setPasswordPolicyHint',
    'setPasswordExpiresIn',
    'setPasswordExpiredNotice',
    'alreadyConfiguredLoginNotice',
    'setupBusyNotice',
    'setupBusyRetryAction',
    'setupInterruptedNotice',
    'simulationInvalidCredentials',
    'recoveryUnavailableTitle',
    'recoveryUnavailableBody',
    'backToLoginAction',
    'backToHomeAction',
    'supportReferenceLabel',
    'activateAccountPrompt',
    'activateAccountAction',
    'activateAccountTitle',
    'activateStep1Meta',
    'activateStep2Meta',
    'alreadyHaveAccountPrompt',
  ];

  for (const key of authKeys) {
    assert.ok(en.auth[key].trim().length > 0, `Missing EN auth.${key}`);
    assert.ok(bn.auth[key].trim().length > 0, `Missing BN auth.${key}`);
    assert.ok(sr.auth[key].trim().length > 0, `Missing SR auth.${key}`);
  }

  assert.ok(en.tracking.officeStageLabel.trim().length > 0);
  assert.ok(bn.tracking.officeStageLabel.trim().length > 0);
  assert.ok(sr.tracking.officeStageLabel.trim().length > 0);

  assert.ok(en.tracking.simulatedDocumentsNotice.trim().length > 0);
  assert.ok(bn.tracking.simulatedDocumentsNotice.trim().length > 0);
  assert.ok(sr.tracking.simulatedDocumentsNotice.trim().length > 0);

  assert.ok(en.validation.simulationPasswordPolicy.trim().length > 0);
  assert.ok(bn.validation.simulationPasswordPolicy.trim().length > 0);
  assert.ok(sr.validation.simulationPasswordPolicy.trim().length > 0);
});

test('V50-07: Merged login & first-time activation step machine defaults to login and supports clean back navigation', async () => {
  const {
    resolveInitialSimulationStep,
    resolveSimulationBackStep,
    resolveFirstTimeNextStep,
  } = await import('../features/authentication/authModalState');

  assert.equal(resolveInitialSimulationStep(), 'login');
  assert.equal(resolveSimulationBackStep('login'), null);
  assert.equal(resolveSimulationBackStep('activateFirstTime'), 'login');
  assert.equal(resolveSimulationBackStep('setPassword'), 'activateFirstTime');
  assert.equal(resolveSimulationBackStep('recoveryUnavailable'), 'login');
  assert.equal(resolveFirstTimeNextStep('CREATE_PASSWORD'), 'setPassword');
  assert.equal(resolveFirstTimeNextStep('LOGIN'), 'login');
});
