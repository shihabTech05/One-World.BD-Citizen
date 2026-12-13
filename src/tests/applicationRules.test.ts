import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccountAccessApplication,
  canCancelApplication,
  canInitiatePayment,
  checkRevisionConcurrency,
  deriveAllowedActions,
} from '../api/client/applicationRules';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { ApiClientError } from '../api/client/httpClient';
import { createEmptyApplicationForm } from '../utilities/validation';

test('Account isolation enforces Individual and Company boundaries strictly', () => {
  const individualUser = { userId: 'usr-ind-001', accountType: 'INDIVIDUAL' as const };
  const companyUser = { userId: 'usr-comp-001', accountType: 'COMPANY' as const, companyId: 'comp-dtg-01' };

  const indApp = { ownerUserId: 'usr-ind-001', ownerAccountType: 'INDIVIDUAL' as const };
  const compApp = {
    ownerUserId: 'usr-comp-001',
    ownerAccountType: 'COMPANY' as const,
    submittedByCompanyId: 'comp-dtg-01',
  };

  assert.equal(canAccountAccessApplication(individualUser, indApp), true);
  assert.equal(canAccountAccessApplication(individualUser, compApp), false);
  assert.equal(canAccountAccessApplication(companyUser, compApp), true);
  assert.equal(canAccountAccessApplication(companyUser, indApp), false);
});

test('Payment guard blocks duplicate payment and non-submitted applications', () => {
  assert.deepEqual(canInitiatePayment('SUBMITTED_PENDING_PAYMENT', 'UNPAID'), { allowed: true });
  assert.deepEqual(canInitiatePayment('SUBMITTED_PENDING_PAYMENT', 'PAID'), {
    allowed: false,
    reason: 'DUPLICATE_PAYMENT',
  });
  assert.deepEqual(canInitiatePayment('DRAFT', 'UNPAID'), {
    allowed: false,
    reason: 'STATE_TRANSITION_DENIED',
  });
  assert.equal(canCancelApplication('DRAFT'), true);
  assert.equal(canCancelApplication('SUBMITTED_PENDING_PAYMENT'), false);
  assert.equal(checkRevisionConcurrency(3, 3), true);
  assert.equal(checkRevisionConcurrency(2, 3), false);
});

test('Sandbox server enforces cross-account access denial, revision conflicts, idempotency, and duplicate payment lock', () => {
  devSandboxServer.reset();

  const indSession = devSandboxServer.login('ariful.islam@example.test', 'dev-synthetic-pass');
  const compSession = devSandboxServer.login('rep@dhakatalent.example.test', 'dev-synthetic-pass');

  // Cross-account isolation: individual cannot view company application
  assert.throws(
    () => devSandboxServer.getApplicationDetail(indSession.accessToken, 'app-comp-2026-101'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // Company cannot access individual private application
  assert.throws(
    () => devSandboxServer.getApplicationDetail(compSession.accessToken, 'app-ind-2026-001'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // Individual cannot list company roster
  assert.throws(
    () => devSandboxServer.listCompanyRoster(indSession.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // Draft creation with idempotency key returns identical record
  const draft1 = devSandboxServer.createDraft(indSession.accessToken, {}, 'idem-draft-1');
  const draft2 = devSandboxServer.createDraft(indSession.accessToken, {}, 'idem-draft-1');
  assert.equal(draft1.applicationId, draft2.applicationId);

  // Optimistic concurrency: stale revision rejected
  const saved = devSandboxServer.saveDraft(
    indSession.accessToken,
    draft1.applicationId,
    draft1.formData,
    draft1.revision
  );
  assert.equal(saved.revision, draft1.revision + 1);
  assert.throws(
    () =>
      devSandboxServer.saveDraft(
        indSession.accessToken,
        draft1.applicationId,
        draft1.formData,
        draft1.revision
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'CONFLICT_REVISION'
  );

  // Duplicate payment prevention against already paid application
  assert.throws(
    () => devSandboxServer.createPaymentOrder(indSession.accessToken, 'app-ind-2026-001'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'DUPLICATE_PAYMENT'
  );

  // Citizen claim activates Nabila Rahman's pending company-submitted application
  const claimRes = devSandboxServer.claimAndActivateCitizen({
    claimCode: 'CLM-2026-9910',
    passportNumber: 'E07219482',
    email: 'nabila.rahman@example.test',
    otpCode: '123456',
  });
  assert.equal(claimRes.session.user.accountType, 'INDIVIDUAL');
  assert.equal(claimRes.claimedApplicationId, 'app-comp-2026-102');
  const claimedApp = devSandboxServer.getApplicationDetail(
    claimRes.session.accessToken,
    'app-comp-2026-102'
  );
  assert.equal(claimedApp.status, 'BD_OFFICE_INTAKE');
  assert.equal(claimedApp.citizenClaimStatus, 'CLAIMED');

  // Verify allowedActions derivation helper
  assert.deepEqual(deriveAllowedActions('REPORT_RELEASED', 'PAID', true), [
    'VIEW_RECEIPT',
    'VIEW_REPORT',
  ]);
  assert.ok(createEmptyApplicationForm().fm04.fm04_same_as_present);

  devSandboxServer.reset();
});
