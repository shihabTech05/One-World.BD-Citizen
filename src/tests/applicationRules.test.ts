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

  // Upload required documents, submit draft, and verify BDT 1,000 + 100 synthetic tax = BDT 1,100 payment order & OW_CIT_PAY_003 receipt
  const validFormData = devSandboxServer.getApplicationDetail(
    indSession.accessToken,
    'app-ind-2026-001'
  ).formData;
  let latestDraft = saved;
  const requiredSlots = [
    { slot: 'DOC_PASSPORT_BIO' as const, name: 'passport.pdf', mime: 'application/pdf' },
    { slot: 'DOC_NID' as const, name: 'nid.pdf', mime: 'application/pdf' },
    { slot: 'DOC_PHOTO' as const, name: 'photo.jpg', mime: 'image/jpeg' },
    { slot: 'DOC_JOB_OFFER' as const, name: 'offer.pdf', mime: 'application/pdf' },
    { slot: 'DOC_POLICE_CLEARANCE' as const, name: 'pcc.pdf', mime: 'application/pdf' },
  ];
  for (const item of requiredSlots) {
    latestDraft = devSandboxServer.uploadDocument(
      indSession.accessToken,
      latestDraft.applicationId,
      item.slot,
      { fileName: item.name, mimeType: item.mime, fileSizeBytes: 120_000 },
      latestDraft.revision
    );
  }
  const submittedForPay = devSandboxServer.submitApplication(
    indSession.accessToken,
    latestDraft.applicationId,
    validFormData,
    latestDraft.revision,
    'idem-submit-for-pay-1'
  );
  assert.equal(submittedForPay.status, 'SUBMITTED_PENDING_PAYMENT');
  const order = devSandboxServer.createPaymentOrder(
    indSession.accessToken,
    submittedForPay.applicationId,
    'idem-pay-order-1'
  );
  assert.equal(order.serviceFeeBdt, 1000);
  assert.equal(order.taxBdt, 100);
  assert.equal(order.amountBdt, 1100);
  const receipt = devSandboxServer.getPaymentReceipt(indSession.accessToken, 'app-ind-2026-001');
  assert.equal(receipt.amountBdt, 1100);
  assert.ok(receipt.receiptNumber);

  // Verify OW_CIT_DOC_003 authorized document preview grant (short-lived, no bucket path exposed)
  const app1 = devSandboxServer.getApplicationDetail(indSession.accessToken, 'app-ind-2026-001');
  const firstDocId = app1.documents[0].documentId;
  const previewGrant = devSandboxServer.getAuthorizedDocumentPreview(
    indSession.accessToken,
    'app-ind-2026-001',
    firstDocId
  );
  assert.ok(previewGrant.grantExpiresAt);
  assert.equal(previewGrant.documentId, firstDocId);

  // Verify OW_CIT_EVD_002 REOPENED_FOR_CORRECTION edit + resubmission flow
  const reopenedApp = devSandboxServer.getApplicationDetail(
    indSession.accessToken,
    'app-ind-2026-003'
  );
  assert.equal(reopenedApp.status, 'REOPENED_FOR_CORRECTION');
  assert.ok(reopenedApp.allowedActions.includes('CORRECT_REOPENED'));
  const editedForm = {
    ...reopenedApp.formData,
    fm05: {
      ...reopenedApp.formData.fm05,
      fm05_contract_reference: 'BEL-SER-2026-5088-AMENDED',
    },
  };
  const savedReopen = devSandboxServer.saveDraft(
    indSession.accessToken,
    'app-ind-2026-003',
    editedForm,
    reopenedApp.revision
  );
  assert.equal(savedReopen.revision, reopenedApp.revision + 1);
  const resubmitted = devSandboxServer.resubmitReopenedCorrection(
    indSession.accessToken,
    'app-ind-2026-003',
    editedForm,
    savedReopen.revision,
    'Updated employer contract reference and attached POA.',
    'idem-reopen-resubmit-1'
  );
  assert.equal(resubmitted.status, 'BD_OFFICE_INTAKE');
  assert.equal(resubmitted.isLocked, true);
  assert.throws(
    () =>
      devSandboxServer.resubmitReopenedCorrection(
        indSession.accessToken,
        'app-ind-2026-003',
        editedForm,
        resubmitted.revision,
        'Duplicate attempt',
        'idem-reopen-resubmit-2'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'STATE_TRANSITION_DENIED'
  );

  // Verify OW_CIT_RPT_002 authorized report download allows RELEASED and rejects non-RELEASED
  const releasedReport = app1.reports.find((r) => r.status === 'RELEASED')!;
  const nonReleasedReport = app1.reports.find((r) => r.status !== 'RELEASED')!;
  const releasedView = devSandboxServer.getAuthorizedReportView(
    indSession.accessToken,
    releasedReport.reportId
  );
  assert.equal(releasedView.report.status, 'RELEASED');
  assert.ok(releasedView.contentText.includes('AUTHORIZED VERIFICATION REPORT'));
  assert.throws(
    () => devSandboxServer.getAuthorizedReportView(indSession.accessToken, nonReleasedReport.reportId),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'STATE_TRANSITION_DENIED'
  );

  // Verify allowedActions derivation helper
  assert.deepEqual(deriveAllowedActions('REPORT_RELEASED', 'PAID', true), [
    'VIEW_RECEIPT',
    'VIEW_REPORT',
  ]);
  assert.deepEqual(deriveAllowedActions('REOPENED_FOR_CORRECTION', 'PAID', false), [
    'VIEW_RECEIPT',
    'CORRECT_REOPENED',
  ]);
  assert.ok(createEmptyApplicationForm().fm04.fm04_same_as_present);

  devSandboxServer.reset();
});
