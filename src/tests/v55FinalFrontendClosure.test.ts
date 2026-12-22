import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CITIZEN_API_OPERATIONS } from '../api/contracts/operations';
import {
  CITIZEN_WORK_PACKAGE_MATRIX,
  CIT_D_DEFECT_REGISTER,
  V22_VISUAL_ACCEPTANCE_MATRIX,
} from '../api/contracts/acceptanceMatrix';
import { CANONICAL_CITIZEN_USER_STORIES } from '../api/contracts/userStoryRegister';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { citizenApi } from '../api/endpoints/citizenApi';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys.sort();
}

test('V5.5 — 100% EN / BN / SR localization key parity including new V5.5 keys', () => {
  const enKeys = flattenKeys(en as unknown as Record<string, unknown>);
  const bnKeys = flattenKeys(bn as unknown as Record<string, unknown>);
  const srKeys = flattenKeys(sr as unknown as Record<string, unknown>);

  assert.deepEqual(bnKeys, enKeys, 'Bangla dictionary keys must match English 1:1');
  assert.deepEqual(srKeys, enKeys, 'Serbian dictionary keys must match English 1:1');

  const requiredV55Keys = [
    'company.noLinkedCasesYet',
    'company.resetCasesPage',
    'company.authorityNoticeUnavailable',
    'wizard.fm07.previewSyncError',
    'wizard.fm07.previewRefreshBtn',
    'payment.channelLabel',
    'payment.methodLabel',
    'payment.refreshStatusBtn',
    'payment.statusRefreshedToast',
    'payment.receiptLoadError',
  ];
  for (const key of requiredV55Keys) {
    assert.ok(enKeys.includes(key), `Missing V5.5 key in EN: ${key}`);
  }
});

test('V5.5 — CompanyRosterPage renders masked passport fallback, live authorityNoticeVersion, OW13-A04 case caching, and detail empty/pagination states', () => {
  const src = readSrc('src/features/company/CompanyRosterPage.tsx');

  // Masked passport displayed on both desktop table and mobile card
  const maskedMatches = src.match(/maskPassportNumber\(row\.passportNumber, row\.passportMasked\)/g) ?? [];
  assert.ok(
    maskedMatches.length >= 2,
    `Expected masked passport display in both desktop table and mobile card, found ${maskedMatches.length}`
  );

  // Live authorityNoticeVersion rendered instead of hardcoded AUTHORITY_NOTICE_VERSION
  assert.ok(
    src.includes("{dict.company.authorityNoticeVersionLabel}: {resolvedAuthorityNoticeVersion || '—'}"),
    'CompanyRosterPage must render live resolvedAuthorityNoticeVersion instead of hardcoded constant'
  );
  assert.ok(
    src.includes('citizenApi.createCompanyRosterCitizen('),
    'CompanyRosterPage must call createCompanyRosterCitizen so the returned OW13-A04 DRAFT case is available'
  );
  assert.ok(
    src.includes('citizenQueryKeys.applicationDetail(queryScope, result.case.applicationId)') &&
      src.includes('queryClient.setQueryData('),
    'CompanyRosterPage must cache the returned OW13-A04 DRAFT case for immediate detail navigation'
  );
  assert.ok(
    src.includes('dict.company.noLinkedCasesYet') && src.includes('dict.company.resetCasesPage'),
    'CompanyRosterPage Citizen Detail dialog must render empty linked-cases caption and First Page cursor reset'
  );
});

