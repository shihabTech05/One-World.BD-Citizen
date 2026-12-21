import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCitizenApplication, validateCaseRequestsList } from '../api/contracts/runtimeValidators';

test('office tracking preserves the limited projection and only server-authorized actions', () => {
  const app = validateCitizenApplication({
    caseId: 'case-1', reference: 'OWBD-1', applicationVersionId: 'version-1',
    revision: 2, status: 'EVIDENCE_REQUESTED', trackingOnly: true, isLocked: true,
    fields: {}, documents: [], allowedActions: ['A14', 'A27'],
    submittedAt: '2026-12-21T08:00:00Z',
  }, 'A17');
  assert.equal(app.trackingOnly, true);
  assert.deepEqual(app.allowedActions, ['VIEW_RECEIPT', 'RESPOND_EVIDENCE']);
  assert.deepEqual(app.documents, []);
  assert.equal(app.formData.fm02.fm02_full_name_en, '');
});

test('hosted requests retain source office, optional due date and document requirement', () => {
  const request = {
    requestId: 'request-1', caseId: 'case-1', revision: 3, type: 'DOCUMENT',
    office: 'BD_OFFICE', status: 'OPEN', issuedAt: '2026-12-21T08:00:00Z',
    instructions: { en: 'Provide a document', bn: 'নথি দিন' },
  };
  const [item] = validateCaseRequestsList({ items: [request] }, 'A70', 'case-1');
  assert.equal(item.office, 'BD_OFFICE');
  assert.equal(item.dueDate, undefined);
  assert.equal(item.responseDocumentRequired, true);
  assert.equal(item.revision, 3);
  assert.equal(item.reasonBn, 'নথি দিন');
  const [submitted] = validateCaseRequestsList({ items: [{ ...request, status: 'RESPONDED' }] }, 'A70', 'case-1');
  assert.equal(submitted.status, 'SUBMITTED');
  assert.throws(() => validateCaseRequestsList({ items: [request] }, 'A70', 'other-case'));
  assert.throws(() => validateCaseRequestsList({ items: [{ ...request, office: 'UNKNOWN' }] }, 'A70', 'case-1'));
});
