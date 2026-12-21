import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateCitizenApplication,
  validateHostedCaseIndexPage,
  validateHostedFileGrant,
  validateHostedPaymentReceipt,
  validateReleasedReportProjection,
} from '../api/contracts/runtimeValidators';

const caseId = '11111111-1111-4111-8111-111111111111';
const fileId = '22222222-2222-4222-8222-222222222222';
const issuedAt = '2026-12-21T12:00:00.000Z';
const receipt = {
  receiptId: 'receipt-1', receiptRef: 'RC-1', caseId, caseRef: 'CASE-1',
  issuedAt, subtotal: '1000.00', tax: '100.00', total: '1100.00',
  currency: 'BDT', isSimulated: true, transactionRef: 'SIM-1',
};
const report = {
  reportId: 'report-1', caseId, reportRef: 'R-1', version: 1, revision: 2,
  projection: 'CITIZEN', status: 'VALID', issuedAt, decisionOutcome: 'APPROVED',
  publicExplanation: { en: 'Approved public summary', bn: 'অনুমোদিত সারাংশ' }, fileId,
};

test('A16 validates a summary page without treating it as a full case', () => {
  assert.deepEqual(validateHostedCaseIndexPage({
    items: [{ caseId, reference: 'CASE-1', publicStatus: 'PROCESSING' }], total: 2, nextCursor: 'cursor',
  }, 'A16'), { items: [{ caseId, reference: 'CASE-1' }], total: 2, nextCursor: 'cursor' });
  assert.throws(() => validateHostedCaseIndexPage({ items: [], total: 1, nextCursor: 'cursor' }, 'A16'));
  assert.throws(() => validateHostedCaseIndexPage({ items: [{ caseId }], total: 1 }, 'A16'));
});

test('A17 accepts the restricted office tracking projection and preserves its actions', () => {
  const view = validateCitizenApplication({
    caseId, applicationVersionId: 'version-1', revision: 1, reference: 'CASE-1',
    status: 'EVIDENCE_REQUESTED', trackingOnly: true, isLocked: true,
    submittedAt: issuedAt, createdAt: issuedAt, updatedAt: issuedAt,
    fields: {}, documents: [], allowedActions: ['A14', 'A27'],
  }, 'A17');
  assert.equal(view.applicationId, caseId);
  assert.equal(view.trackingOnly, true);
  assert.deepEqual(view.allowedActions, ['VIEW_RECEIPT', 'RESPOND_EVIDENCE']);
  assert.deepEqual(view.documents, []);
});

test('A14 validates issued simulated receipts and reconciles exact amounts', () => {
  const value = validateHostedPaymentReceipt(receipt, 'A14', caseId);
  assert.equal(value.total, 1100);
  assert.equal(value.isSimulated, true);
  assert.throws(() => validateHostedPaymentReceipt({ ...receipt, total: '1100.01' }, 'A14', caseId));
  assert.throws(() => validateHostedPaymentReceipt({ ...receipt, isSimulated: false }, 'A14', caseId));
  assert.throws(() => validateHostedPaymentReceipt(receipt, 'A14', 'another-case'));
});

test('A80 accepts only the released citizen projection with approved bilingual text', () => {
  const value = validateReleasedReportProjection(report, 'A80', caseId);
  assert.equal(value?.status, 'RELEASED');
  assert.equal(value?.reportReference, 'R-1');
  assert.equal(value?.explanationBn, report.publicExplanation.bn);
  assert.equal(value?.fileId, fileId);
  assert.throws(() => validateReleasedReportProjection({ ...report, projection: 'RS_OFFICE' }, 'A80', caseId));
  assert.throws(() => validateReleasedReportProjection({ ...report, publicExplanation: { en: 'Incomplete' } }, 'A80', caseId));
  assert.throws(() => validateReleasedReportProjection(report, 'A80', 'another-case'));
});

test('A50 refuses cross-origin, expired and wrong-file grants', () => {
  const base = 'https://example.test/functions/v1/owbd-api';
  const grant = { fileId, grantUrl: base + '/files/grants/' + 'a'.repeat(64),
    filename: 'report.pdf', mimeType: 'application/pdf', expiresAt: '2026-12-21T12:05:00Z' };
  const now = Date.parse(issuedAt);
  assert.equal(validateHostedFileGrant(grant, 'A50', fileId, base, now).url, grant.grantUrl);
  assert.throws(() => validateHostedFileGrant({ ...grant, grantUrl: 'https://evil.test/' + 'a'.repeat(64) }, 'A50', fileId, base, now));
  assert.throws(() => validateHostedFileGrant(grant, 'A50', 'other-file', base, now));
  assert.throws(() => validateHostedFileGrant(grant, 'A50', fileId, base, now + 300000));
});