test('V5.5 — ApplicationWizardPage wires authoritative A07 preview, live consentNoticeVersion, and skips redundant A02 PATCH on FM06 Next', () => {
  const wizardSrc = readSrc('src/features/applications/ApplicationWizardPage.tsx');
  const fm07Src = readSrc('src/features/applications/wizard/FM07ReviewSubmitStep.tsx');

  assert.ok(
    wizardSrc.includes('citizenApi.getApplicationPreview('),
    'ApplicationWizardPage must invoke authoritative A07 getApplicationPreview on FM07'
  );
  assert.ok(
    wizardSrc.includes('activeStep <= 3'),
    'ApplicationWizardPage handleNext must only dispatch A02 PATCH on form steps (FM02–FM05)'
  );
  assert.ok(
    wizardSrc.includes('consentNoticeVersion={resolvedConsentVersion}'),
    'ApplicationWizardPage must pass live resolvedConsentVersion prop to FM07ReviewSubmitStep'
  );
  assert.ok(
    fm07Src.includes('consentNoticeVersion?: string') &&
      fm07Src.includes("consentNoticeVersion !== undefined ? consentNoticeVersion || '—'"),
    'FM07ReviewSubmitStep must display live consentNoticeVersion prop rather than hardcoded constant'
  );
});

test('V5.5 — PaymentPage wires A62 paymentChannels/paymentMethods selectors, A11 cancel attemptId, A12 status refresh, and receipt retry', async () => {
  const paymentSrc = readSrc('src/features/payments/PaymentPage.tsx');

  assert.ok(
    paymentSrc.includes("set: 'paymentChannels'") && paymentSrc.includes("set: 'paymentMethods'"),
    'PaymentPage must load A62 paymentChannels and paymentMethods reference sets'
  );
  assert.ok(
    paymentSrc.includes('attemptId: payment.attemptId ?? paymentId'),
    'PaymentPage must pass attemptId to executeSimulatedPayment so remote A11 cancel executes'
  );
  assert.ok(
    paymentSrc.includes('citizenApi.getPaymentOrderStatus('),
    'PaymentPage must wire A12 getPaymentOrderStatus refresh action for active orders'
  );
  assert.ok(
    paymentSrc.includes('dict.payment.receiptLoadError'),
    'PaymentPage must handle receipt loading/error states explicitly with retry'
  );

  // Verify sandbox A62 paymentChannels, paymentMethods, and A12 order status work end-to-end
  devSandboxServer.reset();
  const login = devSandboxServer.login('OWBD-CIT-10421', 'dev-synthetic-pass');
  const channels = await citizenApi.getReferenceSet(
    { set: 'paymentChannels', locale: 'en' },
    login.accessToken
  );
  const methods = await citizenApi.getReferenceSet(
    { set: 'paymentMethods', locale: 'en' },
    login.accessToken
  );
  assert.ok(channels.items.length > 0, 'A62 paymentChannels catalog must return items');
  assert.ok(methods.items.length > 0, 'A62 paymentMethods catalog must return items');

  const apps = devSandboxServer.listApplications(login.accessToken);
  let payable = apps.find((a) => a.status === 'SUBMITTED_PENDING_PAYMENT');
  if (!payable) {
    const existingTemplate = apps[0];
    assert.ok(existingTemplate, 'At least one seeded application must exist as formData template');
    const draft =
      apps.find((a) => a.status === 'DRAFT') ??
      (await citizenApi.createDraft(login.accessToken, {}, 'v55-draft-key-01'));
    const preview = await citizenApi.getApplicationPreview(login.accessToken, draft.applicationId);
    assert.equal(preview.applicationId, draft.applicationId);
    const completeForm = {
      ...existingTemplate.formData,
      fm07: {
        fm07_accuracy_confirmed: true,
        fm07_terms_accepted: true,
        fm07_privacy_acknowledged: true,
      },
    };
    // Ensure required slots are present before submitting
    const ref = await citizenApi.getReferenceDatasets(undefined, 'en', login.accessToken);
    let current = preview;
    for (const slot of ref.documentSlots.filter((s) => s.required)) {
      if (!current.documents.some((d) => d.slotCode === slot.slotCode)) {
        const isImageOnly = !slot.acceptedMimeTypes.includes('application/pdf');
        const mimeType = isImageOnly ? 'image/png' : 'application/pdf';
        const ext = isImageOnly ? 'png' : 'pdf';
        const bytes = isImageOnly
          ? new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
          : new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
        current = await citizenApi.uploadDocument(
          login.accessToken,
          current.applicationId,
          slot.slotCode,
          {
            fileName: `${slot.slotCode.toLowerCase()}.${ext}`,
            mimeType,
            fileSizeBytes: bytes.byteLength,
            file: new Blob([bytes], { type: mimeType }),
          },
          current.revision,
          `v55-doc-${slot.slotCode}`
        );
      }
    }
    payable = await citizenApi.submitApplication(
      login.accessToken,
      current.applicationId,
      completeForm,
      current.revision,
      'v55-submit-key-01',
      { consentVersion: 'CONSENT-2026-V1', consentAccepted: true }
    );
  }
  assert.equal(payable.status, 'SUBMITTED_PENDING_PAYMENT');

  const order = await citizenApi.createPaymentOrder(
    login.accessToken,
    payable.applicationId,
    'v55-order-key-01',
    { channel: channels.items[0].code, method: methods.items[0].code }
  );
  const statusSnap = await citizenApi.getPaymentOrderStatus(login.accessToken, order.paymentId);
  assert.equal(statusSnap.orderId, order.paymentId);
  assert.equal(statusSnap.status, 'ORDER_CREATED');

  const cancelled = await citizenApi.executeSimulatedPayment(
    login.accessToken,
    order.paymentId,
    'CANCEL',
    'v55-cancel-key-01',
    {
      attemptId: order.attemptId ?? order.paymentId,
      channel: channels.items[0].code,
      selectedMethod: methods.items[0].code,
    }
  );
  assert.equal(cancelled.payment?.status, 'CANCELLED');
});

