import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildWireTransportPayload,
  assertSafeRemoteRequestOrigin,
  ApiClientError,
} from '../api/client/httpClient';
import {
  buildSessionFromSupabaseAndA78,
  resolveAuthoritativeCitizenProfile,
  type SupabaseUserPayload,
} from '../api/client/managedAuthClient';
import {
  CIT_D_DEFECT_REGISTER,
  CITIZEN_WORK_PACKAGE_MATRIX,
} from '../api/contracts/acceptanceMatrix';
import { CITIZEN_API_OPERATIONS } from '../api/contracts/operations';
import { validateReferenceSetResponse } from '../api/contracts/runtimeValidators';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { evaluateApiConfiguration } from '../app/configuration/env';
import { buildQueryScope, citizenQueryKeys } from '../app/configuration/queryKeys';
import { computeFileSha256Hex, isValidSha256Hex } from '../utilities/crypto';
import { createEmptyApplicationForm, validateFM02 } from '../utilities/validation';
import { runHostedLifecycleAcceptance } from '../../scripts/verify-release-gate';

const ROOT = process.cwd();

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

test('V2.1 CIT-D02 & CIT-D03: Real JWT session_id extraction (no fabricated sb_ ids) and A78 PRE_ENROLLMENT vs activated isolation', () => {
  const futureExp = Math.floor(Date.now() / 1000) + 3600;
  const jwtWithSessionId = makeJwt({ sub: 'usr-v21-1', session_id: 'real-managed-sid-901', exp: futureExp });
  const jwtWithoutSessionId = makeJwt({ sub: 'usr-v21-1', exp: futureExp });

  const user: SupabaseUserPayload = {
    id: 'usr-v21-1',
    email: 'citizen@example.test',
    email_confirmed_at: '2026-12-10T00:00:00Z',
    app_metadata: {},
    user_metadata: { fullNameEn: 'Ariful Islam' },
  };

  const sessionWithRealId = buildSessionFromSupabaseAndA78(
    { access_token: jwtWithSessionId, user },
    {
      subjectId: 'usr-v21-1',
      activeRoles: ['CITIZEN'],
      allowedWorkspaces: ['CITIZEN'],
      accountStatus: 'ACTIVE',
      isActive: true,
    },
    'OW_CIT_AUTH_001'
  );
  assert.equal(sessionWithRealId.managedSessionId, 'real-managed-sid-901');
  assert.equal(sessionWithRealId.sessionId, 'real-managed-sid-901');
  assert.equal(sessionWithRealId.sessionId.startsWith('sb_'), false);
  assert.equal(sessionWithRealId.user.accountActivated, true);

  const sessionWithoutProviderId = buildSessionFromSupabaseAndA78(
    { access_token: jwtWithoutSessionId, user },
    {
      subjectId: 'usr-v21-1',
      activeRoles: ['CITIZEN'],
      allowedWorkspaces: ['CITIZEN'],
    },
    'OW_CIT_AUTH_001'
  );
  assert.equal(sessionWithoutProviderId.managedSessionId, null);
  assert.equal(sessionWithoutProviderId.sessionId.startsWith('sb_'), false);
  assert.match(sessionWithoutProviderId.sessionId, /^gen-/);

  // PRE_ENROLLMENT A78 projection keeps accountActivated === false even when email_confirmed_at is non-null
  const preEnrolledProfile = resolveAuthoritativeCitizenProfile(user, {
    subjectId: 'usr-v21-1',
    activeRoles: ['CITIZEN'],
    allowedWorkspaces: ['CITIZEN'],
    accountStatus: 'PRE_ENROLLMENT',
  });
  assert.equal(preEnrolledProfile.accountActivated, false);
});

