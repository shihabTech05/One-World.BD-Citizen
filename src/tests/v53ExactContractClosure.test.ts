import test from 'node:test';
import assert from 'node:assert/strict';
import { CITIZEN_API_OPERATIONS } from '../api/contracts/operations';
import { CITIZEN_WORK_PACKAGE_MATRIX } from '../api/contracts/acceptanceMatrix';
import { SHARED_MASTER_OPERATIONS_LEDGER } from '../api/contracts/sharedMasterTraceability';
import { CONSENT_NOTICE_VERSION, AUTHORITY_NOTICE_VERSION } from '../api/contracts/types';
import { citizenApi } from '../api/endpoints/citizenApi';
import { ApiClientError } from '../api/client/httpClient';

test('V5.3 Exact Contract Closure: 36/36 Reconciled Frontend Contracts & 29/30 Work Packages PASS', () => {
  const operations = Object.values(CITIZEN_API_OPERATIONS);
  assert.equal(operations.length, 36, 'Must have exactly 36 Citizen API operations');

  const standaloneWithAuthoritativePath = operations.filter(
    (op) => typeof op.authoritativePath === 'string' && op.authoritativePath.length > 0
  );
  const compositeWithNullPath = operations.filter(
    (op) => op.authoritativePath === null && op.lifecyclePaths !== undefined
  );
  const totalReconciled = standaloneWithAuthoritativePath.length + compositeWithNullPath.length;
  assert.equal(totalReconciled, 36, 'All 36 Citizen operations must be reconciled');

  // Work package reconciliation: 29/30 PASS = 96.67% with P02-C09 PARTIAL
  const wps = CITIZEN_WORK_PACKAGE_MATRIX;
  const passWps = wps.filter((wp) => wp.contractReconciliation === 'PASS');
  const partialWps = wps.filter((wp) => wp.contractReconciliation === 'PARTIAL');
  assert.equal(passWps.length, 29);
  assert.equal(partialWps.length, 1);
  assert.equal(partialWps[0].wpId, 'P02-C09');

  // Master operations ledger count: 94/94
  assert.equal(SHARED_MASTER_OPERATIONS_LEDGER.length, 94);

  // Consent & authority notice versions
  assert.equal(CONSENT_NOTICE_VERSION, 'v1.0-2026');
  assert.equal(AUTHORITY_NOTICE_VERSION, 'v1.0-2026');
});

test('V5.3 Exact Contract Wire & Negative Fail-Closed Validation', async () => {
  // A19 without bearer token -> 401 UNAUTHORIZED
  await assert.rejects(
    async () => {
      await citizenApi.claimAndActivateCitizen(
        { token: 'CLM-2026-1001', passportNumber: 'A12345678', email: 'test@example.com', otpCode: '123456' },
        'req-test-1',
        { baseUrlOverride: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api', accessToken: null }
      );
    },
    (err: unknown) => {
      assert.ok(err instanceof ApiClientError);
      assert.equal(err.shape.statusCode, 401);
      return true;
    }
  );

  // OW13-A04 addCompanyRosterCitizen without authorityConfirmed -> 400 VALIDATION_ERROR
  await assert.rejects(
    async () => {
      await citizenApi.addCompanyRosterCitizen(
        'mock-token',
        {
          fullNameEn: 'Test Worker',
          fullNameBn: 'টেস্ট',
          passportNumber: 'A88888888',
          nidNumber: '19901234567890123',
          phone: '+8801711223344',
          email: 'worker@example.com',
          tradeCategory: 'TRD-WLD',
          authorityConfirmed: false,
        },
        'req-test-2',
        { baseUrlOverride: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api' }
      );
    },
    (err: unknown) => {
      assert.ok(err instanceof ApiClientError);
      assert.equal(err.shape.statusCode, 400);
      return true;
    }
  );

  // updateCompanyRosterCitizen fails closed (503 UNAVAILABLE) remotely
  await assert.rejects(
    async () => {
      await citizenApi.updateCompanyRosterCitizen(
        'mock-token',
        'cit-1',
        {
          fullNameEn: 'Updated',
          fullNameBn: 'আপডেটেড',
          passportNumber: 'A88888888',
          nidNumber: '19901234567890123',
          phone: '+8801711223344',
          email: 'worker@example.com',
          tradeCategory: 'TRD-WLD',
        },
        'req-test-3',
        { baseUrlOverride: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api' }
      );
    },
    (err: unknown) => {
      assert.ok(err instanceof ApiClientError);
      assert.equal(err.shape.statusCode, 503);
      return true;
    }
  );
});