test('V5.5 — ApplicationsListPage, ApplicationDetailPage, and EvidenceResponsePage completeness & retry recovery', () => {
  const listSrc = readSrc('src/features/applications/ApplicationsListPage.tsx');
  const detailSrc = readSrc('src/features/tracking/ApplicationDetailPage.tsx');
  const evidenceSrc = readSrc('src/features/tracking/EvidenceResponsePage.tsx');

  assert.ok(
    listSrc.includes("BD_OFFICE_INTAKE") && listSrc.includes("EVIDENCE_REQUESTED") && listSrc.includes("REPORT_RELEASED"),
    'ApplicationsListPage filterOptions must include client-visible lifecycle statuses'
  );
  assert.equal(
    listSrc.includes('/portal/applications/new') || listSrc.includes('/edit') || listSrc.includes('/payment'),
    false,
    'ApplicationsListPage must not surface retired creation, edit, or payment actions'
  );
  assert.ok(
    listSrc.includes('noMatchesTitle={dict.common.noMatchesTitle}'),
    'ApplicationsListPage must distinguish empty state from no-matches filter state'
  );

  assert.ok(
    detailSrc.includes('appQuery.refetch();') && detailSrc.includes('refQuery.refetch();'),
    'ApplicationDetailPage ErrorState onRetry must refetch both appQuery and refQuery'
  );
  assert.ok(
    evidenceSrc.includes('appQuery.refetch();') &&
      evidenceSrc.includes('requestsQuery.refetch();'),
    'EvidenceResponsePage ErrorState onRetry must refetch its application and request queries'
  );
  assert.ok(
    evidenceSrc.includes('requestsQuery.data !== undefined') &&
      evidenceSrc.includes('requestsQuery.isError || requestsQuery.data === undefined'),
    'An empty or failed authoritative A70 request list must never fall back to stale CaseView evidenceRequests'
  );
});