test('V2.1 CIT-D06 & CIT-D07: Foreign Supabase ref rejection and wire transport for requestKey / expectedVersion', () => {
  const foreignCfg = evaluateApiConfiguration({
    PROD: true,
    VITE_API_BASE_URL: 'https://evilotherref1234.supabase.co/functions/v1/owbd-api',
  });
  assert.equal(foreignCfg.configurationStatus, 'INVALID_API_URL');

  assert.throws(
    () =>
      assertSafeRemoteRequestOrigin(
        'https://evilotherref1234.supabase.co/functions/v1/owbd-api/help',
        { authRequired: false, hasBearerToken: false, operationId: 'OW_CIT_PUBLIC_001' }
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'BACKEND_UNCONFIGURED'
  );

  // JSON mutation injects requestKey and expectedVersion into wire body
  const draftWire = buildWireTransportPayload(
    CITIZEN_API_OPERATIONS.APP_SUBMIT,
    { declaration: true },
    undefined,
    'idem-submit-1',
    3
  );
  assert.deepEqual(draftWire.effectiveBody, {
    declaration: true,
    requestKey: 'idem-submit-1',
    expectedVersion: 3,
  });

  // DELETE mutation carries expectedVersion in query parameters when there is no JSON body
  const unlinkWire = buildWireTransportPayload(
    CITIZEN_API_OPERATIONS.DOC_REMOVE,
    undefined,
    undefined,
    undefined,
    4
  );
  assert.equal(unlinkWire.effectiveBody, undefined);
  assert.deepEqual(unlinkWire.effectiveQuery, { expectedVersion: '4' });
});

test('V2.1 CIT-D10, CIT-D11 & CIT-D12: Real SHA-256, 3-step A04->PUT->A05 upload, A50->A71 grant bytes, and logout revocation', async () => {
  devSandboxServer.reset();
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52, 10, 37, 37, 69, 79, 70]);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const digest = await computeFileSha256Hex(blob);
  assert.equal(isValidSha256Hex(digest), true);
  assert.equal(digest.length, 64);

  const indSession = devSandboxServer.login('ariful.islam@example.test', 'dev-synthetic-pass');
  const compSession = devSandboxServer.login('rep@dhakatalent.example.test', 'dev-synthetic-pass');
  const draft = devSandboxServer.createDraft(indSession.accessToken, {}, 'idem-v21-3step');

  // Step 1: A04 stage
  const stage = devSandboxServer.stageDocumentUpload(indSession.accessToken, {
    applicationId: draft.applicationId,
    slotCode: 'DOC_PASSPORT_BIO',
    fileName: 'passport-real.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: blob.size,
    sha256: digest,
  });
  assert.ok(stage.stageId);

  // Negative: SHA-256 mismatch rejects upload
  assert.throws(
    () =>
      devSandboxServer.uploadStagedDocumentBytes(
        indSession.accessToken,
        stage.stageId,
        blob,
        '0'.repeat(64)
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
  );

  // Step 2: Binary PUT with exact SHA-256 succeeds
  const receipt = devSandboxServer.uploadStagedDocumentBytes(
    indSession.accessToken,
    stage.stageId,
    blob,
    digest
  );
  assert.equal(receipt.bytesReceived, blob.size);
  assert.equal(receipt.sha256, digest);

  // Step 3: A05 attach succeeds and bumps revision
  const attached = devSandboxServer.attachStagedDocument(
    indSession.accessToken,
    stage.stageId,
    {
      applicationId: draft.applicationId,
      slotCode: 'DOC_PASSPORT_BIO',
      sha256: digest,
      expectedRevision: draft.revision,
    },
    'idem-v21-attach'
  );
  assert.equal(attached.revision, draft.revision + 1);
  const uploadedDoc = attached.documents.find((d) => d.slotCode === 'DOC_PASSPORT_BIO');
  assert.ok(uploadedDoc);

  // A50 grant -> A71 authorized binary fetch
  const grant = devSandboxServer.createFileGrant(
    indSession.accessToken,
    draft.applicationId,
    uploadedDoc.documentId
  );
  const fetched = devSandboxServer.fetchFileGrantBytes(indSession.accessToken, grant.grantToken);
  assert.equal(fetched.blob.size, blob.size);

  // Cross-account redemption fails closed
  assert.throws(
    () => devSandboxServer.fetchFileGrantBytes(compSession.accessToken, grant.grantToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // Logout immediately revokes active file grants
  devSandboxServer.logout(indSession.accessToken);
  const freshInd = devSandboxServer.login('ariful.islam@example.test', 'dev-synthetic-pass');
  assert.throws(
    () => devSandboxServer.fetchFileGrantBytes(freshInd.accessToken, grant.grantToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
  );

  devSandboxServer.reset();
});

test('V2.1 CIT-D13: Query keys are isolated by actorId, accountType, companyId, and sessionGeneration without raw tokens', () => {
  const indScope = buildQueryScope(
    {
      userId: 'usr-ind-1',
      accountType: 'INDIVIDUAL',
      fullNameEn: 'Arif',
      fullNameBn: 'আরিফ',
      email: 'arif@example.test',
      phone: '+8801700000001',
      emailVerified: true,
      phoneVerified: true,
      accountActivated: true,
      preferredLanguage: 'en',
      permissions: ['CITIZEN_PORTAL_ACCESS'],
    },
    1
  );
  const compScope = buildQueryScope(
    {
      userId: 'usr-comp-1',
      accountType: 'COMPANY',
      companyId: 'comp-77',
      fullNameEn: 'Rep',
      fullNameBn: 'প্রতিনিধি',
      email: 'rep@example.test',
      phone: '+8801700000002',
      emailVerified: true,
      phoneVerified: true,
      accountActivated: true,
      preferredLanguage: 'en',
      permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'],
    },
    2
  );

  const indAppsKey = citizenQueryKeys.applications(indScope);
  const compAppsKey = citizenQueryKeys.applications(compScope);
  const nextGenIndKey = citizenQueryKeys.applications(
    buildQueryScope(
      {
        userId: 'usr-ind-1',
        accountType: 'INDIVIDUAL',
        fullNameEn: 'Arif',
        fullNameBn: 'আরিফ',
        email: 'arif@example.test',
        phone: '+8801700000001',
        emailVerified: true,
        phoneVerified: true,
        accountActivated: true,
        preferredLanguage: 'en',
        permissions: ['CITIZEN_PORTAL_ACCESS'],
      },
      2
    )
  );

  assert.notDeepEqual(indAppsKey, compAppsKey);
  assert.notDeepEqual(indAppsKey, nextGenIndKey);
  assert.equal(JSON.stringify(compAppsKey).includes('comp-77'), true);
  assert.equal(JSON.stringify(indAppsKey).includes('Bearer'), false);
});

test('V2.1 CIT-D09, CIT-D14 & CIT-D15: Zero FALLBACK_NATIONALITIES, no silent BD default, CitizenAutocompleteField adoption, and cascading /reference/:set validator', () => {
  const fm02Src = fs.readFileSync(
    path.join(ROOT, 'src/features/applications/wizard/FM02PersonalStep.tsx'),
    'utf8'
  );
  assert.equal(fm02Src.includes('FALLBACK_NATIONALITIES'), false);
  assert.equal(fm02Src.includes('CitizenAutocompleteField'), true);

  const empty = createEmptyApplicationForm();
  assert.equal(empty.fm02.fm02_nationality, '');
  const errors = validateFM02({
    ...empty.fm02,
    fm02_full_name_en: 'Test Applicant',
    fm02_full_name_bn: 'আবেদনকারী',
    fm02_father_name: 'Father',
    fm02_mother_name: 'Mother',
    fm02_date_of_birth: '1994-05-05',
    fm02_gender: 'MALE',
    fm02_marital_status: 'SINGLE',
    fm02_nid_number: '1234567890',
  });
  assert.equal(errors.fm02_nationality, 'validation.required');

  const validatedSet = validateReferenceSetResponse(
    {
      set: 'districts',
      parentId: 'DIV-DHK',
      items: [{ code: 'DIS-DHK', parentId: 'DIV-DHK', labelEn: 'Dhaka', labelBn: 'ঢাকা' }],
    },
    'OW_CIT_REF_001'
  );
  assert.equal(validatedSet.items.length, 1);
  assert.throws(
    () => validateReferenceSetResponse({ set: 'unknown', items: [] }, 'OW_CIT_REF_001'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );
});

test('V2.1 CIT-D16 & CIT-D17: Executable hosted lifecycle acceptance runner covers full pass and negative failure cases, and restores CIT-D01..17 / 35 WPs', async () => {
  const prodApi = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
  const supaOrigin = 'https://kxnwyeqyutuedowmrjll.supabase.co';
  let loggedOut = false;
  let revoked = false;
  const caseId = '11111111-1111-4111-8111-111111111111';
  const fileId = '22222222-2222-4222-8222-222222222222';
  const grantUrl = prodApi+'/files/grants/'+'a'.repeat(64);
  const bytes = new TextEncoder().encode('%PDF-test-fixture');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const data = (value: unknown) => new Response(JSON.stringify({data:value}), {status:200});

  const positiveResult = await runHostedLifecycleAcceptance({
    supabaseUrl: supaOrigin,
    supabaseAnonKey: 'anon-pub-key',
    apiBaseUrl: prodApi,
    individualEmail: 'ind@example.test',
    individualPassword: 'pass',
    companyEmail: 'comp@example.test',
    companyPassword: 'pass',
    fetchImpl: async (input, init) => {
      const url = String(input);
      if (url.endsWith('/help?locale=EN')) {
        return new Response(
          JSON.stringify({
            data: {
              items: [
                {
                  contentId: 'n1',
                  title: 'Notice',
                  locale: 'EN',
                  status: 'PUBLISHED',
                  body: 'Body',
                  publishedAt: '2026-12-13T00:00:00Z',
                },
              ],
              total: 1,
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('grant_type=password')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { email?: string };
        const isComp = body.email === 'comp@example.test';
        return new Response(
          JSON.stringify({
            access_token: isComp ? 'tok-comp-1' : 'tok-ind-1',
            refresh_token: 'ref-ind-1',
            user: { id: isComp ? 'sub-comp' : 'sub-ind' },
          }),
          { status: 200 }
        );
      }
      if (url.includes('grant_type=refresh_token')) {
        const input = JSON.parse(String(init?.body ?? '{}'));
        assert.equal(input.refresh_token, loggedOut ? 'ref-ind-rotated' : 'ref-ind-1');
        return loggedOut
          ? new Response(JSON.stringify({error_code:'refresh_token_not_found'}),{status:400})
          : new Response(JSON.stringify({access_token:'tok-ind-rotated',refresh_token:'ref-ind-rotated'}),{status:200});
      }
      if (url.endsWith('/session/access')) {
        if (loggedOut) return new Response('{}', {status:401});
        const auth = new Headers(init?.headers).get('Authorization') ?? '';
        const isComp = auth.includes('tok-comp');
        if (isComp) assert.equal(new Headers(init?.headers).get('x-owbd-context'), 'COMPANY');
        return new Response(
          JSON.stringify({
            data: isComp
              ? {
                  subjectId: 'sub-comp',
                  activeRoles: ['COMPANY_REPRESENTATIVE'],
                  allowedWorkspaces: ['COMPANY'],
                  effectiveContext: 'COMPANY',
                  allowedContexts: ['INDIVIDUAL','COMPANY'],
                  officeIds: [],
                  allowedActions: ['OW13-A02','A78'],
                }
              : {
                  subjectId: 'sub-ind',
                  activeRoles: ['CITIZEN'],
                  allowedWorkspaces: ['CITIZEN'],
                },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/auth/v1/logout')) {
        const auth = new Headers(init?.headers).get('Authorization') ?? '';
        if (auth.includes('tok-ind-rotated')) {
          loggedOut = true;
        }
        return new Response(null, { status: 204 });
      }
      if (url.endsWith('/auth/v1/user')) {
        // Provider JWT lookup can remain valid until expiry, even after logout.
        return new Response(JSON.stringify({ id: 'sub-ind' }), { status: 200 });
      }
      if (url.endsWith('/company?locale=EN')) {
        assert.equal(new Headers(init?.headers).get('x-owbd-context'), 'COMPANY');
        assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer tok-comp-1');
        return data({companyId:'33333333-3333-4333-8333-333333333333',profileVersionId:'44444444-4444-4444-8444-444444444444',revision:1,status:'ACTIVE',allowedActions:['OW13-A02']});
      }
      if (url.endsWith('/me/cases?locale=EN&limit=20')) return data({items:[{caseId}]});
      if (url.endsWith('/cases/'+caseId+'?locale=EN')) return data({caseId,documents:[{fileId,mimeType:'application/pdf',sizeBytes:bytes.length,sha256}]});
      if (url.endsWith('/files/'+fileId+'/grant')) return data({grantUrl,fileId,mimeType:'application/pdf'});
      if (url.endsWith('/session/revoke-file-grants')) { revoked=true; return data({accepted:true}); }
      if (url === grantUrl) return revoked || loggedOut ? new Response('{}',{status:404}) : new Response(bytes,{status:200,headers:{'Content-Type':'application/pdf'}});

      return new Response('{}', { status: 404 });
    },
  });

  assert.equal(positiveResult.managedAuthFlowState, 'PASS');
  assert.equal(positiveResult.sessionRestoreAndLogoutState, 'PASS');
  assert.equal(positiveResult.checks.companyAuth, 'PASS');
  assert.equal(positiveResult.checks.logoutRevocation, 'PASS');
  assert.equal(positiveResult.checks.fileGrantRevocation, 'PASS');
  assert.equal(revoked, true);

  // Negative: no positive file proof or A77 acceptance, and a still-valid logged-out token, must FAIL.
  const unrevokedResult = await runHostedLifecycleAcceptance({
    supabaseUrl: supaOrigin,
    supabaseAnonKey: 'anon-pub-key',
    apiBaseUrl: prodApi,
    individualEmail: 'ind@example.test',
    individualPassword: 'pass',
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.endsWith('/help?locale=EN')) {
        return new Response(
          JSON.stringify({
            data: {
              items: [
                {
                  contentId: 'n1',
                  title: 'Notice',
                  locale: 'EN',
                  status: 'PUBLISHED',
                  body: 'Body',
                  publishedAt: '2026-12-13T00:00:00Z',
                },
              ],
              total: 1,
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('grant_type=password')) {
        return new Response(
          JSON.stringify({ access_token: 'tok-ind-1', user: { id: 'sub-ind' } }),
          { status: 200 }
        );
      }
      if (url.endsWith('/session/access')) {
        return new Response(
          JSON.stringify({
            data: { subjectId: 'sub-ind', activeRoles: ['CITIZEN'], allowedWorkspaces: ['CITIZEN'] },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/auth/v1/logout')) return new Response(null, { status: 204 });
      if (url.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'sub-ind' }), { status: 200 });
      if (url.includes('/files/grants/')) return new Response('{}', { status: 200 });
      return new Response('{}', { status: 404 });
    },
  });
  assert.equal(unrevokedResult.checks.logoutRevocation, 'FAIL');
  assert.equal(unrevokedResult.checks.fileGrantRevocation, 'FAIL');

  // Original CIT-D01 .. CIT-D17 titles preserved accurately
  assert.equal(CITIZEN_WORK_PACKAGE_MATRIX.length, 35);
  assert.equal(CIT_D_DEFECT_REGISTER.length, 17);
  assert.equal(CIT_D_DEFECT_REGISTER.find((d) => d.defectId === 'CIT-D13')?.title, 'Protected query-key isolation');
  assert.equal(CIT_D_DEFECT_REGISTER.find((d) => d.defectId === 'CIT-D17')?.title, 'Acceptance-matrix accuracy');
});
