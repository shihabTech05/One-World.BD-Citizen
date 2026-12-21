import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  CANONICAL_CITIZEN_USER_STORIES,
  CANONICAL_USER_STORY_IDS,
  CITIZEN_CANONICAL_REQUIREMENT_UNIVERSE,
  UNRECOVERED_EXTERNAL_SOURCE_REFS,
  type CanonicalUserStoryRole,
} from '../api/contracts/userStoryRegister';
import {
  B01_ACCEPTANCE_MATRIX,
  CITIZEN_WORK_PACKAGE_MATRIX,
  CIT_D_DEFECT_REGISTER,
  V22_VISUAL_ACCEPTANCE_MATRIX,
  evaluateB01ReleaseGate,
} from '../api/contracts/acceptanceMatrix';
import { CITIZEN_API_OPERATIONS, getOperationContract } from '../api/contracts/operations';
import {
  formatUserFacingApiError,
  validateReleasedReportProjection,
} from '../api/contracts/runtimeValidators';
import { ApiClientError, assertSafeRemoteRequestOrigin } from '../api/client/httpClient';
import {
  assertAllowedProductionApiBaseUrl,
  resolveAuthoritativeCitizenProfile,
} from '../api/client/managedAuthClient';
import {
  citizenApi,
  clearSessionAccountContext,
  registerSessionAccountContext,
} from '../api/endpoints/citizenApi';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { computeFileSha256Hex, isValidSha256Hex } from '../utilities/crypto';
import { validateFM02, validateFM03 } from '../utilities/validation';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const WORKSPACE_ROOT = process.cwd();
const PROD_API_URL = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
const TEST_UUID_KEY = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function makeJsonEnvelope(data: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      data,
      meta: {
        contractVersion: '1.1',
        requestId: 'req-v48-acceptance',
        serverTime: '2026-12-14T13:00:00.000Z',
      },
    }),
    {
      status,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

// ===========================================================================
// PHASE 01: CANONICAL USER-STORY REGISTER & 100% CITIZEN TRACEABILITY MATRIX
// ===========================================================================

test('V4.8 Phase 01: Canonical User-Story Register enforces 20-field structure, all 7 roles, and zero fabricated hosted/prod claims', () => {
  assert.equal(CANONICAL_CITIZEN_USER_STORIES.length, CANONICAL_USER_STORY_IDS.length);
  assert.deepEqual(
    CANONICAL_CITIZEN_USER_STORIES.map((s) => s.storyId),
    [...CANONICAL_USER_STORY_IDS]
  );

  const expectedRoles: readonly CanonicalUserStoryRole[] = [
    'PUBLIC_VISITOR',
    'INDIVIDUAL_CITIZEN',
    'COMPANY_REPRESENTATIVE',
    'COMPANY_ASSISTED_APPLICANT',
    'STAFF_ASSISTED_APPLICANT',
    'SHARED_CITIZEN_ADMIN',
    'SYSTEM_SECURITY',
  ];
  const coveredRoles = new Set(CANONICAL_CITIZEN_USER_STORIES.map((s) => s.actor));
  for (const role of expectedRoles) {
    assert.ok(coveredRoles.has(role), `Canonical register must include role ${role}`);
  }

  const seenIds = new Set<string>();
  for (const story of CANONICAL_CITIZEN_USER_STORIES) {
    assert.equal(seenIds.has(story.storyId), false, `Duplicate storyId: ${story.storyId}`);
    seenIds.add(story.storyId);

    // Enforce all 20 schema dimensions non-empty & exact standard User-Story syntax
    assert.ok(story.storyId.trim().length > 0);
    assert.ok(story.module.trim().length > 0);
    assert.ok(story.objectiveTitle.trim().length > 0);
    assert.match(story.userStoryStatement, /^As an? .+, I want .+, so that .+/);
    assert.ok(story.businessValue.trim().length > 0);
    assert.ok(story.preconditions.length > 0);
    assert.ok(story.mainFlow.length > 0);
    assert.ok(story.alternateAndErrorFlows.length > 0);
    assert.ok(story.businessAndValidationRules.length > 0);
    assert.ok(story.permissionAndIsolationBoundaries.length > 0);
    assert.ok(story.uiStatesAndLocalization.length > 0);
    assert.ok(story.cancellationRecoveryAndRetry.length > 0);
    assert.ok(story.acceptanceCriteria.length > 0);
    assert.ok(story.originalRequirementIds.length > 0);
    assert.ok(story.uiRoutesAndComponents.length > 0);
    assert.ok(story.apiDependencies.length > 0);
    assert.ok(story.sqlAndStorageDependencies.length > 0);
    assert.ok(story.localImplementationEvidence.trim().length > 0);
    assert.ok(story.hostedAcceptanceEvidence.trim().length > 0);

    // Truthfulness invariant: never claim hosted/production verified while prod owbd-api is 404
    assert.notEqual(
      story.productionVerificationStatus.hostedVerified,
      true,
      `Story ${story.storyId} cannot claim full hostedVerified=true while prod backend returns 404`
    );
    assert.notEqual(
      story.productionVerificationStatus.productionVerified,
      true,
      `Story ${story.storyId} cannot claim productionVerified=true while prod backend returns 404`
    );
    assert.notEqual(story.productionVerificationStatus.currentStage, 'HOSTED_VERIFIED');
    assert.notEqual(story.productionVerificationStatus.currentStage, 'PRODUCTION_VERIFIED');
    assert.ok(
      story.productionVerificationStatus.outstandingBlockers.length > 0,
      `Story ${story.storyId} must transparently record active production blockers`
    );
  }

  // Verify external-only sources (94 backend ops, 103 SQL migrations, Figma 403, etc.) are explicitly tracked
  const externalIds = new Set(UNRECOVERED_EXTERNAL_SOURCE_REFS.map((r) => r.refId));
  for (const requiredRef of [
    'EXT-SHARED-94-OPS',
    'EXT-SQL-103-MIGRATIONS',
    'EXT-E2E-49-SCENARIOS',
    'EXT-FIGMA-UI17',
    'EXT-REV35-MASTER-LEDGER',
  ]) {
    assert.ok(externalIds.has(requiredRef), `Missing unrecovered external reference record: ${requiredRef}`);
  }
});

test('V4.8 Phase 01 Traceability: 100% coverage of C01..C17, CIT-01..06, 35 WPs, 17 UIs, 17 CIT-Ds, and all 36 API operations', () => {
  const mappedReqIds = new Set<string>();
  const mappedApiKeys = new Set<string>();

  for (const story of CANONICAL_CITIZEN_USER_STORIES) {
    for (const reqId of story.originalRequirementIds) mappedReqIds.add(reqId);
    for (const apiKey of story.apiDependencies) mappedApiKeys.add(apiKey);
  }

  for (const cId of CITIZEN_CANONICAL_REQUIREMENT_UNIVERSE.cModules) {
    assert.ok(mappedReqIds.has(cId), `Missing C-module mapping for ${cId}`);
  }
  for (const citId of B01_ACCEPTANCE_MATRIX.map((r) => r.requirementId)) {
    assert.ok(mappedReqIds.has(citId), `Missing B01 mapping for ${citId}`);
  }
  for (const wp of CITIZEN_WORK_PACKAGE_MATRIX.map((w) => w.wpId)) {
    assert.ok(mappedReqIds.has(wp), `Missing work package mapping for ${wp}`);
  }
  for (const ui of V22_VISUAL_ACCEPTANCE_MATRIX.map((u) => u.uiId)) {
    assert.ok(mappedReqIds.has(ui), `Missing visual deliverable mapping for ${ui}`);
  }
  for (const defect of CIT_D_DEFECT_REGISTER.map((d) => d.defectId)) {
    assert.ok(mappedReqIds.has(defect), `Missing defect fix mapping for ${defect}`);
  }
  for (const apiKey of Object.keys(CITIZEN_API_OPERATIONS)) {
    assert.ok(mappedApiKeys.has(apiKey), `Missing API operation key mapping for ${apiKey}`);
  }
  assert.equal(CITIZEN_CANONICAL_REQUIREMENT_UNIVERSE.apiOperationKeys.length, 36);
});

// ===========================================================================
// PHASE 03: STORY-BY-STORY INTEGRATED BEHAVIORAL & SECURITY ACCEPTANCE
// ===========================================================================

test('V4.8 US-PUB-01..04 (Public, Auth, Anti-Enumeration Recovery, A78 Scope & Revocation)', async () => {
  devSandboxServer.reset();

  // US-PUB-01: Trilingual dictionary key parity & SR->EN safe backend help query
  const flattenKeys = (obj: Record<string, unknown>, prefix = ''): string[] =>
    Object.entries(obj).flatMap(([k, v]) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? flattenKeys(v as Record<string, unknown>, `${prefix}${k}.`)
        : [`${prefix}${k}`]
    );
  const enKeys = flattenKeys(en as unknown as Record<string, unknown>).sort();
  assert.deepEqual(flattenKeys(bn as unknown as Record<string, unknown>).sort(), enKeys);
  assert.deepEqual(flattenKeys(sr as unknown as Record<string, unknown>).sort(), enKeys);

  const sandboxArticles = await citizenApi.getWellbeingContent(undefined, 'sr');
  assert.ok(sandboxArticles.length >= 1);

  const origFetch = globalThis.fetch;
  const requestedHelpUrls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    requestedHelpUrls.push(String(input));
    return makeJsonEnvelope({
      items: [
        {
          contentId: 'g-1',
          title: 'Corridor Guidance',
          locale: 'EN',
          status: 'PUBLISHED',
          summary: 'Official help summary',
          publishedAt: '2026-12-14T10:00:00.000Z',
        },
      ],
      total: 1,
    });
  }) as typeof fetch;
  try {
    const srArticles = await citizenApi.getWellbeingContent(undefined, 'sr', {
      baseUrlOverride: PROD_API_URL,
    });
    assert.equal(requestedHelpUrls.length, 1);
    assert.match(requestedHelpUrls[0], /\/help\?locale=EN/);
    assert.equal(srArticles.length, 1);
  } finally {
    globalThis.fetch = origFetch;
  }

  // US-PUB-02 & US-PUB-03: Register duplicate blocked -> verify -> pre-verify login blocked -> recover & replay denied
  const email = `v48.pub.${Date.now()}@example.test`;
  const regResult = await citizenApi.register(
    {
      accountType: 'INDIVIDUAL',
      fullNameEn: 'Mahfuzur Rahman',
      fullNameBn: 'মাহফুজুর রহমান',
      email,
      phone: '+8801811223344',
      password: 'InitialPassword9!',
    },
    'v48-reg-1'
  );
  assert.equal(regResult.verificationRequired, true);

  // Duplicate email rejected cleanly
  await assert.rejects(
    () =>
      citizenApi.register(
        {
          accountType: 'INDIVIDUAL',
          fullNameEn: 'Duplicate User',
          fullNameBn: 'ডুপ্লিকেট',
          email,
          phone: '+8801811998877',
          password: 'InitialPassword9!',
        },
        'v48-reg-dup'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  // Pre-verification login MUST be blocked
  await assert.rejects(
    () => citizenApi.login({ identifier: email, password: 'InitialPassword9!' }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'CONTACT_VERIFICATION_REQUIRED'
  );

  // Verify contact activates INDIVIDUAL session
  const session = await citizenApi.verifyContact({ email, otpCode: '123456' });
  assert.equal(session.user.accountActivated, true);
  const oldToken = session.accessToken;

  // Anti-enumeration recovery: both unknown and known email yield accepted=true
  const unknownRec = await citizenApi.requestRecovery({ identifier: 'nonexistent.user@example.test' });
  const knownRec = await citizenApi.requestRecovery({ identifier: email });
  assert.equal(unknownRec.accepted, true);
  assert.equal(knownRec.accepted, true);

  const recovered = await citizenApi.confirmRecovery(
    {
      identifier: email,
      recoveryToken: knownRec.recoveryToken,
      recoveryCode: knownRec.devRecoveryOtpHint!,
      newPassword: 'RotatedPassword9!',
    },
    'v48-rec-confirm-1'
  );
  assert.equal(recovered.recovered, true);

  // Recovery token replay MUST fail
  await assert.rejects(
    () =>
      citizenApi.confirmRecovery(
        {
          identifier: email,
          recoveryToken: knownRec.recoveryToken,
          recoveryCode: knownRec.devRecoveryOtpHint!,
          newPassword: 'AnotherPassword9!',
        },
        'v48-rec-replay'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED'
  );

  // Prior active session was revoked automatically on password reset; prior password also fails
  await assert.rejects(
    () => citizenApi.listApplications(oldToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
  );
  await assert.rejects(
    () => citizenApi.login({ identifier: email, password: 'InitialPassword9!' }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNAUTHORIZED'
  );
  const newLogin = await citizenApi.login({ identifier: email, password: 'RotatedPassword9!' });
  assert.ok(newLogin.accessToken);
  await citizenApi.logout(newLogin.accessToken);
  await assert.rejects(
    () => citizenApi.listApplications(newLogin.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
  );

  // US-PUB-04: A78 rejects BD/RS staff role & COMPANY accounts missing companyId
  assert.throws(
    () =>
      resolveAuthoritativeCitizenProfile(
        {
          id: 'sub-staff-1',
          email: 'staff@owbd.test',
          app_metadata: { account_type: 'INDIVIDUAL', role: 'BD_REVIEW_OFFICER' },
        },
        {
          subjectId: 'sub-staff-1',
          activeRoles: ['BD_REVIEW_OFFICER'],
          allowedWorkspaces: ['BD_OFFICE'],
          accountStatus: 'ACTIVE',
          isActive: true,
        }
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  assert.throws(
    () =>
      resolveAuthoritativeCitizenProfile(
        {
          id: 'sub-comp-nocompany',
          email: 'nocompany@example.test',
          app_metadata: { account_type: 'COMPANY' },
        },
        {
          subjectId: 'sub-comp-nocompany',
          activeRoles: ['COMPANY_REP'],
          allowedWorkspaces: ['CITIZEN_COMPANY'],
          accountType: 'COMPANY',
          accountStatus: 'ACTIVE',
          isActive: true,
        }
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );
});

test('V4.8 US-IND-01..06 (Wizard Boundaries, SHA-256 Documents, Expired Grants & Payment Fees)', async () => {
  devSandboxServer.reset();

  const ariful = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const token = ariful.accessToken;
  const seedApp = await citizenApi.getApplicationDetail(token, 'app-ind-2026-001');

  // US-IND-03: Validation boundaries (underage DOB, bad NID, expired/short passport)
  const badPersonal = structuredClone(seedApp.formData.fm02);
  badPersonal.fm02_date_of_birth = '2015-01-01';
  badPersonal.fm02_nid_number = '12345';
  const fm02Errors = validateFM02(badPersonal);
  assert.ok(fm02Errors.fm02_date_of_birth);
  assert.ok(fm02Errors.fm02_nid_number);

  const badPassport = structuredClone(seedApp.formData.fm03);
  badPassport.fm03_passport_number = 'BAD';
  badPassport.fm03_expiry_date = '2026-12-30';
  const fm03Errors = validateFM03(badPassport);
  assert.ok(fm03Errors.fm03_passport_number);
  assert.ok(fm03Errors.fm03_expiry_date);

  // US-IND-02: Draft idempotency replay returns identical applicationId
  const draftA = await citizenApi.createDraft(token, {}, 'v48-idem-draft-1');
  const draftB = await citizenApi.createDraft(token, {}, 'v48-idem-draft-1');
  assert.equal(draftA.applicationId, draftB.applicationId);

  // Post-submission edit is denied on already submitted/released cases
  await assert.rejects(
    () => citizenApi.saveDraft(token, seedApp.applicationId, seedApp.formData, seedApp.revision),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'STATE_TRANSITION_DENIED'
  );

  // US-IND-04: SHA-256 cryptographic digest + A04->PUT->A05 upload + A50/A71 grant + expiry + unlink
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
  const sampleFile = new File([pdfBytes], 'passport_v48.pdf', { type: 'application/pdf' });
  const digest = await computeFileSha256Hex(sampleFile);
  assert.equal(isValidSha256Hex(digest), true);

  let updatedDraft = await citizenApi.uploadDocument(
    token,
    draftA.applicationId,
    'DOC_PASSPORT_BIO',
    {
      fileName: sampleFile.name,
      mimeType: sampleFile.type,
      fileSizeBytes: sampleFile.size,
      file: sampleFile,
      sha256: digest,
    },
    draftA.revision,
    'v48-up-1'
  );
  assert.equal(updatedDraft.documents.length, 1);
  const uploadedDocId = updatedDraft.documents[0].documentId;

  const docGrantPreview = await citizenApi.getAuthorizedDocumentPreview(
    token,
    draftA.applicationId,
    uploadedDocId
  );
  assert.ok(docGrantPreview.grantToken);
  assert.equal(docGrantPreview.byteLength, pdfBytes.length);

  // Negative: Expired A50 grant cannot be fetched via A71
  devSandboxServer.expireFileGrantForTesting(docGrantPreview.grantToken!);
  assert.throws(
    () => devSandboxServer.fetchFileGrantBytes(token, docGrantPreview.grantToken!),
    (err: unknown) => err instanceof ApiClientError && (err.shape.code === 'FORBIDDEN' || err.shape.code === 'UNAUTHORIZED')
  );

  // Unlink A06 removes unsubmitted attachment
  updatedDraft = await citizenApi.removeDocument(token, draftA.applicationId, uploadedDocId, updatedDraft.revision);
  assert.equal(updatedDraft.documents.length, 0);

  // Cancel draft cleanup
  const cancelledDraft = await citizenApi.cancelDraft(token, draftA.applicationId, updatedDraft.revision, 'v48-cancel-draft');
  assert.equal(cancelledDraft.status, 'CANCELLED');

  // US-IND-06: BDT 1,000 + BDT 100 = BDT 1,100 checkout + Cancel Attempt -> New Order -> SUCCEED
  const readyForm = structuredClone(seedApp.formData);
  let payDraft = await citizenApi.createDraft(token, {}, 'v48-pay-flow-draft');
  payDraft = await citizenApi.saveDraft(token, payDraft.applicationId, readyForm, payDraft.revision);
  for (const [slot, fileName, mimeType] of [
    ['DOC_PASSPORT_BIO', 'p.pdf', 'application/pdf'],
    ['DOC_NID', 'n.png', 'image/png'],
    ['DOC_PHOTO', 'ph.jpg', 'image/jpeg'],
    ['DOC_JOB_OFFER', 'j.pdf', 'application/pdf'],
    ['DOC_POLICE_CLEARANCE', 'pc.pdf', 'application/pdf'],
  ] as const) {
    const f = new File([pdfBytes], fileName, { type: mimeType });
    payDraft = await citizenApi.uploadDocument(
      token,
      payDraft.applicationId,
      slot,
      { fileName, mimeType, fileSizeBytes: f.size, file: f },
      payDraft.revision,
      `v48-paydoc-${slot}`
    );
  }
  const submitted = await citizenApi.submitApplication(
    token,
    payDraft.applicationId,
    readyForm,
    payDraft.revision,
    'v48-pay-sub'
  );
  const order1 = await citizenApi.createPaymentOrder(token, submitted.applicationId, 'v48-ord-cancel');
  assert.equal(order1.serviceFeeBdt, 1000);
  assert.equal(order1.taxBdt, 100);
  assert.equal(order1.amountBdt, 1100);

  const cancelledOrderApp = await citizenApi.cancelPaymentAttempt(
    token,
    order1.attemptId ?? order1.paymentId,
    'v48-attempt-cancel'
  );
  assert.equal(cancelledOrderApp.paymentStatus, 'CANCELLED');

  const order2 = await citizenApi.createPaymentOrder(token, submitted.applicationId, 'v48-ord-pay');
  const paid = await citizenApi.executeSimulatedPayment(token, order2.paymentId, 'SUCCEED', 'v48-ord-succeed');
  assert.equal(paid.paymentStatus, 'PAID');
});

test('V4.8 US-IND-07..09 & US-SHR-01..02 (Evidence, Reopened Corrections, Reports Versioning, Notices & A20 Profile)', async () => {
  devSandboxServer.reset();

  const ariful = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const token = ariful.accessToken;

  // US-IND-08 (Evidence Request flow): EVIDENCE_REQUESTED (app-ind-2026-002, evd-2026-301)
  const evdApp = await citizenApi.getApplicationDetail(token, 'app-ind-2026-002');
  assert.equal(evdApp.status, 'EVIDENCE_REQUESTED');
  const openEvdReq = evdApp.evidenceRequests.find((r) => r.status === 'OPEN');
  assert.ok(openEvdReq);

  // Validation: response note <3 chars rejected cleanly
  await assert.rejects(
    () => citizenApi.respondToEvidenceRequest(token, evdApp.applicationId, openEvdReq.requestId, 'No', evdApp.revision, 'v48-evd-short'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  // Replacement upload on EVIDENCE_REQUESTED + valid evidence response transitions back to BD_OFFICE_INTAKE
  const replFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'updated_offer.pdf', {
    type: 'application/pdf',
  });
  const afterReplUpload = await citizenApi.uploadDocument(
    token,
    evdApp.applicationId,
    'DOC_JOB_OFFER',
    { fileName: 'updated_offer.pdf', mimeType: 'application/pdf', fileSizeBytes: replFile.size, file: replFile },
    evdApp.revision,
    'v48-evd-up'
  );
  const afterEvdRespond = await citizenApi.respondToEvidenceRequest(
    token,
    evdApp.applicationId,
    openEvdReq.requestId,
    'Uploaded signed Serbian employer job offer letter with salary annex.',
    afterReplUpload.revision,
    'v48-evd-resp'
  );
  assert.equal(afterEvdRespond.status, 'BD_OFFICE_INTAKE');

  // Reconciled remote A27 (POST /me/requests/:requestId/response) and Citizen A02->A07->A08 reopened correction flow
  const reopenedBase = await citizenApi.getApplicationDetail(token, 'app-ind-2026-003');
  const origFetch = globalThis.fetch;
  const remoteDispatches: Array<{ url: string; method: string; body: Record<string, unknown> | null }> = [];
  const remoteRequestVersion = (openEvdReq.version ?? openEvdReq.revision ?? 1) + 1;
  const remoteEvdResponseApp = {
    ...evdApp,
    revision: evdApp.revision + 1,
    status: 'BD_OFFICE_INTAKE' as const,
    evidenceRequests: evdApp.evidenceRequests.map((request) =>
      request.requestId === openEvdReq.requestId
        ? { ...request, status: 'SUBMITTED' as const, version: remoteRequestVersion }
        : request
    ),
  };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    remoteDispatches.push({ url, method, body });
    if (url.endsWith(`/me/requests/${openEvdReq.requestId}/response`)) {
      return makeJsonEnvelope(remoteEvdResponseApp);
    }
    if (url.endsWith('/cases/app-ind-2026-003/draft')) {
      return makeJsonEnvelope({ ...reopenedBase, revision: 2 });
    }
    if (new URL(url).pathname.endsWith('/cases/app-ind-2026-003/preview')) {
      return makeJsonEnvelope({ ...reopenedBase, revision: 2 });
    }
    const baseApp = url.includes('app-ind-2026-003') ? reopenedBase : evdApp;
    return makeJsonEnvelope({
      ...baseApp,
      revision: 3,
      status: 'BD_OFFICE_INTAKE',
      isLocked: true,
    });
  }) as typeof fetch;
  registerSessionAccountContext({
    accessToken: 'tok-v48-evd-remote',
    accountContext: 'INDIVIDUAL',
    user: { accountType: 'INDIVIDUAL' } as never,
  });
  try {
    const evdRemote = await citizenApi.respondToEvidenceRequest(
      'tok-v48-evd-remote',
      evdApp.applicationId,
      openEvdReq.requestId,
      'Valid note length >=3',
      1,
      TEST_UUID_KEY,
      { baseUrlOverride: PROD_API_URL }
    );
    assert.equal(evdRemote.status, 'BD_OFFICE_INTAKE');
    assert.equal(remoteDispatches[0].method, 'POST');
    assert.ok(remoteDispatches[0].url.endsWith(`/me/requests/${openEvdReq.requestId}/response`));

    const corrRemote = await citizenApi.resubmitReopenedCorrection(
      'tok-v48-evd-remote',
      'app-ind-2026-003',
      evdApp.formData,
      1,
      'Corrected note',
      TEST_UUID_KEY,
      { baseUrlOverride: PROD_API_URL }
    );
    assert.equal(corrRemote.status, 'BD_OFFICE_INTAKE');
    // 1 A27 POST + 3 editable canonical A02 PATCHes (FM03-FM05; FM02 is server-fixed) + A07 + A08 = 6
    assert.equal(remoteDispatches.length, 6);
    assert.deepEqual(
      remoteDispatches.slice(1).map((c) => c.method),
      ['PATCH', 'PATCH', 'PATCH', 'GET', 'POST']
    );
    assert.deepEqual(
      remoteDispatches.slice(1, 4).map((c) => c.body?.formId),
      ['FM03', 'FM04', 'FM05']
    );
    assert.equal(remoteDispatches.some((c) => c.url.includes('/admin/corrections/')), false);
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-v48-evd-remote');
  }

  // US-IND-08 / US-SHR-01 (Reopened Correction flow): REOPENED_FOR_CORRECTION (app-ind-2026-003) -> fix & lock back to BD_OFFICE_INTAKE
  const reopenedApp = await citizenApi.getApplicationDetail(token, 'app-ind-2026-003');
  assert.equal(reopenedApp.status, 'REOPENED_FOR_CORRECTION');
  const correctedForm = structuredClone(reopenedApp.formData);
  correctedForm.fm05.fm05_contract_reference = 'RS-EMP-CORR-2026-01';
  const resubmitted = await citizenApi.resubmitReopenedCorrection(
    token,
    reopenedApp.applicationId,
    correctedForm,
    reopenedApp.revision,
    'Corrected Serbia contract reference number.',
    'v48-corr-resub'
  );
  assert.equal(resubmitted.status, 'BD_OFFICE_INTAKE');
  assert.equal(resubmitted.isLocked, true);

  // US-SHR-02: Report Versioning (A80 chooses active RELEASED v2; blocks SUPERSEDED v1 & rejects foreign/withdrawn misuse)
  const relProj = await citizenApi.getReleasedReport(token, 'app-ind-2026-001');
  assert.equal(relProj?.status, 'RELEASED');
  assert.equal(relProj?.version, 2);

  await assert.rejects(
    () => citizenApi.getAuthorizedReportView(token, 'rpt-2026-10421-v1'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'STATE_TRANSITION_DENIED'
  );

  const withdrawnValidated = validateReleasedReportProjection(
    {
      reportId: 'rpt-w-1',
      applicationId: 'app-ind-2026-001',
      reportReference: 'OWBD-2026-10421',
      version: 3,
      status: 'WITHDRAWN',
      releasedAt: '2026-12-14T11:00:00.000Z',
      withdrawn: true,
      withdrawalReason: 'Superseded by quality audit',
    },
    'OW_CIT_RPT_002',
    'app-ind-2026-001'
  );
  assert.equal(withdrawnValidated?.withdrawn, true);

  // US-IND-09: Notifications mark read & Profile language update
  const noticesBefore = await citizenApi.listNotifications(token);
  assert.ok(noticesBefore.some((n) => !n.read));
  await citizenApi.markAllNotificationsRead(token);
  const noticesAfter = await citizenApi.listNotifications(token);
  assert.equal(noticesAfter.every((n) => n.read), true);

  const updatedProfile = await citizenApi.updateProfile(token, { preferredLanguage: 'bn' });
  assert.equal(updatedProfile.preferredLanguage, 'bn');
});

test('V4.8 US-COMP-01..03, US-CA-01 & US-SA-01 (Company Roster, Sponsored Intake, PRE_ENROLLMENT & A18/A19 Claim Security)', async () => {
  devSandboxServer.reset();

  // US-CA-01 / US-SA-01: Nabila pre-claim INDIVIDUAL sign-in rejected until claim activation completes
  await assert.rejects(
    () =>
      citizenApi.login({
        identifier: 'nabila.rahman@example.test',
        password: 'dev-synthetic-pass',
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'CONTACT_VERIFICATION_REQUIRED'
  );

  // A18 claim recovery for CLM-2026-9910 + A19 activation -> promotes Nabila to active INDIVIDUAL owner of app-comp-2026-102
  const recoveryResp = await citizenApi.recoverClaimActivation(
    { clientReference: 'CLM-2026-9910', passportNumber: 'E07219482' },
    'v48-ca-rec'
  );
  assert.equal(recoveryResp.accepted, true);

  const claimed = await citizenApi.claimAndActivateCitizen(
    {
      claimCode: 'CLM-2026-9910',
      passportNumber: 'E07219482',
      email: 'nabila.rahman@example.test',
      otpCode: '123456',
    },
    'v48-ca-activate'
  );
  assert.ok(claimed.session);
  assert.equal(claimed.session.user.accountType, 'INDIVIDUAL');
  assert.equal(claimed.session.user.accountActivated, true);
  assert.equal(claimed.claimedApplicationId, 'app-comp-2026-102');

  // Claimed individual now accesses her transferred application while blocking unrelated Company application app-comp-2026-101
  const ownApp = await citizenApi.getApplicationDetail(claimed.session.accessToken, 'app-comp-2026-102');
  assert.equal(ownApp.citizenClaimStatus, 'CLAIMED');

  await assert.rejects(
    () => citizenApi.getApplicationDetail(claimed.session!.accessToken, 'app-comp-2026-101'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // Anti-hijack replay of already-CLAIMED code rejects 409
  await assert.rejects(
    () =>
      citizenApi.claimAndActivateCitizen(
        {
          claimCode: 'CLM-2026-9910',
          passportNumber: 'E07219482',
          email: 'attacker@example.test',
          otpCode: '123456',
        },
        'v48-ca-hijack'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.statusCode === 409
  );
});

test('V4.8 US-SEC-01 & US-SEC-02 (Origin Allowlist, Secret Rejection, Error Sanitization & Release Gate)', () => {
  // Foreign Supabase ref, -candidate, and non-HTTPS rejected
  assert.throws(
    () =>
      assertSafeRemoteRequestOrigin('https://evilotherproject.supabase.co/functions/v1/owbd-api/cases', {
        authRequired: false,
        hasBearerToken: false,
        operationId: 'OW_CIT_APP_001',
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'BACKEND_UNCONFIGURED'
  );
  assert.throws(
    () =>
      assertAllowedProductionApiBaseUrl(
        'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api-candidate',
        'OW_CIT_APP_001'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNAVAILABLE'
  );

  // Error sanitization: raw Error text never escapes into UI messages
  const formatted = formatUserFacingApiError(
    new Error('INTERNAL_SQL_STACKTRACE: pg_hba_conf_rejected'),
    en
  );
  assert.equal(formatted.includes('INTERNAL_SQL_STACKTRACE'), false);
  assert.equal(formatted.includes('pg_hba_conf_rejected'), false);

  // Verify 4 composite null paths (32 standalone + 4 composite = 36/36) & 1 PARTIAL work package (P02-C09)
  const nullPathOps = Object.values(CITIZEN_API_OPERATIONS).filter((o) => o.authoritativePath === null);
  assert.equal(nullPathOps.length, 4);
  assert.equal(getOperationContract('AUTH_CLAIM_AND_ACTIVATE').authoritativePath, '/account/activation/claim');
  assert.equal(getOperationContract('AUTH_CLAIM_RECOVER').authoritativePath, '/account/activation/recover');
  assert.equal(getOperationContract('EVIDENCE_SUBMIT_RESPONSE').authoritativePath, '/me/requests/:requestId/response');
  assert.equal(getOperationContract('CORRECTION_SUBMIT_REOPENED').handoffStatus, 'RECONCILED_FRONTEND_CONTRACT');
  for (const key of ['COMPANY_LIST_ROSTER', 'COMPANY_ADD_ROSTER_CITIZEN'] as const) {
    assert.equal(getOperationContract(key).authoritativePath, '/company/citizens');
  }
  assert.equal(
    CITIZEN_WORK_PACKAGE_MATRIX.filter((wp) => wp.contractReconciliation === 'PARTIAL').length,
    1
  );

  // Release gate refuses certification whenever hosted checks are BLOCKED
  const gate = evaluateB01ReleaseGate({
    localUnitAndSecurity: 'PASS',
    hostedPublicHelpContract: 'BLOCKED',
    hostedProductionApiAvailability: 'BLOCKED',
    hostedManagedAuthFlows: 'BLOCKED',
    hostedSessionRestoreAndLogout: 'BLOCKED',
  });
  assert.equal(gate.completeHostedAcceptanceAllowed, false);
  assert.equal(gate.overallStatus, 'BLOCKED_PENDING_HOSTED_BACKEND');

  const cliOut = execFileSync(
    'npx',
    ['--yes', 'tsx', 'scripts/verify-release-gate.ts', '--offline', '--channel=preview'],
    { cwd: WORKSPACE_ROOT, encoding: 'utf8' }
  );
  assert.match(cliOut, /"certifiedReleasePermitted":\s*false/);
});