test('V5.5 — Consolidated 5-dimension register integrity (no fabricated hosted/production PASS)', () => {
  const ops = Object.values(CITIZEN_API_OPERATIONS);
  assert.equal(ops.length, 36, 'All 36 Citizen API operations must remain declared');

  // 22 canonical user stories
  assert.equal(CANONICAL_CITIZEN_USER_STORIES.length, 22);
  const sourceImpl = CANONICAL_CITIZEN_USER_STORIES.filter((s) => s.productionVerificationStatus.sourceImplemented).length;
  const localVer = CANONICAL_CITIZEN_USER_STORIES.filter((s) => s.productionVerificationStatus.localVerified).length;
  const contractRec = CANONICAL_CITIZEN_USER_STORIES.filter(
    (s) => s.productionVerificationStatus.contractReconciled === true
  ).length;
  const hostedVer = CANONICAL_CITIZEN_USER_STORIES.filter(
    (s) => s.productionVerificationStatus.hostedVerified === true
  ).length;
  const prodVer = CANONICAL_CITIZEN_USER_STORIES.filter(
    (s) => s.productionVerificationStatus.productionVerified === true
  ).length;

  assert.equal(sourceImpl, 22);
  assert.equal(localVer, 22);
  assert.equal(
    contractRec,
    20,
    '20/22 stories contract-reconciled; US-IND-03 and US-COMP-02 remain honestly PARTIAL pending authoritative backend catalog and roster routes'
  );
  assert.equal(hostedVer, 0, 'Hosted verification must stay honest 0 until live verification');
  assert.equal(prodVer, 0, 'Production verification must stay honest 0 until live verification');

  const usComp02 = CANONICAL_CITIZEN_USER_STORIES.find((s) => s.storyId === 'US-COMP-02');
  assert.equal(usComp02?.productionVerificationStatus.contractReconciled, 'PARTIAL');
  assert.equal(usComp02?.productionVerificationStatus.currentStage, 'OUTSTANDING');

  const usInd03 = CANONICAL_CITIZEN_USER_STORIES.find((s) => s.storyId === 'US-IND-03');
  assert.equal(usInd03?.productionVerificationStatus.contractReconciled, 'PARTIAL');

  // 35 Phase 01/02 work packages: 29/30 applicable PASS, 1 backend-owned PARTIAL (P02-C09), 5 N/A
  assert.equal(CITIZEN_WORK_PACKAGE_MATRIX.length, 35);
  const wpApplicable = CITIZEN_WORK_PACKAGE_MATRIX.filter(
    (w) => w.contractReconciliation !== 'NOT_APPLICABLE'
  );
  const wpPass = wpApplicable.filter((w) => w.contractReconciliation === 'PASS');
  assert.equal(wpApplicable.length, 30);
  assert.equal(wpPass.length, 29);

  // 17 defects resolved locally, none fabricating hosted PASS
  assert.equal(CIT_D_DEFECT_REGISTER.length, 17);
  for (const defect of CIT_D_DEFECT_REGISTER) {
    assert.equal(defect.localVerification, 'PASS', `${defect.defectId} must pass local verification`);
    assert.notEqual(defect.hostedAcceptance, 'PASS', `${defect.defectId} must not fabricate hosted PASS`);
  }

  // 17 visual acceptance items: 16 PASS locally + UI-17 honest PARTIAL (no exported Figma frames)
  assert.equal(V22_VISUAL_ACCEPTANCE_MATRIX.length, 17);
  const ui17 = V22_VISUAL_ACCEPTANCE_MATRIX.find((v) => v.uiId === 'UI-17');
  assert.equal(ui17?.visualAcceptance, 'PARTIAL');
  assert.equal(
    V22_VISUAL_ACCEPTANCE_MATRIX.filter((v) => v.visualAcceptance === 'PASS').length,
    16
  );

  // Confirm no forbidden public ledger or bun.lock artifacts exist
  assert.equal(fs.existsSync(path.join(ROOT, 'bun.lock')), false, 'bun.lock must not exist');
  assert.equal(
    fs.existsSync(path.join(ROOT, 'public/assets/aistudio')),
    false,
    'public/assets/aistudio must not exist'
  );
});

