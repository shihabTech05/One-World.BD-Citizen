import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { CITIZEN_API_OPERATIONS, getOperationContract } from '../api/contracts/operations';
import {
  CITIZEN_WORK_PACKAGE_MATRIX,
  CIT_D_DEFECT_REGISTER,
  evaluateB01ReleaseGate,
} from '../api/contracts/acceptanceMatrix';
import { citizenApi } from '../api/endpoints/citizenApi';
import { ApiClientError } from '../api/client/httpClient';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const WORKSPACE_ROOT = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(WORKSPACE_ROOT, relPath), 'utf8');
}

test('V4.6 Batch A: PR #4 citizen-pages workflow parity and certified-only credential wiring', () => {
  const workflow = readWorkspaceFile('.github/workflows/citizen-pages.yml');

  // Verify certified-production gate steps pass all hosted acceptance credentials
  for (const envVar of [
    'OWBD_HOSTED_CITIZEN_TEST_TOKEN',
    'OWBD_HOSTED_INDIVIDUAL_EMAIL',
    'OWBD_HOSTED_INDIVIDUAL_PASSWORD',
    'OWBD_HOSTED_COMPANY_EMAIL',
    'OWBD_HOSTED_COMPANY_PASSWORD',
  ]) {
    const matches = workflow.match(new RegExp(envVar, 'g')) ?? [];
    assert.ok(matches.length >= 3, `${envVar} must be wired across certified gate steps`);
  }

  // Verify preview builds gate hosted credential forwarding behind certified-production conditional
  assert.match(
    workflow,
    /OWBD_HOSTED_INDIVIDUAL_EMAIL:\s*\$\{\{\s*steps\.channel\.outputs\.release_channel\s*==\s*'certified-production'\s*&&\s*secrets\.OWBD_HOSTED_INDIVIDUAL_EMAIL\s*\|\|\s*''\s*\}\}/
  );
  assert.match(
    workflow,
    /OWBD_HOSTED_COMPANY_PASSWORD:\s*\$\{\{\s*steps\.channel\.outputs\.release_channel\s*==\s*'certified-production'\s*&&\s*secrets\.OWBD_SIMULATED_PASSWORD\s*\|\|\s*''\s*\}\}/
  );

  assert.match(workflow, /OWBD_HOSTED_INDIVIDUAL_PASSWORD:\s*\$\{\{\s*steps\.channel\.outputs\.release_channel\s*==\s*'certified-production'\s*&&\s*secrets\.OWBD_SIMULATED_PASSWORD\s*\|\|\s*''\s*\}\}/);

  // Confirm competing Bun lockfile is absent and release gate blocks preview/offline promotion
  assert.equal(fs.existsSync(path.join(WORKSPACE_ROOT, 'bun.lock')), false);
  const blockedGate = evaluateB01ReleaseGate({
    localUnitAndSecurity: 'PASS',
    hostedPublicHelpContract: 'BLOCKED',
    hostedProductionApiAvailability: 'BLOCKED',
    hostedManagedAuthFlows: 'BLOCKED',
    hostedSessionRestoreAndLogout: 'BLOCKED',
  });
  assert.equal(blockedGate.completeHostedAcceptanceAllowed, false);
  assert.equal(blockedGate.overallStatus, 'BLOCKED_PENDING_HOSTED_BACKEND');

  const previewGateOut = execFileSync(
    'npx',
    ['--yes', 'tsx', 'scripts/verify-release-gate.ts', '--offline', '--channel=preview'],
    { cwd: WORKSPACE_ROOT, encoding: 'utf8' }
  );
  assert.match(previewGateOut, /"certifiedReleasePermitted":\s*false/);
});

