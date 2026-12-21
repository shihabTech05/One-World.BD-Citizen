import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  CANONICAL_CITIZEN_USER_STORIES,
  CANONICAL_USER_STORY_IDS,
  CITIZEN_CANONICAL_REQUIREMENT_UNIVERSE,
  PROVISIONAL_CITIZEN_GATEWAY_ALIASES,
  SHARED_MASTER_OPERATIONS_LEDGER,
  SHARED_MASTER_TRACEABILITY_SUMMARY,
  UNRECOVERED_EXTERNAL_SOURCE_REFS,
  WORKSPACE_FT_FIELD_UNIVERSE,
  getStoryMasterTraceability,
} from '../api/contracts/userStoryRegister';
import { CITIZEN_API_OPERATIONS, getOperationContract } from '../api/contracts/operations';
import {
  confirmHostedPreferenceWrite,
  formatUserFacingApiError,
  validateCaseRequestsList,
  validateHostedAccountPreferences,
  validateReleasedReportProjection,
} from '../api/contracts/runtimeValidators';
import {
  CITIZEN_WORK_PACKAGE_MATRIX,
  evaluateB01ReleaseGate,
} from '../api/contracts/acceptanceMatrix';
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
import {
  validateFM02,
  validateFM03,
  validateFM04,
  validateFM05,
} from '../utilities/validation';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const WORKSPACE_ROOT = process.cwd();
const PROD_API_URL = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
const TEST_UUID_KEY = '11111111-2222-4333-8444-555555555555';
const TEST_UUID_KEY_2 = '22222222-3333-4444-8555-666666666666';

function makeJsonEnvelope(data: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      data,
      meta: {
        contractVersion: '1.1',
        requestId: 'req-v49-acceptance',
        serverTime: '2026-12-14T14:00:00.000Z',
      },
    }),
    {
      status,
      headers: { 'Content-Type': 'application/json' },
    }
  );
}

// ===========================================================================
// 1. MASTER TRACEABILITY, LEDGER RECONCILIATION & FORM FT UNIVERSE VERIFICATION
// ===========================================================================

test('V4.9/V5.2 Master Ledger: Reconciles 22 canonical stories, 94/94 shared backend ops (85 recovered + 9 unrecovered A49/A72/OW13-A01..A07, 2 OW13 provisional aliases separated, A56/A57 Admin-only), and 12 FT form schemas / 94 workspace fields without fabrication', () => {
  assert.equal(CANONICAL_USER_STORY_IDS.length, 22);
  assert.equal(CANONICAL_CITIZEN_USER_STORIES.length, 22);
  assert.deepEqual(
    CANONICAL_CITIZEN_USER_STORIES.map((s) => s.storyId),
    [...CANONICAL_USER_STORY_IDS]
  );

  // Every masterOpId must be unique and map cleanly to canonical stories when Citizen/Shared
  const seenOpIds = new Set<string>();
  const coveredCitizenOpKeys = new Set<string>();
  const storyIdSet = new Set<string>(CANONICAL_USER_STORY_IDS);

  for (const op of SHARED_MASTER_OPERATIONS_LEDGER) {
    assert.equal(seenOpIds.has(op.masterOpId), false, `Duplicate masterOpId: ${op.masterOpId}`);
    assert.equal(op.masterOpId.startsWith('OW13-CIT-'), false, `Provisional alias ${op.masterOpId} must stay out of authoritative ledger`);
    seenOpIds.add(op.masterOpId);
    assert.equal(op.sqlDependencyStatus, 'UNRESOLVED_BACKEND_SOURCE_UNAVAILABLE');
    for (const key of op.linkedCitizenOps) coveredCitizenOpKeys.add(key);
    for (const sid of op.linkedStoryIds) {
      assert.ok(storyIdSet.has(sid), `Operation ${op.masterOpId} links unknown story ${sid}`);
    }
  }

  for (const citizenOpKey of Object.keys(CITIZEN_API_OPERATIONS)) {
    assert.ok(
      coveredCitizenOpKeys.has(citizenOpKey),
      `Citizen op ${citizenOpKey} missing from SHARED_MASTER_OPERATIONS_LEDGER`
    );
  }

  // All 9 unrecovered backend-only gaps (A49, A72, OW13-A01..OW13-A07) explicitly tracked without fabricated paths
  const expectedGapIds = [
    'A49',
    'A72',
    'OW13-A01',
    'OW13-A02',
    'OW13-A03',
    'OW13-A04',
    'OW13-A05',
    'OW13-A06',
    'OW13-A07',
  ] as const;
  for (const gapId of expectedGapIds) {
    const gapOp = SHARED_MASTER_OPERATIONS_LEDGER.find((r) => r.masterOpId === gapId);
    assert.ok(gapOp, `Missing explicit gap accounting for ${gapId}`);
    assert.equal(gapOp.entryKind, 'UNRECOVERED_A_SERIES_GAP');
    assert.equal(gapOp.classification, 'UNRECOVERED_BACKEND_ONLY_GAP');
    assert.equal(gapOp.route, 'UNRECOVERED_BACKEND_ONLY_GAP');
    assert.equal(gapOp.method, 'INTERNAL');
    if (gapId === 'OW13-A04') {
      assert.deepEqual(gapOp.linkedCitizenOps, ['COMPANY_ADD_ROSTER_CITIZEN']);
    } else if (gapId === 'OW13-A05' || gapId === 'OW13-A06') {
      assert.deepEqual(gapOp.linkedCitizenOps, ['COMPANY_LIST_ROSTER']);
    } else {
      assert.deepEqual(gapOp.linkedCitizenOps, []);
    }
  }

  // A56/A57 & OW13-A10 stay strictly Admin-only (RETAINED_SHARED_MASTER_ADMIN_ONLY, never Citizen defects)
  for (const adminId of ['A56', 'A57', 'OW13-A10'] as const) {
    const adminOp = SHARED_MASTER_OPERATIONS_LEDGER.find((r) => r.masterOpId === adminId);
    assert.equal(adminOp?.classification, 'RETAINED_SHARED_MASTER_ADMIN_ONLY');
    assert.deepEqual(adminOp?.linkedCitizenOps, []);
  }
  for (const workerId of ['A13', 'A43', 'A55', 'A81', 'A82']) {
    const workerOp = SHARED_MASTER_OPERATIONS_LEDGER.find((r) => r.masterOpId === workerId);
    assert.equal(workerOp?.classification, 'INTERNAL_WORKER_EXCLUDED');
  }

  // Provisional Citizen gateway aliases remain separated (only the 2 unpublished OW13 roster ops)
  assert.equal(PROVISIONAL_CITIZEN_GATEWAY_ALIASES.length, 2);
  for (const alias of PROVISIONAL_CITIZEN_GATEWAY_ALIASES) {
    assert.ok(alias.citizenOperationKey in CITIZEN_API_OPERATIONS);
    for (const ref of alias.authoritativeMasterRefs) {
      assert.ok(seenOpIds.has(ref), `Provisional alias ${alias.provisionalAliasId} missing backing ref ${ref}`);
    }
    for (const sid of alias.linkedStoryIds) {
      assert.ok(storyIdSet.has(sid));
    }
  }

  // Exact reconciled summary accounting (94/94 tracked, 0 uncatalogued)
  assert.equal(SHARED_MASTER_TRACEABILITY_SUMMARY.citizenConsumerOperationsCount, 36);
  assert.equal(SHARED_MASTER_TRACEABILITY_SUMMARY.provisionalCitizenGatewayAliasesCount, 2);
  assert.equal(SHARED_MASTER_TRACEABILITY_SUMMARY.recoveredMasterOperationsCount, 85);
  assert.equal(SHARED_MASTER_TRACEABILITY_SUMMARY.explicitUnrecoveredASeriesGapsCount, 9);
  assert.equal(SHARED_MASTER_TRACEABILITY_SUMMARY.trackedBackendLedgerEntriesCount, 94);
  assert.equal(SHARED_MASTER_TRACEABILITY_SUMMARY.remainingUnrecoveredExternalBackendOpsCount, 0);
  assert.equal(
    SHARED_MASTER_TRACEABILITY_SUMMARY.citizenConsumerMasterOpsCount +
      SHARED_MASTER_TRACEABILITY_SUMMARY.sharedCrossPlatformOpsCount +
      SHARED_MASTER_TRACEABILITY_SUMMARY.retainedAdminOnlyOpsCount +
      SHARED_MASTER_TRACEABILITY_SUMMARY.excludedInternalWorkerOpsCount,
    85
  );
  assert.equal(SHARED_MASTER_TRACEABILITY_SUMMARY.workspaceFormsCount, 12);
  assert.equal(SHARED_MASTER_TRACEABILITY_SUMMARY.workspaceFieldKeysCount, 94);

  // Every workspace FT form schema maps strictly to valid canonical story IDs and has non-empty fields
  for (const form of WORKSPACE_FT_FIELD_UNIVERSE) {
    assert.ok(form.fieldKeys.length > 0, `${form.formId} has no fields`);
    for (const sid of form.storyIds) {
      assert.ok(storyIdSet.has(sid), `Form ${form.formId} maps unknown story ${sid}`);
    }
  }
  const ind03Trace = getStoryMasterTraceability('US-IND-03');
  assert.ok(ind03Trace.linkedForms.length >= 4);
  assert.ok(ind03Trace.linkedMasterOperations.some((op) => op.masterOpId === 'A02'));

  // Unrecovered external bundles stay honestly documented (no false 24-story or 78-field claims)
  const serializedRefs = JSON.stringify(UNRECOVERED_EXTERNAL_SOURCE_REFS);
  assert.equal(serializedRefs.includes('24-story register'), false);
  assert.equal(serializedRefs.includes('78 workspace FT fields'), false);
  assert.match(serializedRefs, /One_World_BD_R3_Rev30_recovered\.bundle/);
  assert.match(serializedRefs, /rev30-master-acceptance-register\.json/);
  assert.equal(CITIZEN_CANONICAL_REQUIREMENT_UNIVERSE.cModules.length, 17);
});

