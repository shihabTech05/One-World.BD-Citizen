import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiClientError,
  buildContractRequestHeaders,
  executeRemoteHttpRequest,
  notifySessionInvalidated,
} from '../api/client/httpClient';
import {
  buildSessionFromSupabaseAndA78,
  fetchAuthoritativeSessionAccess,
  fetchManagedCitizenAccess,
  resolveAuthoritativeCitizenProfile,
  type SupabaseUserPayload,
} from '../api/client/managedAuthClient';
import {
  clearSessionAccountContext,
  getRegisteredSessionAccountContext,
  registerSessionAccountContext,
} from '../api/endpoints/citizenApi';
import { CITIZEN_API_OPERATIONS } from '../api/contracts/operations';
import {
  validateAuthSession,
  validateSessionAccessProjection,
} from '../api/contracts/runtimeValidators';
import type { SessionAccessProjection } from '../api/contracts/types';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import {
  hasAccountPermission,
  isValidClaimOrClientReference,
} from '../app/configuration/sessionRules';

function createFutureJwt(expOffsetSeconds = 3600): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      sub: 'usr-a78-1',
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  ).toString('base64url');
  return `${header}.${payload}.signature`;
}

const VALID_META = {
  contractVersion: '1.1',
  requestId: 'req-v16-a78',
  serverTime: '2026-12-13T12:00:00.000Z',
};

const BASE_USER: SupabaseUserPayload = {
  id: 'usr-a78-ind-001',
  email: 'citizen.a78@example.test',
  phone: '+8801711223344',
  email_confirmed_at: '2026-12-10T10:00:00.000Z',
  app_metadata: {},
  user_metadata: {
    fullNameEn: 'Ariful Islam',
    fullNameBn: 'আরিফুল ইসলাম',
    // Attacker-supplied privilege escalation attempts in user_metadata must always be ignored
    account_type: 'COMPANY',
    accountType: 'COMPANY',
    company_id: 'comp-hijack',
    permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER', 'SIMULATE_PAYMENT'],
  },
};

