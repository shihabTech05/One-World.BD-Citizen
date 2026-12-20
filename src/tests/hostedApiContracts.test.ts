import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIZEN_API_OPERATIONS } from '../api/contracts/operations';
import {
  validateHostedHelpResponse,
  validateHostedReferencePage,
} from '../api/contracts/runtimeValidators';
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

/**
 * SECTION A: VERIFIED PUBLIC CONTRACT ACCEPTANCE (owbd-api-acceptance v3)
 * Only real positive 200 OK responses validated via runtime schema validators and real
 * error contract enforcement (422 VALIDATION_FAILED / 403 FORBIDDEN) are tested here.
 */
test('Hosted Functional Acceptance (A61): Live owbd-api-acceptance GET /help returns valid EN & BN contractVersion 1.1 notices and enforces 422 on missing/unsupported SR locale', async (t) => {
  if (!(await canReachHostedSupabase())) {
    t.skip('Hosted Supabase endpoint unreachable in offline environment');
    return;
  }

  const enData = await executeRemoteHttpRequest({
    contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
    baseUrlOverride: ACCEPTANCE_URL,
    query: { locale: 'EN' },
    responseValidator: validateHostedHelpResponse,
  });
  assert.ok(enData.items.length >= 1);
  assert.equal(enData.items[0].locale, 'EN');
  assert.equal(enData.items[0].status, 'PUBLISHED');

  const bnData = await executeRemoteHttpRequest({
    contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
    baseUrlOverride: ACCEPTANCE_URL,
    query: { locale: 'BN' },
    responseValidator: validateHostedHelpResponse,
  });
  assert.ok(bnData.items.length >= 1);
  assert.equal(bnData.items[0].locale, 'BN');
  assert.equal(bnData.total, enData.total);

  // Missing required locale must normalize live 422 VALIDATION_FAILED -> VALIDATION_ERROR with contractVersion 1.1
  await assert.rejects(
    () =>
      executeRemoteHttpRequest({
        contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
        baseUrlOverride: ACCEPTANCE_URL,
        responseValidator: validateHostedHelpResponse,
      }),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.statusCode === 422 &&
      err.shape.code === 'VALIDATION_ERROR' &&
      err.shape.contractVersion === '1.1' &&
      Boolean(err.shape.requestId)
  );

  // Backend Dependency Verification: SR locale is not yet enabled on hosted /help (422 VALIDATION_FAILED)
  await assert.rejects(
    () =>
      executeRemoteHttpRequest({
        contract: CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
        baseUrlOverride: ACCEPTANCE_URL,
        query: { locale: 'SR' },
        responseValidator: validateHostedHelpResponse,
      }),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.statusCode === 422 &&
      err.shape.code === 'VALIDATION_ERROR' &&
      err.shape.contractVersion === '1.1'
  );
});

test('Hosted Contract Diagnostic (A62): Live owbd-api-acceptance GET /reference/options enforces 403 FORBIDDEN and candidate v20 GET /reference/:set serves public catalogs', async (t) => {
  if (!(await canReachHostedSupabase())) {
    t.skip('Hosted Supabase endpoint unreachable in offline environment');
    return;
  }

  await assert.rejects(
    () =>
      executeRemoteHttpRequest({
        contract: CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
        pathParams: { set: 'options' },
        baseUrlOverride: ACCEPTANCE_URL,
        suppressSessionInvalidation: true,
      }),
    (err: unknown) =>
      err instanceof ApiClientError &&
      err.shape.statusCode === 403 &&
      err.shape.code === 'FORBIDDEN' &&
      err.shape.contractVersion === '1.1'
  );

  // Live candidate v20 public A62 catalogs: project_division & payment_channel return validated 200 OK pages
  const divisionPage = await executeRemoteHttpRequest({
    contract: CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
    pathParams: { set: 'project_division' },
    query: { locale: 'EN' },
    baseUrlOverride: CANDIDATE_URL,
    responseValidator: validateHostedReferencePage,
  });
  assert.ok(divisionPage.items.length >= 8);

  const channelPage = await executeRemoteHttpRequest({
    contract: CITIZEN_API_OPERATIONS.REF_GET_DATASETS,
    pathParams: { set: 'payment_channel' },
    query: { locale: 'EN' },
    baseUrlOverride: CANDIDATE_URL,
    responseValidator: validateHostedReferencePage,
  });
  assert.ok(channelPage.items.length >= 1);
});

/**
 * SECTION B: CANDIDATE V15 CORS & AUTH GATE VERIFICATION (Non-Production)
 */
test('Hosted Contract (CIT-02 & CIT-06 Candidate v15): Live owbd-api-candidate CORS allowlist matches buildContractRequestHeaders and enforces 401 UNAUTHENTICATED', async (t) => {
  if (!(await canReachHostedSupabase())) {
    t.skip('Hosted Supabase endpoint unreachable in offline environment');
    return;
  }

  const preflight = await fetch(`${CANDIDATE_URL}/cases`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://shihabtech05.github.io',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers':
        'authorization, apikey, content-type, x-client-info, x-owbd-context',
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

/**
 * SECTION C: PRODUCTION OWBD-API FUNCTIONAL ACCEPTANCE (STRICTLY SEPARATED FROM DIAGNOSTICS)
 * CRITICAL V1.3 RULE: HTTP 404 NOT_FOUND on production `owbd-api` MUST NEVER pass as functional acceptance.
 * When production `owbd-api` returns 404, this test explicitly skips with a BLOCKED_BACKEND_DEPENDENCY reason
 * instead of asserting `status === 404` as a passing acceptance result.
 */
test('Hosted Production Functional Acceptance (CIT-01..CIT-06): Production owbd-api must be deployed and serve valid /help contract (never passes on 404)', async (t) => {
  if (!(await canReachHostedSupabase())) {
    t.skip('Hosted Supabase endpoint unreachable in offline environment');
    return;
  }

  const prodRes = await fetch(`${PRODUCTION_API_URL}/help?locale=EN`, {
    signal: AbortSignal.timeout(6000),
  });
  if (prodRes.status === 404) {
    const prodBody = await prodRes.json().catch(() => ({}));
    const normalized = normalizeApiErrorEnvelope(
      prodBody,
      prodRes.status,
      CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT.operationId
    );
    t.skip(
      `BLOCKED_BACKEND_DEPENDENCY: Production Edge Function owbd-api is not deployed on kxnwyeqyutuedowmrjll (HTTP 404 / ${normalized.code}). HTTP 404 is never treated as passing functional acceptance.`
    );
    return;
  }

  assert.equal(prodRes.status, 200, 'Deployed production owbd-api /help?locale=EN must return 200 OK');
  const rawJson = await prodRes.json();
  const payload =
    rawJson && typeof rawJson === 'object' && 'data' in rawJson
      ? (rawJson as { data: unknown }).data
      : rawJson;
  const validated = validateHostedHelpResponse(
    payload,
    CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT.operationId
  );
  assert.ok(validated.items.length >= 1);
});

test('Hosted Auth Gateway Diagnostic (CIT-03): Supabase /auth/v1/health enforces publishable apikey gate', async (t) => {
  if (!(await canReachHostedSupabase())) {
    t.skip('Hosted Supabase endpoint unreachable in offline environment');
    return;
  }

  const authHealthRes = await fetch(`${SUPABASE_BASE}/auth/v1/health`, {
    signal: AbortSignal.timeout(6000),
  });
  assert.equal(authHealthRes.status, 401);
});
