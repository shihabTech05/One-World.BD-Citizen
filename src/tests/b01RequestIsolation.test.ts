import test from 'node:test';
import assert from 'node:assert/strict';
import { executeRemoteHttpRequest } from '../api/client/httpClient';
import { CITIZEN_API_OPERATIONS, type ApiOperationContract } from '../api/contracts/operations';

const contract: ApiOperationContract = {
  ...CITIZEN_API_OPERATIONS.PUBLIC_GET_WELLBEING_CONTENT,
  authRequired: true,
};

function validateMarker(raw: unknown): { marker: string } {
  assert.ok(raw && typeof raw === 'object' && 'marker' in raw && typeof raw.marker === 'string');
  return { marker: raw.marker };
}

function validatePayload(raw: unknown): { payload: string } {
  assert.ok(raw && typeof raw === 'object' && 'payload' in raw && typeof raw.payload === 'string');
  return { payload: raw.payload };
}

test('B01: concurrent requests cannot share data across bearer-token contexts', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  try {
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      const token = new Headers(init?.headers).get('Authorization') ?? '';
      calls.push(token);
      await new Promise(resolve => setTimeout(resolve, 10));
      return new Response(JSON.stringify({ data: { marker: token } }), { status: 200 });
    }) as typeof fetch;
    const common = { contract, baseUrlOverride: 'https://api.oneworldbd.example', responseValidator: validateMarker };
    const [a, b] = await Promise.all([
      executeRemoteHttpRequest<{ marker: string }>({ ...common, accessToken: 'synthetic-a' }),
      executeRemoteHttpRequest<{ marker: string }>({ ...common, accessToken: 'synthetic-b' }),
    ]);
    assert.equal(calls.length, 2);
    assert.equal(a.marker, 'Bearer synthetic-a');
    assert.equal(b.marker, 'Bearer synthetic-b');
    await Promise.all([
      executeRemoteHttpRequest({ ...common, accessToken: 'synthetic-a' }),
      executeRemoteHttpRequest({ ...common, accessToken: 'synthetic-a' }),
    ]);
    assert.equal(calls.length, 3, 'identical GETs may still share one request');
  } finally { globalThis.fetch = originalFetch; }
});

test('B01: conflicting retries and distinct sessions reach the server separately', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  try {
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      const payload = String(init?.body);
      calls.push(payload);
      await new Promise(resolve => setTimeout(resolve, 10));
      return new Response(JSON.stringify({ data: { payload } }), { status: 200 });
    }) as typeof fetch;
    const mutation = { ...contract, method: 'POST' as const, requiresIdempotency: true };
    const common = { contract: mutation, baseUrlOverride: 'https://api.oneworldbd.example', idempotencyKey: 'synthetic-key', accessToken: 'synthetic-a', responseValidator: validatePayload };
    const [a, b] = await Promise.all([
      executeRemoteHttpRequest<{ payload: string }>({ ...common, body: { revision: 1 } }),
      executeRemoteHttpRequest<{ payload: string }>({ ...common, body: { revision: 2 } }),
    ]);
    assert.equal(calls.length, 2);
    assert.notEqual(a.payload, b.payload);
    await Promise.all([
      executeRemoteHttpRequest({ ...common, body: { revision: 1 } }),
      executeRemoteHttpRequest({ ...common, accessToken: 'synthetic-b', body: { revision: 1 } }),
    ]);
    assert.equal(calls.length, 4);
  } finally { globalThis.fetch = originalFetch; }
});

test('B01: separate response validators and void expectations cannot share results', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = (async () => {
      calls += 1;
      await new Promise(resolve => setTimeout(resolve, 10));
      return new Response(JSON.stringify({ data: { marker: 'valid' } }), { status: 200 });
    }) as typeof fetch;
    const common = { contract, baseUrlOverride: 'https://api.oneworldbd.example', accessToken: 'synthetic-a' };
    const otherValidator = (raw: unknown) => validateMarker(raw);
    await Promise.all([
      executeRemoteHttpRequest({ ...common, responseValidator: validateMarker }),
      executeRemoteHttpRequest({ ...common, responseValidator: otherValidator }),
    ]);
    assert.equal(calls, 2);
    await Promise.all([
      executeRemoteHttpRequest({ ...common, responseValidator: validateMarker }),
      executeRemoteHttpRequest({ ...common, responseValidator: validateMarker, expectVoid: true }),
    ]);
    assert.equal(calls, 4);
  } finally { globalThis.fetch = originalFetch; }
});