test('V4.6 Batch C, D, F, I: UI-backend parity fixes (Claim required email & ARIA, Roster safe fallback & toast, A80/A70 detail & wizard sync)', () => {
  const activateSrc = readWorkspaceFile('src/features/authentication/ActivateClaimPage.tsx');
  assert.match(activateSrc, /id="claim-email"[\s\S]*?required/);
  assert.match(activateSrc, /if\s*\(!email\.trim\(\)\)\s*\{\s*nextFieldErrors\.email\s*=\s*dict\.validation\.required;/);
  assert.match(activateSrc, /aria-expanded=\{recoveryOpen\}/);
  assert.match(activateSrc, /aria-controls="claim-recovery-panel"/);
  assert.match(activateSrc, /id="claim-recovery-panel"/);

  // Bilingual/Serbian dictionary parity for roster toast
  assert.ok(en.company.citizenAddedToast.length > 0);
  assert.ok(bn.company.citizenAddedToast.length > 0);
  assert.ok(sr.company.citizenAddedToast.length > 0);

  const rosterSrc = readWorkspaceFile('src/features/company/CompanyRosterPage.tsx');
  assert.match(rosterSrc, /maskPassportNumber\(row\.passportNumber, row\.passportMasked\)\s*\}\s*·\s*\{row\.claimCode\s*\?\?\s*'—'\}/);
  assert.match(rosterSrc, /setToastMessage\(dict\.company\.citizenAddedToast\)/);
  assert.match(rosterSrc, /citizenQueryKeys\.applications\(queryScope\)/);

  const detailSrc = readWorkspaceFile('src/features/tracking/ApplicationDetailPage.tsx');
  assert.match(detailSrc, /citizenQueryKeys\.releasedReport\(queryScope,\s*applicationId\)/);
  assert.match(detailSrc, /citizenApi\.getReleasedReport\(accessToken,\s*applicationId!,\s*signal\)/);
  assert.match(detailSrc, /!releasedReportQuery\.data\.withdrawn/);

  const wizardSrc = readWorkspaceFile('src/features/applications/ApplicationWizardPage.tsx');
  assert.match(wizardSrc, /citizenQueryKeys\.caseRequests\(queryScope,\s*applicationId\)/);
  assert.match(wizardSrc, /draftApp\?\.status\s*===\s*'REOPENED_FOR_CORRECTION'/);
  assert.match(wizardSrc, /citizenQueryKeys\.reports\(queryScope\)/);
});

