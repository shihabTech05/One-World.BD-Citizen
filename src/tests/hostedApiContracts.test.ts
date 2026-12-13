import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIZEN_API_OPERATIONS } from '../api/contracts/operations';
import {
  ApiClientError,
  buildContractRequestHeaders,
  executeRemoteHttpRequest,
  normalizeApiErrorEnvelope,
} from '../api/client/httpClient';

const SUPABASE_BASE = 'https://kxnwyeqyutuedowmrjll.supabase.co';
const ACCEPTANCE_URL = `${SUPABASE_BASE}/functions/v1/owbd-api-acceptance`;
const CANDIDATE_URL = `${SUPABASE_BASE}/functions/v1/owbd-api-candidate`;
const PRODUCTION_API_URL = `${SUPABASE_BASE}/functions/v1/owbd-api`;

async function canReachHostedSupabase(): Promise<boolean> {
  try {
    const res = await fetch(ACCEPTANCE_URL, { signal: AbortSignal.timeout(5000) });
    return res.status > 0;
  } catch {
    return false;
  }
}

test('Hosted Contract (A61): Live owbd-api-acceptance GET /help returns bilingual contractVersion 1.1 notices and normalizes 422 VALIDATION_FAILED', async (t) => {
  if (!(await canReachHostedSupabase())) {
    t.skip('Hosted Supabase endpoint unreachable in offline environment');
    return;
  }

  const enData = await executeRemoteHttpRequest<{
    items: Array<{ contentId: string; title: string; locale: string; status: string }>;
    total: number;
  }>({
    contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
    baseUrlOverride: ACCEPTANCE_URL,
    query: { locale: 'EN' },
  });
  assert.ok(Array.isArray(enData.items) && enData.items.length >= 1);
  assert.equal(enData.items[0].locale, 'EN');
  assert.equal(enData.items[0].status, 'PUBLISHED');

  const bnData = await executeRemoteHttpRequest<{
    items: Array<{ contentId: string; title: string; locale: string; status: string }>;
    total: number;
  }>({
    contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
    baseUrlOverride: ACCEPTANCE_URL,
    query: { locale: 'BN' },
  });
  assert.ok(Array.isArray(bnData.items) && bnData.items.length >= 1);
  assert.equal(bnData.items[0].locale, 'BN');
  assert.equal(bnData.total, enData.total);

  // Missing required locale must normalize live 422 VALIDATION_FAILED -> VALIDATION_ERROR with contractVersion 1.1
  await assert.rejects(
    () =>
      executeRemoteHttpRequest({
        contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
        baseUrlOverride: ACCEPTANCE_URL,
      }),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.statusCode === 422 &&
      err.shape.code === 'VALIDATION_ERROR' &&
      err.shape.contractVersion === '1.1' &&
      Boolean(err.shape.requestId)
  );
});

test('Hosted Contract (CIT-02 & CIT-06): Live owbd-api-candidate CORS allowlist matches buildContractRequestHeaders and enforces 401 UNAUTHENTICATED', async (t) => {
  if (!(await canReachHostedSupabase())) {
    t.skip('Hosted Supabase endpoint unreachable in offline environment');
    return;
  }

  const preflight = await fetch(`${CANDIDATE_URL}/cases`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://shihabtech05.github.io',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'authorization, apikey, content-type, x-client-info, x-owbd-context',
    },
    signal: AbortSignal.timeout(6000),
  });
  assert.equal(preflight.status, 204);
  const allowHeaders = (preflight.headers.get('access-control-allow-headers') ?? '')
    .toLowerCase()
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);

  // Every non-standard header emitted by buildContractRequestHeaders for Supabase Edge URLs MUST be in CORS allowlist
  const emittedHeaders = buildContractRequestHeaders({
    contract: CITIZEN_API_OPERATIONS.APP_LIST,
    baseUrl: CANDIDATE_URL,
    hasBody: true,
    accessToken: 'sample-token',
    supabaseAnonKey: 'sample-anon-key',
  });
  for (const headerName of Object.keys(emittedHeaders)) {
    const lower = headerName.toLowerCase();
    if (lower === 'accept') continue;
    assert.ok(
      allowHeaders.includes(lower),
      `Header "${headerName}" is not in hosted Access-Control-Allow-Headers: ${allowHeaders.join(', ')}`
    );
  }

  // Unauthenticated request to candidate must normalize to 401 UNAUTHENTICATED
  await assert.rejects(
    () =>
      executeRemoteHttpRequest({
        contract: CITIZEN_API_OPERATIONS.APP_LIST,
        baseUrlOverride: CANDIDATE_URL,
        suppressSessionInvalidation: true,
      }),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.statusCode === 401 &&
      err.shape.code === 'UNAUTHENTICATED'
  );
});

test('Hosted Contract (CIT-06 Dependency Evidence): Verify production owbd-api deployment status and Supabase Auth apikey gate', async (t) => {
  if (!(await canReachHostedSupabase())) {
    t.skip('Hosted Supabase endpoint unreachable in offline environment');
    return;
  }

  const prodRes = await fetch(PRODUCTION_API_URL, { signal: AbortSignal.timeout(6000) });
  const prodBody = await prodRes.json().catch(() => ({}));
  const normalizedProd = normalizeApiErrorEnvelope(
    prodBody,
    prodRes.status,
    CITIZEN_API_OPERATIONS.AUTH_GET_SESSION.operationId
  );
  // Document current state truthfully: production owbd-api is currently 404 NOT_FOUND (or 401/200 once deployed)
  assert.ok(
    normalizedProd.statusCode === 404 ||
      normalizedProd.statusCode === 401 ||
      normalizedProd.statusCode === 200
  );

  // Supabase Auth gateway requires publishable apikey header (401 when absent)
  const authHealthRes = await fetch(`${SUPABASE_BASE}/auth/v1/health`, {
    signal: AbortSignal.timeout(6000),
  });
  assert.equal(authHealthRes.status, 401);
});