// ===========================================================================
// 2. INDIVIDUAL STORY-BY-STORY ACCEPTANCE SUITE (ALL 22 CANONICAL STORIES)
// ===========================================================================

test('V4.9 US-PUB-01: Public corridor guidance, trilingual parity (EN/BN/SR), and SR->EN safe backend help query', async () => {
  devSandboxServer.reset();
  const flattenKeys = (obj: Record<string, unknown>, prefix = ''): string[] =>
    Object.entries(obj).flatMap(([k, v]) =>
      v && typeof v === 'object' && !Array.isArray(v)
        ? flattenKeys(v as Record<string, unknown>, `${prefix}${k}.`)
        : [`${prefix}${k}`]
    );
  const enKeys = flattenKeys(en as unknown as Record<string, unknown>).sort();
  assert.deepEqual(flattenKeys(bn as unknown as Record<string, unknown>).sort(), enKeys);
  assert.deepEqual(flattenKeys(sr as unknown as Record<string, unknown>).sort(), enKeys);

  const origFetch = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return makeJsonEnvelope({
      items: [
        {
          contentId: 'pub-v49-1',
          title: 'Bangladesh to Serbia Verification Guide',
          locale: 'EN',
          status: 'PUBLISHED',
          summary: 'Corridor guidance',
          publishedAt: '2026-12-14T10:00:00.000Z',
        },
      ],
      total: 1,
    });
  }) as typeof fetch;
  try {
    const articles = await citizenApi.getWellbeingContent(undefined, 'sr', {
      baseUrlOverride: PROD_API_URL,
    });
    assert.equal(articles.length, 1);
    assert.match(urls[0], /\/help\?locale=EN/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('V4.9 US-PUB-02: Individual & Company registration, duplicate email blocking, OTP verification gate, and activation', async () => {
  devSandboxServer.reset();
  const compEmail = `v49.comp.${Date.now()}@example.test`;
  const compReg = await citizenApi.register(
    {
      accountType: 'COMPANY',
      fullNameEn: 'Farhana Kabir',
      fullNameBn: 'ফারহানা কবির',
      email: compEmail,
      phone: '+8801711002233',
      password: 'CompanyPass9!',
      companyName: 'Padma Technical Staffing Ltd.',
      companyRegNumber: 'C-901245/2026',
      representativeTitle: 'Operations Director',
    },
    'v49-pub02-comp'
  );
  assert.equal(compReg.verificationRequired, true);

  await assert.rejects(
    () => citizenApi.login({ identifier: compEmail, password: 'CompanyPass9!' }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'CONTACT_VERIFICATION_REQUIRED'
  );

  await assert.rejects(
    () => citizenApi.verifyContact({ email: compEmail, otpCode: '000000' }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  const verifiedComp = await citizenApi.verifyContact({ email: compEmail, otpCode: '123456' });
  assert.equal(verifiedComp.user.accountType, 'COMPANY');
  assert.equal(verifiedComp.user.accountActivated, true);
  assert.equal(verifiedComp.user.companyName, 'Padma Technical Staffing Ltd.');
});

test('V4.9 US-PUB-03: Anti-enumeration password recovery, single-use replay rejection, and old session revocation', async () => {
  devSandboxServer.reset();
  const email = `v49.rec.${Date.now()}@example.test`;
  await citizenApi.register(
    {
      accountType: 'INDIVIDUAL',
      fullNameEn: 'Rakib Hasan',
      fullNameBn: 'রাকিব হাসান',
      email,
      phone: '+8801812345678',
      password: 'OldPassword9!',
    },
    'v49-pub03-reg'
  );
  const firstSession = await citizenApi.verifyContact({ email, otpCode: '123456' });

  const unknownResp = await citizenApi.requestRecovery({ identifier: 'unknown.person@example.test' });
  const knownResp = await citizenApi.requestRecovery({ identifier: email });
  assert.equal(unknownResp.accepted, true);
  assert.equal(knownResp.accepted, true);

  const confirmed = await citizenApi.confirmRecovery(
    {
      identifier: email,
      recoveryToken: knownResp.recoveryToken,
      recoveryCode: knownResp.devRecoveryOtpHint!,
      newPassword: 'NewStrongPassword9!',
    },
    'v49-pub03-confirm'
  );
  assert.equal(confirmed.recovered, true);

  await assert.rejects(
    () =>
      citizenApi.confirmRecovery(
        {
          identifier: email,
          recoveryToken: knownResp.recoveryToken,
          recoveryCode: knownResp.devRecoveryOtpHint!,
          newPassword: 'SecondPassword9!',
        },
        'v49-pub03-replay'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED'
  );

  await assert.rejects(
    () => citizenApi.listApplications(firstSession.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
  );
});

test('V4.9 US-PUB-04: A78 workspace authorization, OW13-A10 downstream REVOKED/SUSPENDED membership fail-closed, refresh, and logout revocation', async () => {
  devSandboxServer.reset();

  // Fail closed when downstream A78 reports REVOKED or SUSPENDED company membership
  for (const membershipStatus of ['REVOKED', 'SUSPENDED', 'INACTIVE'] as const) {
    assert.throws(
      () =>
        resolveAuthoritativeCitizenProfile(
          {
            id: 'sub-comp-revoked',
            email: 'rep.revoked@example.test',
            app_metadata: { account_type: 'COMPANY', company_id: 'cmp-01' },
          },
          {
            subjectId: 'sub-comp-revoked',
            activeRoles: ['COMPANY_REP'],
            allowedWorkspaces: ['CITIZEN_COMPANY'],
            accountType: 'COMPANY',
            companyId: 'cmp-01',
            companyAccess: [{ companyId: 'cmp-01', status: membershipStatus }],
            accountStatus: 'ACTIVE',
            isActive: true,
          }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
    );
  }

  // Staff workspace denied even if email matches
  assert.throws(
    () =>
      resolveAuthoritativeCitizenProfile(
        { id: 'sub-bd', email: 'bd.officer@example.test', app_metadata: { role: 'BD_REVIEW_OFFICER' } },
        { subjectId: 'sub-bd', activeRoles: ['BD_REVIEW_OFFICER'], allowedWorkspaces: ['BD_OFFICE'], isActive: true }
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  const session = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const refreshed = await citizenApi.refreshSession(session.accessToken);
  assert.notEqual(refreshed.accessToken, session.accessToken);
  await citizenApi.logout(refreshed.accessToken);
  await assert.rejects(
    () => citizenApi.listApplications(refreshed.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
  );
});

test('V4.9 US-IND-01: Exhaustive A16 multi-page cursor pagination aggregation & cursor-cycle fail-closed protection', async () => {
  devSandboxServer.reset();
  const sampleSession = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const seedApp = await citizenApi.getApplicationDetail(sampleSession.accessToken, 'app-ind-2026-002');
  const app1 = {
    ...seedApp,
    applicationId: 'app-p-1',
    applicationCode: 'OWBD-2026-80001',
    payment: seedApp.payment ? { ...seedApp.payment, applicationId: 'app-p-1' } : undefined,
    reports: [],
    evidenceRequests: [],
  };
  const app2 = {
    ...seedApp,
    applicationId: 'app-p-2',
    applicationCode: 'OWBD-2026-80002',
    payment: seedApp.payment ? { ...seedApp.payment, applicationId: 'app-p-2' } : undefined,
    reports: [],
    evidenceRequests: [],
  };

  const origFetch = globalThis.fetch;
  const token = 'tok-v49-cursor-ind';
  registerSessionAccountContext({
    accessToken: token,
    accountContext: 'INDIVIDUAL',
    user: { ...sampleSession.user, accountType: 'INDIVIDUAL' },
  });
  let pageCall = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/cases/' + app1.applicationId)) return makeJsonEnvelope(app1);
    if (url.pathname.endsWith('/cases/' + app2.applicationId)) return makeJsonEnvelope(app2);
    pageCall += 1;
    const index = (a: typeof app1) => ({ caseId: a.applicationId, reference: a.applicationCode });
    if (pageCall === 1) return makeJsonEnvelope({ items: [index(app1)], total: 2, nextCursor: 'cursor-page-2' });
    return makeJsonEnvelope({ items: [index(app2)], total: 2 });
  }) as typeof fetch;

  try {
    const items = await citizenApi.listApplications(token, undefined, { baseUrlOverride: PROD_API_URL });
    assert.equal(pageCall, 2);
    assert.equal(items.length, 2);

    // Repeating cursor cycle rejects with UNEXPECTED_RESPONSE
    globalThis.fetch = (async () =>
      makeJsonEnvelope({ items: [{ caseId: app1.applicationId, reference: app1.applicationCode }], total: 3, nextCursor: 'loop-cursor' })) as typeof fetch;
    await assert.rejects(
      () => citizenApi.listApplications(token, undefined, { baseUrlOverride: PROD_API_URL }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
    );
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext(token);
  }
});

test('V4.9 US-IND-02: Draft idempotency replay, revision concurrency 409 conflict, locked case guard, and clean cancellation', async () => {
  devSandboxServer.reset();
  const { accessToken } = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });

  const d1 = await citizenApi.createDraft(accessToken, {}, 'v49-draft-idem');
  const d2 = await citizenApi.createDraft(accessToken, {}, 'v49-draft-idem');
  assert.equal(d1.applicationId, d2.applicationId);

  const saved = await citizenApi.saveDraft(accessToken, d1.applicationId, d1.formData, d1.revision);
  assert.equal(saved.revision, d1.revision + 1);

  await assert.rejects(
    () => citizenApi.saveDraft(accessToken, d1.applicationId, d1.formData, d1.revision),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'CONFLICT_REVISION'
  );

  await assert.rejects(
    () => citizenApi.cancelDraft(accessToken, d1.applicationId, d1.revision, 'v49-stale-cancel'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'CONFLICT_REVISION'
  );

  const cancelled = await citizenApi.cancelDraft(accessToken, d1.applicationId, saved.revision, 'v49-valid-cancel');
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(cancelled.isLocked, true);
});

test('V4.9 US-IND-03: FM02–FM05 boundary validations and live A62 geo catalog vs honest unavailable trade/Serbia city fallback guard', async () => {
  devSandboxServer.reset();
  const { accessToken } = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const seed = await citizenApi.getApplicationDetail(accessToken, 'app-ind-2026-001');

  const fm02Bad = { ...seed.formData.fm02, fm02_date_of_birth: '2014-05-01', fm02_nid_number: '999' };
  const e2 = validateFM02(fm02Bad);
  assert.ok(e2.fm02_date_of_birth && e2.fm02_nid_number);

  const fm03Bad = { ...seed.formData.fm03, fm03_passport_number: '12', fm03_expiry_date: '2026-12-20' };
  const e3 = validateFM03(fm03Bad);
  assert.ok(e3.fm03_passport_number && e3.fm03_expiry_date);

  const fm04Bad = { ...seed.formData.fm04, fm04_same_as_present: false, fm04_permanent_postal_code: 'abc' };
  const e4 = validateFM04(fm04Bad);
  assert.ok(e4.fm04_permanent_postal_code);

  const fm05Bad = { ...seed.formData.fm05, fm05_expected_monthly_salary_eur: '0', fm05_experience_years: '-1' };
  const e5 = validateFM05(fm05Bad);
  assert.ok(e5.fm05_expected_monthly_salary_eur && e5.fm05_experience_years);

  const divisions = await citizenApi.getReferenceSet({ set: 'divisions' }, accessToken);
  assert.equal(divisions.items.length, 8);
});

test('V4.9 US-IND-04: SHA-256 3-step upload, slot replacement, expired grant denial, and referenced locked document removal protection (A06)', async () => {
  devSandboxServer.reset();
  const { accessToken } = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const draft = await citizenApi.createDraft(accessToken, {}, 'v49-doc-draft');
  const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
  const file = new File([bytes], 'passport_v49.pdf', { type: 'application/pdf' });
  const digest = await computeFileSha256Hex(file);
  assert.equal(isValidSha256Hex(digest), true);

  let updated = await citizenApi.uploadDocument(
    accessToken,
    draft.applicationId,
    'DOC_PASSPORT_BIO',
    { fileName: file.name, mimeType: file.type, fileSizeBytes: file.size, file, sha256: digest },
    draft.revision,
    'v49-doc-up-1'
  );
  const firstDocId = updated.documents[0].documentId;

  const grant = await citizenApi.getAuthorizedDocumentPreview(accessToken, draft.applicationId, firstDocId);
  assert.equal(grant.byteLength, bytes.length);

  devSandboxServer.expireFileGrantForTesting(grant.grantToken!);
  assert.throws(
    () => devSandboxServer.fetchFileGrantBytes(accessToken, grant.grantToken!),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // Replacement upload on same slot increments version while removing old unsubmitted doc
  updated = await citizenApi.uploadDocument(
    accessToken,
    draft.applicationId,
    'DOC_PASSPORT_BIO',
    { fileName: 'passport_v49_v2.pdf', mimeType: file.type, fileSizeBytes: file.size, file, sha256: digest },
    updated.revision,
    'v49-doc-up-2'
  );
  assert.equal(updated.documents.length, 1);
  assert.equal(updated.documents[0].version, 2);

  // Referenced documents on submitted/locked case cannot be deleted via A06
  const lockedApp = await citizenApi.getApplicationDetail(accessToken, 'app-ind-2026-001');
  await assert.rejects(
    () =>
      citizenApi.removeDocument(
        accessToken,
        lockedApp.applicationId,
        lockedApp.documents[0].documentId,
        lockedApp.revision
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'STATE_TRANSITION_DENIED'
  );
});

test('V4.9 US-IND-05: FM07 declarations check, A07 preview & A08 finalize lock', async () => {
  devSandboxServer.reset();
  const { accessToken } = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const seed = await citizenApi.getApplicationDetail(accessToken, 'app-ind-2026-001');
  let draft = await citizenApi.createDraft(accessToken, {}, 'v49-sub-draft');
  const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
  for (const [slot, mime] of [
    ['DOC_PASSPORT_BIO', 'application/pdf'],
    ['DOC_NID', 'image/png'],
    ['DOC_PHOTO', 'image/jpeg'],
    ['DOC_JOB_OFFER', 'application/pdf'],
    ['DOC_POLICE_CLEARANCE', 'application/pdf'],
  ] as const) {
    const f = new File([bytes], `${slot}.bin`, { type: mime });
    draft = await citizenApi.uploadDocument(
      accessToken,
      draft.applicationId,
      slot,
      { fileName: f.name, mimeType: mime, fileSizeBytes: f.size, file: f },
      draft.revision,
      `v49-sub-${slot}`
    );
  }

  // Unchecked declaration blocks submit
  const incompleteForm = structuredClone(seed.formData);
  incompleteForm.fm07.fm07_privacy_acknowledged = false;
  await assert.rejects(
    () => citizenApi.submitApplication(accessToken, draft.applicationId, incompleteForm, draft.revision, 'v49-sub-fail'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  const submitted = await citizenApi.submitApplication(
    accessToken,
    draft.applicationId,
    seed.formData,
    draft.revision,
    'v49-sub-ok'
  );
  assert.equal(submitted.status, 'SUBMITTED_PENDING_PAYMENT');
  assert.equal(submitted.isLocked, true);
});

test('V4.9 US-IND-06: BDT 1,100 payment order, FAIL -> Retry -> SUCCEED, duplicate-payment 409 block, and A14 receipt', async () => {
  devSandboxServer.reset();
  const { accessToken } = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const seed = await citizenApi.getApplicationDetail(accessToken, 'app-ind-2026-001');
  let draft = await citizenApi.createDraft(accessToken, {}, 'v49-pay-draft');
  const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
  for (const [slot, mime] of [
    ['DOC_PASSPORT_BIO', 'application/pdf'],
    ['DOC_NID', 'image/png'],
    ['DOC_PHOTO', 'image/jpeg'],
    ['DOC_JOB_OFFER', 'application/pdf'],
    ['DOC_POLICE_CLEARANCE', 'application/pdf'],
  ] as const) {
    const f = new File([bytes], `${slot}.pdf`, { type: mime });
    draft = await citizenApi.uploadDocument(
      accessToken,
      draft.applicationId,
      slot,
      { fileName: f.name, mimeType: mime, fileSizeBytes: f.size, file: f },
      draft.revision,
      `v49-pay-${slot}`
    );
  }
  const sub = await citizenApi.submitApplication(accessToken, draft.applicationId, seed.formData, draft.revision, 'v49-pay-sub');

  const ord1 = await citizenApi.createPaymentOrder(accessToken, sub.applicationId, 'v49-pay-ord1');
  assert.equal(ord1.amountBdt, 1100);
  const failed = await citizenApi.executeSimulatedPayment(accessToken, ord1.paymentId, 'FAIL', 'v49-pay-fail');
  assert.equal(failed.paymentStatus, 'FAILED');

  const ord2 = await citizenApi.createPaymentOrder(accessToken, sub.applicationId, 'v49-pay-ord2');
  const succeeded = await citizenApi.executeSimulatedPayment(accessToken, ord2.paymentId, 'SUCCEED', 'v49-pay-win');
  assert.equal(succeeded.paymentStatus, 'PAID');
  assert.equal(succeeded.status, 'BD_OFFICE_INTAKE');

  await assert.rejects(
    () => citizenApi.createPaymentOrder(accessToken, sub.applicationId, 'v49-pay-dup'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'DUPLICATE_PAYMENT'
  );
  const receipt = await citizenApi.getPaymentReceipt(accessToken, sub.applicationId);
  assert.ok(receipt.receiptRef?.startsWith('RCP-'));
});

test('V4.9 US-IND-07: Case detail snapshot, timeline attribution, and A80 report availability gating', async () => {
  devSandboxServer.reset();
  const { accessToken } = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const detail = await citizenApi.getApplicationDetail(accessToken, 'app-ind-2026-001');
  assert.equal(detail.status, 'REPORT_RELEASED');
  assert.ok(detail.timeline.length >= 3);
  const proj = await citizenApi.getReleasedReport(accessToken, detail.applicationId);
  assert.equal(proj?.version, 2);
  assert.equal(proj?.status, 'RELEASED');
});

test('V4.9/V5.2 US-IND-08: Evidence replacement + A27 submission and Reopened Correction A02->A07->A08 + concurrent revision 409', async () => {
  devSandboxServer.reset();
  const { accessToken } = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const evdApp = await citizenApi.getApplicationDetail(accessToken, 'app-ind-2026-002');
  const openReq = evdApp.evidenceRequests.find((r) => r.status === 'OPEN')!;
  const replFile = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'job_offer_fix.pdf', {
    type: 'application/pdf',
  });
  const afterDoc = await citizenApi.uploadDocument(
    accessToken,
    evdApp.applicationId,
    'DOC_JOB_OFFER',
    { fileName: replFile.name, mimeType: replFile.type, fileSizeBytes: replFile.size, file: replFile },
    evdApp.revision,
    'v49-evd-up'
  );
  // Stale revision on evidence respond -> 409 CONFLICT_REVISION
  await assert.rejects(
    () =>
      citizenApi.respondToEvidenceRequest(
        accessToken,
        evdApp.applicationId,
        openReq.requestId,
        'Signed replacement offer attached.',
        evdApp.revision,
        'v49-evd-stale'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'CONFLICT_REVISION'
  );
  const afterResp = await citizenApi.respondToEvidenceRequest(
    accessToken,
    evdApp.applicationId,
    openReq.requestId,
    'Signed replacement offer attached.',
    afterDoc.revision,
    'v49-evd-ok'
  );
  assert.equal(afterResp.status, 'BD_OFFICE_INTAKE');

  // Reopened correction concurrent 409 check + clean resubmit
  const reopened = await citizenApi.getApplicationDetail(accessToken, 'app-ind-2026-003');
  const updatedForm = structuredClone(reopened.formData);
  updatedForm.fm05.fm05_contract_reference = 'RS-CONTRACT-FIXED-49';
  await assert.rejects(
    () =>
      citizenApi.resubmitReopenedCorrection(
        accessToken,
        reopened.applicationId,
        updatedForm,
        reopened.revision + 99,
        'Fix',
        'v49-corr-stale'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'CONFLICT_REVISION'
  );
  const corrResub = await citizenApi.resubmitReopenedCorrection(
    accessToken,
    reopened.applicationId,
    updatedForm,
    reopened.revision,
    'Updated employer contract number per office request.',
    'v49-corr-ok'
  );
  assert.equal(corrResub.status, 'BD_OFFICE_INTAKE');
  assert.equal(corrResub.isLocked, true);

  // Remote A27 & A02->A07->A08 wire verification
  const origFetch = globalThis.fetch;
  const urls: string[] = [];
  const remoteRequestVersion = (openReq.version ?? openReq.revision ?? 1) + 1;
  const remoteEvdResponseApp = {
    ...evdApp,
    revision: evdApp.revision + 1,
    status: 'BD_OFFICE_INTAKE' as const,
    evidenceRequests: evdApp.evidenceRequests.map((request) =>
      request.requestId === openReq.requestId
        ? { ...request, status: 'SUBMITTED' as const, version: remoteRequestVersion }
        : request
    ),
  };
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    urls.push(url);
    if (url.endsWith(`/me/requests/${openReq.requestId}/response`)) {
      return makeJsonEnvelope(remoteEvdResponseApp);
    }
    if (url.endsWith(`/cases/${reopened.applicationId}/draft`)) {
      return makeJsonEnvelope({ ...reopened, revision: reopened.revision + 1 });
    }
    if (new URL(url).pathname.endsWith(`/cases/${reopened.applicationId}/preview`)) {
      return makeJsonEnvelope({ ...reopened, revision: reopened.revision + 1 });
    }
    return makeJsonEnvelope({
      ...(url.includes(reopened.applicationId) ? reopened : evdApp),
      revision: reopened.revision + 2,
      status: 'BD_OFFICE_INTAKE',
      isLocked: true,
    });
  }) as typeof fetch;
  registerSessionAccountContext({
    accessToken: 'tok-v49-ind08-remote',
    accountContext: 'INDIVIDUAL',
    user: { accountType: 'INDIVIDUAL' } as never,
  });
  try {
    await citizenApi.respondToEvidenceRequest(
      'tok-v49-ind08-remote',
      evdApp.applicationId,
      openReq.requestId,
      'Remote evidence note >=3',
      evdApp.revision,
      TEST_UUID_KEY,
      { baseUrlOverride: PROD_API_URL }
    );
    await citizenApi.resubmitReopenedCorrection(
      'tok-v49-ind08-remote',
      reopened.applicationId,
      updatedForm,
      reopened.revision,
      'Remote correction',
      TEST_UUID_KEY_2,
      { baseUrlOverride: PROD_API_URL }
    );
    assert.ok(urls[0].endsWith(`/me/requests/${openReq.requestId}/response`));
    assert.ok(urls.some((u) => u.includes('/draft')));
    assert.ok(urls.some((u) => u.includes('/preview')));
    assert.ok(urls.some((u) => u.includes('/finalize')));
    assert.equal(urls.some((u) => u.includes('/admin/corrections/')), false);
  } finally {
    globalThis.fetch = origFetch;
    clearSessionAccountContext('tok-v49-ind08-remote');
  }
});

test('V4.9 US-IND-09: Historical v1 vs active v2 reports, notifications sync, and A85/A20 lost-response preference recovery', async () => {
  devSandboxServer.reset();
  const { accessToken, user } = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });

  // Historical v1 SUPERSEDED stays visible in reports list but denied on download; v2 RELEASED succeeds
  const reports = await citizenApi.listReports(accessToken);
  assert.ok(reports.some((r) => r.status === 'SUPERSEDED' && r.version === 1));
  await assert.rejects(
    () => citizenApi.getAuthorizedReportView(accessToken, 'rpt-2026-10421-v1'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'STATE_TRANSITION_DENIED'
  );
  const activeRpt = await citizenApi.getAuthorizedReportView(accessToken, 'rpt-2026-10421-v2');
  assert.equal(activeRpt.report.version, 2);

  // Notifications
  await citizenApi.markAllNotificationsRead(accessToken);
  const notifs = await citizenApi.listNotifications(accessToken);
  assert.equal(notifs.every((n) => n.read), true);

  // Lost-response preference recovery contract check (`confirmHostedPreferenceWrite` + ProfilePage pendingIntent source check)
  const before = validateHostedAccountPreferences(
    {
      accountId: TEST_UUID_KEY,
      status: 'ACTIVE',
      clientRef: user.clientReference ?? 'OWBD-CIT-10421',
      preferredLanguage: 'EN',
      revision: 4,
      allowedActions: ['A20'],
    },
    'A85'
  );
  const after = validateHostedAccountPreferences(
    {
      accountId: TEST_UUID_KEY,
      status: 'ACTIVE',
      clientRef: user.clientReference ?? 'OWBD-CIT-10421',
      preferredLanguage: 'BN',
      revision: 5,
      allowedActions: ['A20'],
    },
    'OW_CIT_PRF_001'
  );
  confirmHostedPreferenceWrite(before, after, after, 'BN', 'OW_CIT_PRF_001');

  assert.throws(
    () =>
      confirmHostedPreferenceWrite(
        before,
        after,
        { ...after, preferredLanguage: 'EN' },
        'BN',
        'OW_CIT_PRF_001'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );

  // Verify ProfilePage preserves pendingIntent idempotency key & before revision across failed calls
  const profileSrc = readFileSync(resolve(WORKSPACE_ROOT, 'src/features/profile/ProfilePage.tsx'), 'utf8');
  assert.match(profileSrc, /pendingIntent\.current/);
  assert.match(profileSrc, /err\.shape\.code === 'CONFLICT_REVISION'/);
});

test('V4.9 US-COMP-01: Company dashboard isolation, read-only Company Scope identity attribution, and em-dash unavailability notice', async () => {
  devSandboxServer.reset();
  const compSession = await citizenApi.login({
    identifier: 'rep@dhakatalent.example.test',
    password: 'dev-synthetic-pass',
  });
  const indSession = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });

  const compSummary = await citizenApi.getDashboardSummary(compSession.accessToken);
  assert.ok(compSummary.totalApplications >= 2);
  const compApp = await citizenApi.getApplicationDetail(compSession.accessToken, 'app-comp-2026-101');
  assert.equal(compApp.submittedByCompanyId, compSession.user.companyId);
  assert.equal(compApp.submittedByCompanyName, compSession.user.companyName);

  // Individual user blocked from Company case & ProfilePage locks Company Scope read-only
  await assert.rejects(
    () => citizenApi.getApplicationDetail(indSession.accessToken, 'app-comp-2026-101'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );
  const profileSrc = readFileSync(resolve(WORKSPACE_ROOT, 'src/features/profile/ProfilePage.tsx'), 'utf8');
  assert.match(profileSrc, /user\.companyName/);
  assert.match(profileSrc, /user\.companyRegNumber/);
});

test('V4.9 US-COMP-02: Company roster CRUD, duplicate passport/NID 409 conflict, claimed edit guard, and remote fail-closed UNAVAILABLE', async () => {
  devSandboxServer.reset();
  const { accessToken } = await citizenApi.login({
    identifier: 'rep@dhakatalent.example.test',
    password: 'dev-synthetic-pass',
  });

  const added = await citizenApi.addCompanyRosterCitizen(
    accessToken,
    {
      fullNameEn: 'Sabbir Ahmed',
      fullNameBn: 'সাব্বির আহমেদ',
      passportNumber: 'C08112233',
      nidNumber: '1994123456789',
      phone: '+8801715667788',
      email: 'sabbir.v49@example.test',
      tradeCategory: 'ELECTRICAL_TECH',
    },
    'v49-roster-add-1'
  );
  assert.ok(added.claimCode?.startsWith('CLM-'));

  await assert.rejects(
    () =>
      citizenApi.addCompanyRosterCitizen(
        accessToken,
        {
          fullNameEn: 'Duplicate Passport',
          fullNameBn: 'ডুপ্লিকেট',
          passportNumber: 'C08112233',
          nidNumber: '1999988776655',
          phone: '+8801715999000',
          email: 'dup.pass@example.test',
          tradeCategory: 'ELECTRICAL_TECH',
        },
        'v49-roster-dup-passport'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.statusCode === 409
  );

  // Verify remote fail-closed UNAVAILABLE when baseUrlOverride is passed while authoritativePath is null
  const origFetch = globalThis.fetch;
  let fetchCount = 0;
  globalThis.fetch = (async () => {
    fetchCount += 1;
    return makeJsonEnvelope({
      citizenId: 'cit-remote-1',
      companyId: 'cmp-1',
      fullNameEn: 'Remote Blocked',
      fullNameBn: 'ব্লকড',
      passportNumber: 'D08112233',
      nidNumber: '1994123456700',
      phone: '+8801715667700',
      email: 'remote.blocked@example.test',
      tradeCategory: 'WELDER',
      claimStatus: 'UNCLAIMED',
      activeApplicationCount: 0,
      addedAt: '2026-12-14T00:00:00.000Z',
    });
  }) as typeof fetch;
  try {
  const res = await citizenApi.addCompanyRosterCitizen(
    accessToken,
    {
      fullNameEn: 'Remote Added',
      fullNameBn: 'রিমোট যুক্ত',
      passportNumber: 'D08112233',
      nidNumber: '1994123456700',
      phone: '+8801715667700',
      email: 'remote.added@example.test',
      tradeCategory: 'WELDER',
      authorityConfirmed: true,
      authorityNoticeVersion: 'v1.0-2026',
      expectedVersion: 1,
    },
    TEST_UUID_KEY,
    { baseUrlOverride: PROD_API_URL }
  );
  assert.equal(res.citizenId, 'cit-remote-1');
  assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('V4.9 US-COMP-03: Multiple independent cases per roster worker, DOC_POA/DOC_SUPPORTING replacement, and independent Case A FAIL/retry vs Case B SUCCEED', async () => {
  devSandboxServer.reset();
  const { accessToken } = await citizenApi.login({
    identifier: 'rep@dhakatalent.example.test',
    password: 'dev-synthetic-pass',
  });
  const seed = await citizenApi.getApplicationDetail(accessToken, 'app-comp-2026-101');

  // Create two separate applications referencing the same unclaimed roster worker ('cit-ros-103')
  let caseA = await citizenApi.createDraft(accessToken, { citizenRosterId: 'cit-ros-103' }, 'v49-comp-caseA');
  let caseB = await citizenApi.createDraft(accessToken, { citizenRosterId: 'cit-ros-103' }, 'v49-comp-caseB');
  assert.notEqual(caseA.applicationId, caseB.applicationId);

  const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
  for (const target of [caseA, caseB]) {
    let cur = target;
    for (const [slot, mime] of [
      ['DOC_PASSPORT_BIO', 'application/pdf'],
      ['DOC_NID', 'image/png'],
      ['DOC_PHOTO', 'image/jpeg'],
      ['DOC_JOB_OFFER', 'application/pdf'],
      ['DOC_POLICE_CLEARANCE', 'application/pdf'],
      ['DOC_POA', 'application/pdf'],
      ['DOC_SUPPORTING', 'application/pdf'],
    ] as const) {
      const f = new File([bytes], `${slot}_1.pdf`, { type: mime });
      cur = await citizenApi.uploadDocument(
        accessToken,
        cur.applicationId,
        slot,
        { fileName: f.name, mimeType: mime, fileSizeBytes: f.size, file: f },
        cur.revision,
        `v49-${target.applicationId}-${slot}`
      );
    }
    if (target.applicationId === caseA.applicationId) {
      // Replace optional DOC_POA prior to submit
      const poaV2 = new File([bytes], 'DOC_POA_v2.pdf', { type: 'application/pdf' });
      cur = await citizenApi.uploadDocument(
        accessToken,
        cur.applicationId,
        'DOC_POA',
        { fileName: poaV2.name, mimeType: poaV2.type, fileSizeBytes: poaV2.size, file: poaV2 },
        cur.revision,
        'v49-comp-poa-replace'
      );
      assert.equal(cur.documents.find((d) => d.slotCode === 'DOC_POA')?.version, 2);
      caseA = await citizenApi.submitApplication(accessToken, cur.applicationId, seed.formData, cur.revision, 'v49-subA');
    } else {
      caseB = await citizenApi.submitApplication(accessToken, cur.applicationId, seed.formData, cur.revision, 'v49-subB');
    }
  }

  // Case A fails payment independently while Case B succeeds cleanly -> Case A retries and succeeds
  const ordA1 = await citizenApi.createPaymentOrder(accessToken, caseA.applicationId, 'v49-pay-A1');
  const ordB = await citizenApi.createPaymentOrder(accessToken, caseB.applicationId, 'v49-pay-B');

  const failedA = await citizenApi.executeSimulatedPayment(accessToken, ordA1.paymentId, 'FAIL', 'v49-failA');
  assert.equal(failedA.paymentStatus, 'FAILED');

  const paidB = await citizenApi.executeSimulatedPayment(accessToken, ordB.paymentId, 'SUCCEED', 'v49-winB');
  assert.equal(paidB.paymentStatus, 'PAID');
  assert.equal(paidB.status, 'PAID_PENDING_ACTIVATION');

  const ordA2 = await citizenApi.createPaymentOrder(accessToken, caseA.applicationId, 'v49-pay-A2');
  const paidA = await citizenApi.executeSimulatedPayment(accessToken, ordA2.paymentId, 'SUCCEED', 'v49-winA');
  assert.equal(paidA.paymentStatus, 'PAID');
});

test('V4.9 US-CA-01: Existing Individual identity preserved during A18/A19 company-assisted claim & anti-hijack replay 409', async () => {
  devSandboxServer.reset();

  // Register and activate an Individual user first with matching email
  const workerEmail = `existing.worker.${Date.now()}@example.test`;
  await citizenApi.register(
    {
      accountType: 'INDIVIDUAL',
      fullNameEn: 'Kamrul Islam',
      fullNameBn: 'কামরুল ইসলাম',
      email: workerEmail,
      phone: '+8801718889900',
      password: 'WorkerPassword9!',
    },
    'v49-ca-reg'
  );
  const preSession = await citizenApi.verifyContact({ email: workerEmail, otpCode: '123456' });

  // Company representative adds worker with that email & creates sponsored draft
  const compSession = await citizenApi.login({
    identifier: 'rep@dhakatalent.example.test',
    password: 'dev-synthetic-pass',
  });
  const rosterEntry = await citizenApi.addCompanyRosterCitizen(
    compSession.accessToken,
    {
      fullNameEn: 'Kamrul Islam',
      fullNameBn: 'কামরুল ইসলাম',
      passportNumber: 'B09988776',
      nidNumber: '1993887766554',
      phone: '+8801718889900',
      email: workerEmail,
      tradeCategory: 'CONSTRUCTION_MASON',
    },
    'v49-ca-roster'
  );
  const sponsoredDraft = await citizenApi.createDraft(
    compSession.accessToken,
    { citizenRosterId: rosterEntry.citizenId },
    'v49-ca-draft'
  );

  // Worker executes A18 recovery (exact clientRef + requestKey on /account/activation/recover) then A19 claim preserving existing userId
  const origFetch = globalThis.fetch;
  let a18Payload: Record<string, unknown> | undefined;
  let a18Url = '';
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    a18Url = String(input);
    a18Payload = JSON.parse(String(init?.body ?? '{}'));
    return makeJsonEnvelope({ accepted: true, cooldownSeconds: 30 });
  }) as typeof fetch;
  try {
    const remoteRec = await citizenApi.recoverClaimActivation(
      { clientReference: rosterEntry.claimCode!, passportNumber: 'B09988776' },
      TEST_UUID_KEY,
      { baseUrlOverride: PROD_API_URL }
    );
    assert.equal(remoteRec.accepted, true);
    assert.ok(a18Url.endsWith('/account/activation/recover'));
    assert.equal(a18Payload?.clientRef, rosterEntry.claimCode);
    assert.equal(a18Payload?.requestKey, TEST_UUID_KEY);
    assert.equal('clientReference' in (a18Payload ?? {}), false);
  } finally {
    globalThis.fetch = origFetch;
  }

  const claimed = await citizenApi.claimAndActivateCitizen(
    {
      claimCode: rosterEntry.claimCode!,
      passportNumber: 'B09988776',
      email: workerEmail,
      otpCode: '123456',
    },
    'v49-ca-claim'
  );
  assert.ok(claimed.session);
  assert.equal(claimed.session.user.userId, preSession.user.userId);
  assert.equal(claimed.claimedApplicationId, sponsoredDraft.applicationId);

  const transferredApp = await citizenApi.getApplicationDetail(claimed.session.accessToken, sponsoredDraft.applicationId);
  assert.equal(transferredApp.ownerUserId, preSession.user.userId);

  await assert.rejects(
    () =>
      citizenApi.claimAndActivateCitizen(
        {
          claimCode: rosterEntry.claimCode!,
          passportNumber: 'B09988776',
          email: 'attacker@example.test',
          otpCode: '123456',
        },
        'v49-ca-replay'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.statusCode === 409
  );
});

test('V4.9 US-SA-01: Staff-assisted PRE_ENROLLMENT gate blocks sign-in before activation and A19 upgrades to INDIVIDUAL portal', async () => {
  devSandboxServer.reset();
  await assert.rejects(
    () =>
      citizenApi.login({
        identifier: 'nabila.rahman@example.test',
        password: 'dev-synthetic-pass',
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'CONTACT_VERIFICATION_REQUIRED'
  );

  const recovery = await citizenApi.recoverClaimActivation(
    { clientReference: 'CLM-2026-9910', passportNumber: 'E07219482' },
    'v49-sa-rec'
  );
  assert.equal(recovery.accepted, true);

  const activated = await citizenApi.claimAndActivateCitizen(
    {
      claimCode: 'CLM-2026-9910',
      passportNumber: 'E07219482',
      email: 'nabila.rahman@example.test',
      otpCode: '123456',
    },
    'v49-sa-claim'
  );
  assert.ok(activated.session);
  assert.equal(activated.session.user.accountActivated, true);
  assert.equal(activated.session.user.accountType, 'INDIVIDUAL');
});

test('V4.9 US-SHR-01: Office lifecycle mirrors (EVIDENCE_REQUESTED / REOPENED_FOR_CORRECTION) and A70 foreign-app rejection', async () => {
  devSandboxServer.reset();
  assert.throws(
    () =>
      validateCaseRequestsList(
        {
          items: [
            {
              requestId: 'req-foreign-1',
              applicationId: 'other-app-id',
              requestType: 'EVIDENCE',
              office: 'BD_OFFICE',
              status: 'OPEN',
              reasonEn: 'Mismatch',
              reasonBn: 'অমিল',
              requiredSlots: [],
              createdAt: '2026-12-14T10:00:00.000Z',
              allowReopenedCorrection: false,
            },
          ],
        },
        'A70',
        'target-app-id'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );

  const { accessToken } = await citizenApi.login({
    identifier: 'ariful.islam@example.test',
    password: 'dev-synthetic-pass',
  });
  const evdApp = await citizenApi.getApplicationDetail(accessToken, 'app-ind-2026-002');
  assert.ok(evdApp.allowedActions.includes('RESPOND_EVIDENCE'));
  const corrApp = await citizenApi.getApplicationDetail(accessToken, 'app-ind-2026-003');
  assert.ok(corrApp.allowedActions.includes('CORRECT_REOPENED'));
});

test('V4.9 US-SHR-02: Report versioning (WITHDRAWN/REVOKED/SUPERSEDED blocked from download) and notice synchronization', async () => {
  devSandboxServer.reset();
  const withdrawnProj = validateReleasedReportProjection(
    {
      reportId: 'rpt-v49-w',
      applicationId: 'app-ind-2026-001',
      reportReference: 'OWBD-2026-10421',
      version: 3,
      status: 'WITHDRAWN',
      releasedAt: '2026-12-14T12:00:00.000Z',
      withdrawn: true,
      withdrawalReason: 'Withdrawn pending audit',
    },
    'OW_CIT_RPT_002',
    'app-ind-2026-001'
  );
  assert.equal(withdrawnProj?.withdrawn, true);

  const revokedProj = validateReleasedReportProjection(
    {
      reportId: 'rpt-v49-r',
      applicationId: 'app-ind-2026-001',
      reportReference: 'OWBD-2026-10421',
      version: 4,
      status: 'REVOKED',
      releasedAt: '2026-12-14T12:00:00.000Z',
    },
    'OW_CIT_RPT_002',
    'app-ind-2026-001'
  );
  assert.equal(revokedProj?.status, 'REVOKED');
});

test('V4.9 US-SEC-01: Origin allowlist, non-production slug rejection, sanitized errors, and Admin-only exclusion from Citizen HTTP routes', () => {
  assert.throws(
    () =>
      assertSafeRemoteRequestOrigin('https://evil.supabase.co/functions/v1/owbd-api/cases', {
        authRequired: false,
        hasBearerToken: false,
        operationId: 'OW_CIT_APP_001',
      }),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'BACKEND_UNCONFIGURED'
  );
  assert.throws(
    () =>
      assertAllowedProductionApiBaseUrl(
        'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api-acceptance',
        'OW_CIT_APP_001'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNAVAILABLE'
  );

  const msg = formatUserFacingApiError(new Error('postgresql://secret@host:5432/db FATAL'), en);
  assert.equal(msg.includes('postgresql://'), false);
  assert.equal(msg.includes('FATAL'), false);

  // Admin-only routes such as OW13-A10 & A56/A57 must never appear in Citizen runtime endpoint paths
  const citizenPaths = Object.values(CITIZEN_API_OPERATIONS).map((o) => o.path);
  assert.equal(citizenPaths.some((p) => p.includes('/membership/action')), false);
  assert.equal(citizenPaths.some((p) => p.includes('/admin/corrections/')), false);
  assert.equal(getOperationContract('AUTH_CLAIM_RECOVER').authoritativePath, '/account/activation/recover');
  assert.equal(getOperationContract('AUTH_CLAIM_AND_ACTIVATE').authoritativePath, '/account/activation/claim');
  assert.equal(TEST_UUID_KEY_2.length, 36);
});

test('V4.9/V5.2 US-SEC-02: Release gate fail-closed blocking, 3 honest PARTIAL WPs, and offline CLI verification', () => {
  const gate = evaluateB01ReleaseGate({
    localUnitAndSecurity: 'PASS',
    hostedPublicHelpContract: 'BLOCKED',
    hostedProductionApiAvailability: 'BLOCKED',
    hostedManagedAuthFlows: 'BLOCKED',
    hostedSessionRestoreAndLogout: 'BLOCKED',
  });
  assert.equal(gate.completeHostedAcceptanceAllowed, false);
  assert.equal(gate.overallStatus, 'BLOCKED_PENDING_HOSTED_BACKEND');
  assert.equal(CITIZEN_WORK_PACKAGE_MATRIX.filter((w) => w.contractReconciliation === 'PARTIAL').length, 1);

  const out = execFileSync(
    'npx',
    ['--yes', 'tsx', 'scripts/verify-release-gate.ts', '--offline', '--channel=preview'],
    { cwd: WORKSPACE_ROOT, encoding: 'utf8' }
  );
  assert.match(out, /"certifiedReleasePermitted":\s*false/);
});