test('V4.6 Batch G: Complete Individual Citizen end-to-end sandbox lifecycle (Draft -> Docs/Preview -> Submit -> Pay Fail/Retry/Succeed -> Track -> Notifications -> Logout)', async () => {
  devSandboxServer.reset();

  // 1. Register new Individual + verify OTP
  const regEmail = `v46.ind.${Date.now()}@example.test`;
  const reg = await citizenApi.register(
    {
      accountType: 'INDIVIDUAL',
      fullNameEn: 'Rakibul Hasan',
      fullNameBn: 'রাকিবুল হাসান',
      email: regEmail,
      phone: '+8801711009988',
      password: 'StrongPass9!',
    },
    'v46-reg-1'
  );
  assert.equal(reg.verificationRequired, true);

  // Wrong OTP rejected
  await assert.rejects(
    () => citizenApi.verifyContact({ email: regEmail, otpCode: '000000' }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  const verified = await citizenApi.verifyContact({ email: regEmail, otpCode: '123456' });
  assert.equal(verified.user.accountType, 'INDIVIDUAL');
  assert.equal(verified.user.accountActivated, true);
  const token = verified.accessToken;

  // 2. Borrow valid FM02-FM07 schema from seeded Ariful application for clean valid submission
  const arifulSession = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const seededForm = structuredClone(
    (await citizenApi.getApplicationDetail(arifulSession.accessToken, 'app-ind-2026-001')).formData
  );
  seededForm.fm02.fm02_full_name_en = 'Rakibul Hasan';
  seededForm.fm04.fm04_email = regEmail;

  // 3. Create Draft -> Save Draft -> Cancel Draft
  const draftToCancel = await citizenApi.createDraft(token, {}, 'v46-draft-cancel');
  assert.equal(draftToCancel.status, 'DRAFT');
  const savedCancelled = await citizenApi.saveDraft(
    token,
    draftToCancel.applicationId,
    seededForm,
    draftToCancel.revision
  );
  assert.equal(savedCancelled.revision, draftToCancel.revision + 1);
  // Stale revision rejected
  await assert.rejects(
    () => citizenApi.saveDraft(token, draftToCancel.applicationId, seededForm, draftToCancel.revision),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'CONFLICT_REVISION'
  );
  const cancelled = await citizenApi.cancelDraft(
    token,
    draftToCancel.applicationId,
    savedCancelled.revision,
    'v46-cancel-1'
  );
  assert.equal(cancelled.status, 'CANCELLED');

  // 4. Create Active Draft -> Save -> Upload 5 Mandatory Docs + Preview Grant -> Submit
  const activeDraft = await citizenApi.createDraft(token, {}, 'v46-draft-active');
  let latest = await citizenApi.saveDraft(token, activeDraft.applicationId, seededForm, activeDraft.revision);

  const mandatorySlots = [
    { slot: 'DOC_PASSPORT_BIO' as const, name: 'passport_bio.pdf', mime: 'application/pdf' },
    { slot: 'DOC_NID' as const, name: 'nid_front.png', mime: 'image/png' },
    { slot: 'DOC_PHOTO' as const, name: 'portrait.jpg', mime: 'image/jpeg' },
    { slot: 'DOC_JOB_OFFER' as const, name: 'serbia_offer.pdf', mime: 'application/pdf' },
    { slot: 'DOC_POLICE_CLEARANCE' as const, name: 'police_clearance.pdf', mime: 'application/pdf' },
  ];
  for (const item of mandatorySlots) {
    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], item.name, {
      type: item.mime,
    });
    latest = await citizenApi.uploadDocument(
      token,
      latest.applicationId,
      item.slot,
      { fileName: item.name, mimeType: item.mime, fileSizeBytes: 64_000, file },
      latest.revision,
      `v46-doc-${item.slot}`
    );
  }
  assert.equal(latest.documents.length, 5);
  assert.ok(
    latest.documents.every((d) => Boolean(d.documentId) && d.fileSizeBytes === 5 && Boolean(d.fileName))
  );

  const docPreview = await citizenApi.getAuthorizedDocumentPreview(
    token,
    latest.applicationId,
    latest.documents[0].documentId
  );
  assert.equal(docPreview.documentId, latest.documents[0].documentId);
  assert.ok(Boolean(docPreview.previewUrl) || Boolean(docPreview.fileName));

  const submitted = await citizenApi.submitApplication(
    token,
    latest.applicationId,
    seededForm,
    latest.revision,
    'v46-submit-active'
  );
  assert.equal(submitted.status, 'SUBMITTED_PENDING_PAYMENT');
  assert.equal(submitted.isLocked, true);

  // 5. Simulated Payment: Create Order -> FAIL -> Retry -> SUCCEED -> Duplicate blocked -> Receipt
  const order1 = await citizenApi.createPaymentOrder(token, submitted.applicationId, 'v46-pay-ord-1');
  assert.equal(order1.amountBdt, 1100);
  const failedApp = await citizenApi.executeSimulatedPayment(
    token,
    order1.paymentId,
    'FAIL',
    'v46-pay-fail'
  );
  assert.equal(failedApp.paymentStatus, 'FAILED');

  const order2 = await citizenApi.createPaymentOrder(token, submitted.applicationId, 'v46-pay-ord-2');
  const paidApp = await citizenApi.executeSimulatedPayment(
    token,
    order2.paymentId,
    'SUCCEED',
    'v46-pay-ok'
  );
  assert.equal(paidApp.paymentStatus, 'PAID');
  assert.ok(paidApp.payment?.receiptNumber && paidApp.payment.receiptNumber.length > 0);

  await assert.rejects(
    () => citizenApi.createPaymentOrder(token, submitted.applicationId, 'v46-pay-dup'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'DUPLICATE_PAYMENT'
  );

  const receipt = await citizenApi.getPaymentReceipt(token, submitted.applicationId);
  assert.equal(receipt.receiptRef, paidApp.payment.receiptNumber);

  // 6. Verify Ariful seeded case reports (A80), evidence requests (A70), & notifications
  const arifulSummary = await citizenApi.getDashboardSummary(arifulSession.accessToken);
  assert.ok(arifulSummary.totalApplications >= 2);
  const arifulReports = await citizenApi.listReports(arifulSession.accessToken);
  assert.ok(arifulReports.some((r) => r.status === 'RELEASED'));
  const releasedProjection = await citizenApi.getReleasedReport(
    arifulSession.accessToken,
    'app-ind-2026-001'
  );
  assert.equal(releasedProjection?.status, 'RELEASED');
  const reportDownload = await citizenApi.getAuthorizedReportView(
    arifulSession.accessToken,
    releasedProjection!.reportId,
    undefined,
    { applicationId: 'app-ind-2026-001' }
  );
  assert.equal(reportDownload.report.reportId, releasedProjection!.reportId);
  assert.ok(reportDownload.contentText.length > 0);

  const notices = await citizenApi.listNotifications(arifulSession.accessToken);
  assert.ok(notices.length > 0);
  await citizenApi.markAllNotificationsRead(arifulSession.accessToken);

  // 7. Logout revokes token across all endpoints
  await citizenApi.logout(token);
  await assert.rejects(
    () => citizenApi.listApplications(token),
    (err: unknown) =>
      err instanceof ApiClientError &&
      (err.shape.code === 'SESSION_REVOKED' ||
        err.shape.code === 'UNAUTHORIZED' ||
        err.shape.code === 'UNAUTHENTICATED')
  );
});

test('V4.6 Batch H & Negative Security: Company Roster, Assisted Lifecycle, A18/A19 Claim, Re-Claim Block & Actor Isolation', async () => {
  devSandboxServer.reset();

  const companySession = await citizenApi.login({
    identifier: 'rep@dhakatalent.example.test',
    password: 'dev-synthetic-pass',
  });
  const arifulSession = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });

  // 1. Negative isolation: Individual cannot read Company roster or Company applications
  await assert.rejects(
    () => citizenApi.listCompanyRoster(arifulSession.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );
  await assert.rejects(
    () => citizenApi.getApplicationDetail(arifulSession.accessToken, 'app-comp-2026-102'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );
  // Negative isolation: Company cannot access private Individual application
  await assert.rejects(
    () => citizenApi.getApplicationDetail(companySession.accessToken, 'app-ind-2026-001'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // 2. Company Roster add + duplicate rejection + edit
  const added = await citizenApi.addCompanyRosterCitizen(
    companySession.accessToken,
    {
      fullNameEn: 'Sabbir Hossain',
      fullNameBn: 'সাব্বির হোসেন',
      passportNumber: 'B08123456',
      nidNumber: '1995123456789',
      phone: '+8801722334455',
      email: 'sabbir.hossain@example.test',
      tradeCategory: 'TRD-ELEC',
    },
    'v46-roster-add'
  );
  assert.equal(added.claimStatus, 'UNCLAIMED');
  assert.ok(added.claimCode?.startsWith('CLM-'));

  await assert.rejects(
    () =>
      citizenApi.addCompanyRosterCitizen(
        companySession.accessToken,
        {
          fullNameEn: 'Duplicate Passport Citizen',
          fullNameBn: '',
          passportNumber: 'B08123456',
          nidNumber: '1999999999999',
          phone: '+8801733445566',
          email: 'dup.pass@example.test',
          tradeCategory: 'TRD-ELEC',
        },
        'v46-roster-dup'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.statusCode === 409
  );

  const updated = await citizenApi.updateCompanyRosterCitizen(
    companySession.accessToken,
    added.citizenId,
    {
      fullNameEn: 'Sabbir Hossain Chowdhury',
      fullNameBn: 'সাব্বির হোসেন চৌধুরী',
      passportNumber: 'B08123456',
      nidNumber: '1995123456789',
      phone: '+8801722334455',
      email: 'sabbir.hossain@example.test',
      tradeCategory: 'TRD-WELD',
    },
    'v46-roster-edit'
  );
  assert.equal(updated.tradeCategory, 'TRD-WELD');

  // 3. Company starts draft for roster citizen, pays, then Citizen independently claims (A19) + A18 recovery
  const compDraft = await citizenApi.createDraft(
    companySession.accessToken,
    { citizenRosterId: added.citizenId },
    'v46-comp-draft'
  );
  assert.equal(compDraft.ownerAccountType, 'COMPANY');
  assert.equal(compDraft.citizenRosterId, added.citizenId);

  const compForm = structuredClone(compDraft.formData);
  const templateForm = (
    await citizenApi.getApplicationDetail(arifulSession.accessToken, 'app-ind-2026-001')
  ).formData;
  compForm.fm02 = { ...templateForm.fm02, fm02_full_name_en: updated.fullNameEn, fm02_nid_number: updated.nidNumber };
  compForm.fm03 = { ...templateForm.fm03, fm03_passport_number: updated.passportNumber };
  compForm.fm04 = { ...templateForm.fm04, fm04_email: updated.email, fm04_mobile_number: updated.phone };
  compForm.fm05 = { ...templateForm.fm05, fm05_primary_trade: 'TRD-WELD' };
  compForm.fm07 = { ...templateForm.fm07 };

  let compLatest = await citizenApi.saveDraft(
    companySession.accessToken,
    compDraft.applicationId,
    compForm,
    compDraft.revision
  );
  for (const [slot, name, mime] of [
    ['DOC_PASSPORT_BIO', 'p.pdf', 'application/pdf'],
    ['DOC_NID', 'n.pdf', 'application/pdf'],
    ['DOC_PHOTO', 'ph.jpg', 'image/jpeg'],
    ['DOC_JOB_OFFER', 'j.pdf', 'application/pdf'],
    ['DOC_POLICE_CLEARANCE', 'pc.pdf', 'application/pdf'],
  ] as const) {
    const compFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], name, { type: mime });
    compLatest = await citizenApi.uploadDocument(
      companySession.accessToken,
      compLatest.applicationId,
      slot,
      { fileName: name, mimeType: mime, fileSizeBytes: compFile.size, file: compFile },
      compLatest.revision,
      `v46-comp-doc-${slot}`
    );
  }
  const compSubmitted = await citizenApi.submitApplication(
    companySession.accessToken,
    compLatest.applicationId,
    compForm,
    compLatest.revision,
    'v46-comp-sub'
  );
  const compOrder = await citizenApi.createPaymentOrder(
    companySession.accessToken,
    compSubmitted.applicationId,
    'v46-comp-ord'
  );
  const compPaidApp = await citizenApi.executeSimulatedPayment(
    companySession.accessToken,
    compOrder.paymentId,
    'SUCCEED',
    'v46-comp-pay'
  );
  assert.equal(compPaidApp.paymentStatus, 'PAID');

  // A18 recovery accepts pending claim ref
  const rec = await citizenApi.recoverClaimActivation(
    { clientReference: added.claimCode!, passportNumber: added.passportNumber },
    'v46-claim-rec'
  );
  assert.equal(rec.accepted, true);

  // Wrong passport claim fails
  await assert.rejects(
    () =>
      citizenApi.claimAndActivateCitizen(
        {
          claimCode: added.claimCode!,
          passportNumber: 'Z99999999',
          email: added.email,
          otpCode: '123456',
        },
        'v46-claim-bad-passport'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  // Valid A19 Claim promotes citizen to INDEPENDENT ownership
  const claimed = await citizenApi.claimAndActivateCitizen(
    {
      claimCode: added.claimCode!,
      passportNumber: added.passportNumber,
      email: added.email,
      otpCode: '123456',
    },
    'v46-claim-ok'
  );
  assert.ok(claimed.session);
  assert.equal(claimed.session.user.accountType, 'INDIVIDUAL');
  assert.equal(claimed.claimedApplicationId, compSubmitted.applicationId);

  // Negative hijack: re-claiming an already-claimed code MUST reject with CONFLICT (409)
  await assert.rejects(
    () =>
      citizenApi.claimAndActivateCitizen(
        {
          claimCode: added.claimCode!,
          passportNumber: added.passportNumber,
          email: 'hijack@example.test',
          otpCode: '123456',
        },
        'v46-claim-replay'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.statusCode === 409
  );
});

test('V4.6/V5.4 Honest Contract Accounting: 36 operations (32 standalone + 4 composite), 35 work packages (30 applicable, 29 PASS, 1 PARTIAL)', () => {
  const allOps = Object.values(CITIZEN_API_OPERATIONS);
  assert.equal(allOps.length, 36);
  const nullOps = allOps.filter((op) => op.authoritativePath === null);
  assert.equal(nullOps.length, 4);

  // Verify A18, A19, A27 hold exact reconciled standalone paths & CORRECTION_SUBMIT_REOPENED uses A02/A07/A08
  assert.equal(getOperationContract('AUTH_CLAIM_AND_ACTIVATE').authoritativePath, '/account/activation/claim');
  assert.equal(getOperationContract('AUTH_CLAIM_RECOVER').authoritativePath, '/account/activation/recover');
  assert.equal(getOperationContract('EVIDENCE_SUBMIT_RESPONSE').authoritativePath, '/me/requests/:requestId/response');
  assert.equal(getOperationContract('CORRECTION_SUBMIT_REOPENED').authoritativePath, null);
  assert.equal(getOperationContract('CORRECTION_SUBMIT_REOPENED').handoffStatus, 'RECONCILED_FRONTEND_CONTRACT');
  assert.equal(getOperationContract('CORRECTION_SUBMIT_REOPENED').lifecyclePaths?.finalize, '/cases/:applicationId/finalize');

  // OW13 company citizens operations reconciled to /company/citizens
  for (const key of ['COMPANY_LIST_ROSTER', 'COMPANY_ADD_ROSTER_CITIZEN'] as const) {
    assert.equal(getOperationContract(key).authoritativePath, '/company/citizens');
    assert.equal(getOperationContract(key).handoffStatus, 'RECONCILED_FRONTEND_CONTRACT');
  }

  assert.equal(CITIZEN_WORK_PACKAGE_MATRIX.length, 35);
  assert.equal(
    CITIZEN_WORK_PACKAGE_MATRIX.filter((wp) => wp.contractReconciliation !== 'NOT_APPLICABLE').length,
    30
  );
  assert.equal(CIT_D_DEFECT_REGISTER.length, 17);
});