test('V1.6 Task 02: validateSessionAccessProjection deeply validates A78 payloads and rejects malformed nested fields', () => {
  const minimalValid = validateSessionAccessProjection(
    {
      subjectId: 'usr-a78-ind-001',
      activeRoles: ['citizen'],
      allowedWorkspaces: ['citizen'],
    },
    'OW_CIT_AUTH_005'
  );
  assert.equal(minimalValid.subjectId, 'usr-a78-ind-001');
  assert.deepEqual(minimalValid.activeRoles, ['CITIZEN']);
  assert.deepEqual(minimalValid.allowedWorkspaces, ['CITIZEN']);

  const richCompany = validateSessionAccessProjection(
    {
      subjectId: 'usr-a78-comp-001',
      activeRoles: ['COMPANY_REPRESENTATIVE'],
      allowedWorkspaces: ['COMPANY'],
      accountStatus: 'ACTIVE',
      isActive: true,
      accountType: 'COMPANY',
      companyId: 'comp-dhaka-01',
      companyName: 'Dhaka Talent Global Ltd.',
      companyAccess: [
        {
          companyId: 'comp-dhaka-01',
          companyName: 'Dhaka Talent Global Ltd.',
          companyRegNumber: 'RL-2026-1001',
          status: 'ACTIVE',
          permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'],
        },
      ],
    },
    'OW_CIT_AUTH_005'
  );
  assert.equal(richCompany.companyId, 'comp-dhaka-01');
  assert.equal(richCompany.companyAccess?.length, 1);
  assert.equal(richCompany.companyAccess?.[0].status, 'ACTIVE');

  // Reject missing subjectId
  assert.throws(
    () =>
      validateSessionAccessProjection(
        { activeRoles: ['CITIZEN'], allowedWorkspaces: ['CITIZEN'] },
        'OW_CIT_AUTH_005'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );

  // Reject unrecognized permission string
  assert.throws(
    () =>
      validateSessionAccessProjection(
        {
          subjectId: 'usr-1',
          activeRoles: ['CITIZEN'],
          allowedWorkspaces: ['CITIZEN'],
          permissions: ['CITIZEN_PORTAL_ACCESS', 'SUPER_ADMIN_OVERRIDE'],
        },
        'OW_CIT_AUTH_005'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );

  // Reject invalid nested companyAccess status
  assert.throws(
    () =>
      validateSessionAccessProjection(
        {
          subjectId: 'usr-1',
          activeRoles: ['COMPANY'],
          allowedWorkspaces: ['COMPANY'],
          companyAccess: [{ companyId: 'comp-1', status: 'UNKNOWN_STATUS' }],
        },
        'OW_CIT_AUTH_005'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );
});

test('V1.6 Task 02: A78 authoritative authorization resolves Individual and Company without app_metadata and blocks privilege escalation', () => {
  // 1) Minimal Rev29 A78 Individual user (no app_metadata fields at all) resolves cleanly without fabricating fine-grained permissions
  const minimalProjection: SessionAccessProjection = {
    subjectId: BASE_USER.id,
    activeRoles: ['CITIZEN'],
    allowedWorkspaces: ['CITIZEN'],
  };
  const resolvedIndividual = resolveAuthoritativeCitizenProfile(BASE_USER, minimalProjection);
  assert.equal(resolvedIndividual.accountType, 'INDIVIDUAL');
  assert.equal(resolvedIndividual.companyId, undefined);
  assert.deepEqual(resolvedIndividual.permissions, ['CITIZEN_PORTAL_ACCESS']);
  assert.equal(hasAccountPermission(resolvedIndividual, 'CITIZEN_PORTAL_ACCESS'), true);
  // Never fabricate fine-grained permissions from user_metadata or client defaults
  assert.equal(hasAccountPermission(resolvedIndividual, 'MANAGE_COMPANY_ROSTER'), false);
  assert.equal(hasAccountPermission(resolvedIndividual, 'SIMULATE_PAYMENT'), false);

  // 2) Full A78 Company projection with active companyAccess resolves Company workspace & scoped permissions
  const companyProjection: SessionAccessProjection = {
    subjectId: BASE_USER.id,
    activeRoles: ['COMPANY_REPRESENTATIVE'],
    allowedWorkspaces: ['COMPANY'],
    accountStatus: 'ACTIVE',
    isActive: true,
    accountType: 'COMPANY',
    companyId: 'comp-verified-77',
    companyAccess: [
      {
        companyId: 'comp-verified-77',
        companyName: 'Verified Manpower Ltd.',
        companyRegNumber: 'RL-2026-8841',
        representativeTitle: 'Managing Director',
        status: 'ACTIVE',
        permissions: [
          'CITIZEN_PORTAL_ACCESS',
          'MANAGE_COMPANY_ROSTER',
          'SUBMIT_ROSTER_APPLICATIONS',
        ],
      },
    ],
  };
  const resolvedCompany = resolveAuthoritativeCitizenProfile(BASE_USER, companyProjection);
  assert.equal(resolvedCompany.accountType, 'COMPANY');
  assert.equal(resolvedCompany.companyId, 'comp-verified-77');
  assert.equal(resolvedCompany.companyName, 'Verified Manpower Ltd.');
  assert.equal(hasAccountPermission(resolvedCompany, 'MANAGE_COMPANY_ROSTER'), true);
  assert.equal(hasAccountPermission(resolvedCompany, 'MANAGE_INDIVIDUAL_APPLICATIONS'), false);

  // 3) SubjectId mismatch between provider user.id and A78 subjectId fails closed
  assert.throws(
    () =>
      resolveAuthoritativeCitizenProfile(BASE_USER, {
        subjectId: 'other-user-id',
        activeRoles: ['CITIZEN'],
        allowedWorkspaces: ['CITIZEN'],
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // 4) Suspended / inactive / revoked accounts fail closed with SESSION_REVOKED
  for (const accountStatus of ['SUSPENDED', 'INACTIVE', 'REVOKED', 'LOCKED'] as const) {
    assert.throws(
      () =>
        resolveAuthoritativeCitizenProfile(BASE_USER, {
          subjectId: BASE_USER.id,
          activeRoles: ['CITIZEN'],
          allowedWorkspaces: ['CITIZEN'],
          accountStatus,
        }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
    );
  }
  assert.throws(
    () =>
      resolveAuthoritativeCitizenProfile(BASE_USER, {
        subjectId: BASE_USER.id,
        activeRoles: ['CITIZEN'],
        allowedWorkspaces: ['CITIZEN'],
        isActive: false,
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
  );

  // 5) Staff roles and staff workspaces are rejected strictly
  assert.throws(
    () =>
      resolveAuthoritativeCitizenProfile(BASE_USER, {
        subjectId: BASE_USER.id,
        activeRoles: ['BD_OFFICER'],
        allowedWorkspaces: ['CITIZEN'],
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );
  assert.throws(
    () =>
      resolveAuthoritativeCitizenProfile(BASE_USER, {
        subjectId: BASE_USER.id,
        activeRoles: ['CITIZEN'],
        allowedWorkspaces: ['BD_OFFICE'],
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // 6) Revoked or suspended companyAccess binding fails closed
  assert.throws(
    () =>
      resolveAuthoritativeCitizenProfile(BASE_USER, {
        subjectId: BASE_USER.id,
        activeRoles: ['COMPANY'],
        allowedWorkspaces: ['COMPANY'],
        accountType: 'COMPANY',
        companyId: 'comp-revoked-1',
        companyAccess: [{ companyId: 'comp-revoked-1', status: 'REVOKED' }],
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // 7) Company account without authoritative companyId fails closed (never fabricates companyId)
  assert.throws(
    () =>
      resolveAuthoritativeCitizenProfile(BASE_USER, {
        subjectId: BASE_USER.id,
        activeRoles: ['COMPANY'],
        allowedWorkspaces: ['COMPANY'],
        accountType: 'COMPANY',
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // 8) Explicit empty permissions array fails closed
  assert.throws(
    () =>
      resolveAuthoritativeCitizenProfile(BASE_USER, {
        subjectId: BASE_USER.id,
        activeRoles: ['CITIZEN'],
        allowedWorkspaces: ['CITIZEN'],
        permissions: [],
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // 9) buildSessionFromSupabaseAndA78 sets accountContext matching authoritative accountType
  const session = buildSessionFromSupabaseAndA78(
    {
      access_token: createFutureJwt(3600),
      refresh_token: 'ref-tok-1',
      user: BASE_USER,
    },
    companyProjection,
    'OW_CIT_AUTH_001'
  );
  assert.equal(session.accountContext, 'COMPANY');
  assert.equal(session.user.companyId, 'comp-verified-77');
  assert.equal(session.authTransport, 'MANAGED_SUPABASE');
});

test('V1.6 Task 02: fetchAuthoritativeSessionAccess enforces production origin, omits x-owbd-context, and rejects non-production origins', async () => {
  const prodBase = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
  let seenHeaders: Headers | null = null;

  const projection = await fetchAuthoritativeSessionAccess(
    'jwt-live-test',
    { apiBaseUrl: prodBase, supabaseAnonKey: 'pub-anon-key' },
    undefined,
    async (input, init) => {
      assert.equal(String(input), `${prodBase}/session/access`);
      assert.equal(init?.method, 'GET');
      assert.equal(init?.credentials, 'omit');
      assert.equal(init?.redirect, 'error');
      seenHeaders = new Headers(init?.headers);
      return new Response(
        JSON.stringify({
          data: {
            subjectId: 'usr-a78-1',
            activeRoles: ['CITIZEN'],
            allowedWorkspaces: ['CITIZEN'],
          },
          meta: VALID_META,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
  );
  assert.equal(projection.subjectId, 'usr-a78-1');
  assert.equal(seenHeaders!.get('authorization'), 'Bearer jwt-live-test');
  assert.equal(seenHeaders!.get('apikey'), 'pub-anon-key');
  assert.equal(seenHeaders!.has('x-owbd-context'), false);

  // Never send bearer token to non-production -candidate or -acceptance endpoints
  for (const badBase of [`${prodBase}-candidate`, `${prodBase}-acceptance`, 'http://insecure.test']) {
    let called = false;
    await assert.rejects(
      () =>
        fetchAuthoritativeSessionAccess(
          'jwt-live-test',
          { apiBaseUrl: badBase, supabaseAnonKey: 'pub-anon-key' },
          undefined,
          async () => {
            called = true;
            throw new Error('must not call');
          }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNAVAILABLE'
    );
    assert.equal(called, false);
  }
});

test('V1.6 Task 03 & Task 05: x-owbd-context isolates INDIVIDUAL vs COMPANY requests, never emits JSON, and cleans up on session invalidation', async () => {
  const prodBase = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';

  // Public request omits x-owbd-context even if accountContext is accidentally passed
  const publicHeaders = buildContractRequestHeaders({
    contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
    baseUrl: prodBase,
    hasBody: false,
    accountContext: 'INDIVIDUAL',
  });
  assert.equal(publicHeaders['x-owbd-context'], undefined);

  // Authenticated requests emit exact INDIVIDUAL / COMPANY context enum
  const indHeaders = buildContractRequestHeaders({
    contract: CITIZEN_API_OPERATIONS.APP_LIST,
    baseUrl: prodBase,
    hasBody: false,
    accessToken: 'tok-ind',
    accountContext: 'INDIVIDUAL',
  });
  const compHeaders = buildContractRequestHeaders({
    contract: CITIZEN_API_OPERATIONS.APP_LIST,
    baseUrl: prodBase,
    hasBody: false,
    accessToken: 'tok-comp',
    accountContext: 'COMPANY',
  });
  assert.equal(indHeaders['x-owbd-context'], 'INDIVIDUAL');
  assert.equal(compHeaders['x-owbd-context'], 'COMPANY');

  // Deduplication must NOT share results across different accountContext values
  const originalFetch = globalThis.fetch;
  let fetchCount = 0;
  try {
    globalThis.fetch = async (_input, init) => {
      fetchCount += 1;
      const ctx = new Headers(init?.headers).get('x-owbd-context');
      await new Promise((r) => setTimeout(r, 15));
      return new Response(JSON.stringify({ data: { ctx }, meta: VALID_META }), { status: 200 });
    };
    const validator = (raw: unknown) => raw as { ctx: string };
    const [r1, r2] = await Promise.all([
      executeRemoteHttpRequest({
        contract: CITIZEN_API_OPERATIONS.APP_LIST,
        baseUrlOverride: prodBase,
        accessToken: 'same-tok',
        accountContext: 'INDIVIDUAL',
        responseValidator: validator,
      }),
      executeRemoteHttpRequest({
        contract: CITIZEN_API_OPERATIONS.APP_LIST,
        baseUrlOverride: prodBase,
        accessToken: 'same-tok',
        accountContext: 'COMPANY',
        responseValidator: validator,
      }),
    ]);
    assert.equal(fetchCount, 2);
    assert.equal(r1.ctx, 'INDIVIDUAL');
    assert.equal(r2.ctx, 'COMPANY');
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Token-to-accountContext registry registers, reads, and clears cleanly on logout/invalidation
  clearSessionAccountContext();
  registerSessionAccountContext({
    accessToken: 'mem-tok-1',
    accountContext: 'COMPANY',
    user: {
      userId: 'u1',
      accountType: 'COMPANY',
      fullNameEn: 'Rep',
      fullNameBn: 'প্রতিনিধি',
      email: 'rep@example.test',
      phone: '',
      emailVerified: true,
      phoneVerified: true,
      accountActivated: true,
      preferredLanguage: 'en',
      companyId: 'comp-1',
      permissions: ['CITIZEN_PORTAL_ACCESS'],
    },
  });
  assert.equal(getRegisteredSessionAccountContext('mem-tok-1'), 'COMPANY');
  notifySessionInvalidated('EXPIRED');
  assert.equal(getRegisteredSessionAccountContext('mem-tok-1'), undefined);

  // validateAuthSession rejects mismatched accountContext vs user.accountType
  assert.throws(
    () =>
      validateAuthSession(
        {
          sessionId: 'sess-1',
          accessToken: 'tok-1',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          accountContext: 'COMPANY',
          user: {
            userId: 'u-ind-1',
            accountType: 'INDIVIDUAL',
            fullNameEn: 'Arif',
            fullNameBn: 'আরিফ',
            email: 'arif@example.test',
            phone: '',
            emailVerified: true,
            phoneVerified: true,
            accountActivated: true,
            preferredLanguage: 'en',
            permissions: ['CITIZEN_PORTAL_ACCESS'],
          },
        },
        'OW_CIT_AUTH_005'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );
});

test('V1.6 Task 04: A18 claim activation recovery enforces strict client-reference format, passport format, anti-enumeration, idempotency, and throttling', () => {
  devSandboxServer.reset();

  // Strict reference format checks
  assert.equal(isValidClaimOrClientReference('CLM-2026-9910'), true);
  assert.equal(isValidClaimOrClientReference('OWBD-CIT-10421'), true);
  assert.equal(isValidClaimOrClientReference('OWBD-ORG-4418'), true);
  assert.equal(isValidClaimOrClientReference('RL-2026-1001'), true);
  assert.equal(isValidClaimOrClientReference('cit-ros-001'), true);
  assert.equal(isValidClaimOrClientReference('test'), false);
  assert.equal(isValidClaimOrClientReference('12345'), false);
  assert.equal(isValidClaimOrClientReference('CLM 2026 9910'), false);
  assert.equal(isValidClaimOrClientReference('DROP TABLE users;'), false);

  // Rejects invalid client reference format
  assert.throws(
    () => devSandboxServer.recoverClaimActivation({ clientReference: 'not-a-valid-ref' }, 'k-1'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  // Rejects malformed optional passport format
  assert.throws(
    () =>
      devSandboxServer.recoverClaimActivation(
        { clientReference: 'CLM-2026-9910', passportNumber: 'BAD!' },
        'k-2'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  // Valid request succeeds and returns uniform anti-enumeration shape
  const first = devSandboxServer.recoverClaimActivation(
    { clientReference: 'CLM-2026-9910', passportNumber: 'E07219482' },
    'k-valid-1'
  );
  assert.deepEqual(first, { accepted: true, cooldownSeconds: 30 });

  // Idempotent replay with identical key returns identical response without triggering rate limit
  const replay = devSandboxServer.recoverClaimActivation(
    { clientReference: 'CLM-2026-9910', passportNumber: 'E07219482' },
    'k-valid-1'
  );
  assert.deepEqual(replay, first);

  // Immediate repeat with a NEW idempotency key for same reference is throttled (429 RATE_LIMITED)
  assert.throws(
    () =>
      devSandboxServer.recoverClaimActivation(
        { clientReference: 'CLM-2026-9910', passportNumber: 'E07219482' },
        'k-valid-2'
      ),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.code === 'RATE_LIMITED' &&
      err.shape.statusCode === 429
  );

  // Unknown valid-format reference returns identical neutral shape (anti-enumeration)
  const unknownRef = devSandboxServer.recoverClaimActivation(
    { clientReference: 'CLM-2026-0000' },
    'k-unknown-1'
  );
  assert.deepEqual(unknownRef, { accepted: true, cooldownSeconds: 30 });

  devSandboxServer.reset();
});

test('Rev34: ordinary managed sign-in resolves actual A85 activation and preference without extra MFA', async () => {
  const base = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
  const config = { apiBaseUrl: base, supabaseAnonKey: 'test-public-key' };
  const user = { ...BASE_USER, user_metadata: { fullNameEn: 'Demo citizen', preferredLanguage: 'en' } };
  const a78 = {
    subjectId: user.id,
    activeRoles: ['CITIZEN'],
    allowedWorkspaces: ['CITIZEN'],
    allowedActions: ['A01', 'A85', 'A78', 'A77'],
  };
  const envelope = (data: unknown) => new Response(JSON.stringify({ data, meta: VALID_META }), { status: 200 });
  for (const status of ['ACTIVE', 'PENDING_ACTIVATION'] as const) {
    const calls: string[] = [];
    const projection = await fetchManagedCitizenAccess('demo-token', user, config, undefined, async (url, init) => {
      calls.push(String(url));
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer demo-token');
      assert.equal(init?.redirect, 'error');
      return String(url).endsWith('/session/access')
        ? envelope(a78)
        : envelope({
            accountId: '11111111-1111-4111-8111-111111111111',
            revision: 1,
            status,
            preferredLanguage: 'BN',
            clientRef: 'DEMO-1',
            allowedActions: ['A20'],
          });
    });
    assert.deepEqual(calls, [`${base}/session/access`, `${base}/me/preferences`]);
    const profile = resolveAuthoritativeCitizenProfile(user, projection);
    assert.equal(profile.accountActivated, status === 'ACTIVE');
    assert.equal(profile.preferredLanguage, 'bn');
    assert.equal(profile.clientReference, 'DEMO-1');
  }
  let calls = 0;
  const pre = await fetchManagedCitizenAccess('demo-token', user, config, undefined, async () => {
    calls++;
    return envelope({ ...a78, allowedActions: ['A01', 'A77', 'A78'] });
  });
  assert.equal(calls, 1);
  assert.equal(pre.accountStatus, 'PRE_ENROLLMENT');
  assert.equal(resolveAuthoritativeCitizenProfile(user, pre).accountActivated, false);
  for (const role of [
    'BD_INTAKE',
    'BD_REVIEWER',
    'BD_LEAD',
    'RS_INTAKE',
    'RS_LEAD',
    'RS_INSPECTOR',
    'RS_DECIDER',
    'RS_RELEASER',
  ]) {
    assert.throws(
      () => resolveAuthoritativeCitizenProfile(user, { ...a78, activeRoles: ['CITIZEN', role] }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
    );
  }
  for (const ws of ['BD', 'RS']) {
    assert.throws(() => resolveAuthoritativeCitizenProfile(user, { ...a78, allowedWorkspaces: ['CITIZEN', ws] }));
  }
  await assert.rejects(
    () =>
      fetchManagedCitizenAccess('demo-token', user, config, undefined, async (url) =>
        String(url).endsWith('/session/access') ? envelope(a78) : new Response('{}', { status: 404 })
      ),
    ApiClientError
  );
});
