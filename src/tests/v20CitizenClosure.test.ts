import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  B01_ACCEPTANCE_MATRIX,
  CIT_D_DEFECT_REGISTER,
  CITIZEN_WORK_PACKAGE_MATRIX,
} from '../api/contracts/acceptanceMatrix';
import { CITIZEN_API_OPERATIONS } from '../api/contracts/operations';
import {
  assertSafeRemoteRequestOrigin,
  executeRemoteHttpRequest,
  isAcceptanceOrCandidateApiUrl,
} from '../api/client/httpClient';
import {
  isSafeDocumentPreviewUrl,
  validateAuthorizedDocumentPreview,
} from '../api/contracts/runtimeValidators';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import {
  calculateExactAge,
  createEmptyApplicationForm,
  parseIsoCalendarDate,
  validateFileForSlot,
  validateFM02,
  validateFM03,
  validateFM05,
} from '../utilities/validation';

const ROOT = process.cwd();

function collectTsFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      files.push(full);
    }
  }
  return files;
}

test('V2.0 Step 2: Reproducible npm dependencies and Node 22 CI workflow (no bun.lock)', () => {
  assert.equal(fs.existsSync(path.join(ROOT, 'bun.lock')), false, 'bun.lock must be removed');
  assert.equal(
    fs.existsSync(path.join(ROOT, 'package-lock.json')),
    true,
    'package-lock.json must exist for reproducible npm ci'
  );

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'one-world-bd-citizen');
  assert.equal(pkg.version, '3.2.2');
  assert.equal(typeof pkg.scripts.test, 'string');
  for (const unusedDep of ['@google/genai', 'dotenv', 'express', 'lucide-react', 'motion']) {
    assert.equal(pkg.dependencies?.[unusedDep], undefined, `Unused dependency ${unusedDep} must be removed`);
  }

  const workflow = fs.readFileSync(
    path.join(ROOT, '.github/workflows/citizen-pages.yml'),
    'utf8'
  );
  assert.equal(workflow.includes('oven-sh/setup-bun'), false, 'CI must not use setup-bun');
  assert.equal(workflow.includes('actions/setup-node@v4'), true, 'CI must use setup-node@v4');
  assert.equal(workflow.includes('npm ci'), true, 'CI must install deterministically with npm ci');
  assert.equal(workflow.includes('npm test'), true, 'CI must run unit tests');
});

test('V2.0 Step 3: Shared MUI FormControls adopted across all feature forms with zero raw TextField in src/features', () => {
  const formControlsPath = path.join(ROOT, 'src/design-system/components/FormControls.tsx');
  assert.equal(fs.existsSync(formControlsPath), true);

  const featureFiles = collectTsFiles(path.join(ROOT, 'src/features'));
  const rawTextFieldViolations = featureFiles
    .filter((filePath) => /<TextField\b/.test(fs.readFileSync(filePath, 'utf8')))
    .map((filePath) => path.relative(ROOT, filePath));

  assert.deepEqual(
    rawTextFieldViolations,
    [],
    `All feature screens must use shared FormControls instead of raw <TextField>: ${rawTextFieldViolations.join(', ')}`
  );

  const expectedAdopters = [
    'src/features/authentication/LoginPage.tsx',
    'src/features/authentication/RegisterPage.tsx',
    'src/features/authentication/RecoveryPage.tsx',
    'src/features/authentication/ActivateClaimPage.tsx',
    'src/features/profile/ProfilePage.tsx',
    'src/features/company/CompanyRosterPage.tsx',
    'src/features/tracking/EvidenceResponsePage.tsx',
    'src/features/applications/ApplicationWizardPage.tsx',
    'src/features/applications/wizard/FM02PersonalStep.tsx',
    'src/features/applications/wizard/FM03PassportStep.tsx',
    'src/features/applications/wizard/FM04ContactAddressStep.tsx',
    'src/features/applications/wizard/FM05EmploymentStep.tsx',
    'src/design-system/components/AddressSelector.tsx',
  ];
  for (const relPath of expectedAdopters) {
    const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    assert.equal(
      content.includes('FormControls'),
      true,
      `${relPath} must import shared FormControls`
    );
  }
});

test('V2.0 Step 8: API origin hardening, redirect blocking, and multipart FormData transport', async () => {
  assert.equal(
    isAcceptanceOrCandidateApiUrl('https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api-candidate'),
    true
  );
  assert.equal(
    isAcceptanceOrCandidateApiUrl('https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api-acceptance'),
    true
  );
  assert.equal(
    isAcceptanceOrCandidateApiUrl('https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api'),
    false
  );

  assert.throws(
    () =>
      assertSafeRemoteRequestOrigin(
        'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api-candidate/cases',
        { authRequired: true, hasBearerToken: true, operationId: 'OW_CIT_APP_001' }
      ),
    (err: unknown) => err instanceof Error && 'shape' in err
  );

  assert.throws(
    () =>
      assertSafeRemoteRequestOrigin(
        'http://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api/cases',
        { authRequired: true, hasBearerToken: true, operationId: 'OW_CIT_APP_001' }
      ),
    (err: unknown) => err instanceof Error && 'shape' in err
  );

  assert.throws(
    () =>
      assertSafeRemoteRequestOrigin(
        'https://user:pass@kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api/help',
        { authRequired: false, hasBearerToken: false, operationId: 'OW_CIT_PUBLIC_001' }
      ),
    (err: unknown) => err instanceof Error && 'shape' in err
  );

  // Public validation /help on acceptance endpoint stays allowed for unauthenticated reads
  assert.doesNotThrow(() =>
    assertSafeRemoteRequestOrigin(
      'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api-acceptance/help?locale=EN',
      { authRequired: false, hasBearerToken: false, operationId: 'OW_CIT_PUBLIC_001' }
    )
  );

  // Verify A04 stage request enforces redirect: 'error' and carries requestKey/expectedVersion on the wire
  const originalFetch = globalThis.fetch;
  let capturedInit: RequestInit | undefined;
  let capturedUrl = '';
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedInit = init;
    return new Response(
      JSON.stringify({
        data: {
          stageId: 'stg-1',
          uploadUrl: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api/uploads/stg-1/bytes',
          expiresAt: '2026-12-31T00:00:00Z',
          maxBytes: 5_242_880,
          requiredSha256: 'a'.repeat(64),
        },
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }) as typeof fetch;

  try {
    const result = await executeRemoteHttpRequest<{ stageId: string }>({
      contract: CITIZEN_API_OPERATIONS.DOC_UPLOAD,
      baseUrlOverride: 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api',
      accessToken: 'eyJhbGciOiJIUzI1NiJ9.e30.sig',
      body: { applicationId: 'app-1', slotCode: 'DOC_PASSPORT_BIO' },
      idempotencyKey: 'idem-v20-doc-1',
      expectedRevision: 1,
      responseValidator: (raw) => raw as { stageId: string },
    });
    assert.equal(result.stageId, 'stg-1');
    assert.equal(capturedUrl.endsWith('/uploads/stage'), true);
    assert.equal(capturedInit?.redirect, 'error', 'Authenticated requests must enforce redirect: error');
    const parsedWireBody = JSON.parse(String(capturedInit?.body ?? '{}')) as Record<string, unknown>;
    assert.equal(parsedWireBody.requestKey, 'idem-v20-doc-1');
    assert.equal(parsedWireBody.expectedVersion, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('V2.0 Step 9: Real binary private document upload, blob preview URL validation, and isolation', () => {
  devSandboxServer.reset();
  const indLogin = devSandboxServer.login('ariful.islam@example.test', 'dev-synthetic-pass');
  const compLogin = devSandboxServer.login('rep@dhakatalent.example.test', 'dev-synthetic-pass');

  const draft = devSandboxServer.createDraft(indLogin.accessToken, {}, 'idem-v20-draft');

  // 0-byte file must be rejected
  assert.throws(
    () =>
      devSandboxServer.uploadDocument(
        indLogin.accessToken,
        draft.applicationId,
        'DOC_PASSPORT_BIO',
        { fileName: 'empty.pdf', mimeType: 'application/pdf', fileSizeBytes: 0, file: new Blob([]) },
        draft.revision
      ),
    (err: unknown) => err instanceof Error && 'shape' in err
  );

  // Real binary upload succeeds and exposes authorized blob: previewUrl
  const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
  const pngBlob = new Blob([pngBytes], { type: 'image/png' });
  const updated = devSandboxServer.uploadDocument(
    indLogin.accessToken,
    draft.applicationId,
    'DOC_PASSPORT_BIO',
    { fileName: 'passport-bio.png', mimeType: 'image/png', fileSizeBytes: pngBlob.size, file: pngBlob },
    draft.revision
  );
  const uploadedDoc = updated.documents.find((d) => d.slotCode === 'DOC_PASSPORT_BIO');
  assert.ok(uploadedDoc);

  const preview = devSandboxServer.getAuthorizedDocumentPreview(
    indLogin.accessToken,
    draft.applicationId,
    uploadedDoc.documentId
  );
  const validatedPreview = validateAuthorizedDocumentPreview(preview, 'OW_CIT_DOC_003');
  assert.equal(validatedPreview.previewUrl?.startsWith('blob:'), true);

  // Cross-account preview attempt must fail closed
  assert.throws(
    () =>
      devSandboxServer.getAuthorizedDocumentPreview(
        compLogin.accessToken,
        draft.applicationId,
        uploadedDoc.documentId
      ),
    (err: unknown) => err instanceof Error && 'shape' in err
  );

  // Preview URL scheme validator must block unsafe schemes
  assert.equal(isSafeDocumentPreviewUrl('https://storage.example.com/signed/file.pdf?token=abc'), true);
  assert.equal(isSafeDocumentPreviewUrl('blob:https://app.example.com/1234-5678'), true);
  assert.equal(isSafeDocumentPreviewUrl('javascript:alert(1)'), false);
  assert.equal(isSafeDocumentPreviewUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeDocumentPreviewUrl('http://insecure.example.com/file.pdf'), false);
  assert.equal(isSafeDocumentPreviewUrl('https://user:pass@storage.example.com/file.pdf'), false);
});

test('V2.0 Step 11: Exact FM02-FM07 calendar age, future passport issue date, finite numeric, and 0-byte file guards', () => {
  const emptyForm = createEmptyApplicationForm();
  assert.equal(emptyForm.fm02.fm02_nationality, '');

  assert.equal(parseIsoCalendarDate('2025-02-30'), null);
  assert.ok(parseIsoCalendarDate('2000-02-29'));

  const refDate = new Date(2026, 5, 15); // 2026-06-15
  assert.equal(calculateExactAge('2008-06-16', refDate), 17);
  assert.equal(calculateExactAge('2008-06-15', refDate), 18);
  assert.equal(calculateExactAge('2030-01-01', refDate), -1);

  const fm02Errors = validateFM02({
    ...emptyForm.fm02,
    fm02_full_name_en: 'Test Applicant',
    fm02_full_name_bn: 'টেস্ট আবেদনকারী',
    fm02_date_of_birth: '2099-01-01',
    fm02_gender: 'MALE',
    fm02_marital_status: 'SINGLE',
    fm02_nid_number: '1234567890',
    fm02_father_name: 'Father Name',
    fm02_mother_name: 'Mother Name',
  });
  assert.equal(fm02Errors.fm02_date_of_birth, 'validation.ageRange');
  assert.equal(fm02Errors.fm02_nationality, 'validation.required');

  const futureIssue = new Date();
  futureIssue.setFullYear(futureIssue.getFullYear() + 1);
  const futureIssueIso = futureIssue.toISOString().slice(0, 10);
  const validExpiry = new Date();
  validExpiry.setFullYear(validExpiry.getFullYear() + 3);
  const validExpiryIso = validExpiry.toISOString().slice(0, 10);

  const fm03Errors = validateFM03({
    fm03_passport_number: 'EF9876543',
    fm03_passport_type: 'ORDINARY',
    fm03_issue_date: futureIssueIso,
    fm03_expiry_date: validExpiryIso,
    fm03_issuing_authority: 'DIP Dhaka',
    fm03_place_of_issue: 'Dhaka',
    fm03_prior_schengen_serbia_travel: 'NO',
    fm03_prior_travel_details: '',
  });
  assert.equal(fm03Errors.fm03_issue_date, 'validation.issueDateFuture');

  const fm05Errors = validateFM05({
    fm05_education_level: 'DIPLOMA',
    fm05_primary_trade: 'TRD-WELD',
    fm05_current_occupation: 'Welder',
    fm05_serbia_employer_name: 'Belgrade Build DOO',
    fm05_serbia_employer_city: 'SRB-BG',
    fm05_job_title_serbia: 'MIG Welder',
    fm05_contract_reference: 'SRB-2026-009',
    fm05_expected_monthly_salary_eur: 'NaN',
    fm05_experience_years: 'Infinity',
  });
  assert.equal(fm05Errors.fm05_expected_monthly_salary_eur, 'validation.salaryFormat');
  assert.equal(fm05Errors.fm05_experience_years, 'validation.experienceRange');

  const emptyFileErr = validateFileForSlot(
    { name: 'blank.pdf', type: 'application/pdf', size: 0 },
    {
      slotCode: 'DOC_PASSPORT_BIO',
      required: true,
      maxSizeMb: 5,
      acceptedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    }
  );
  assert.equal(emptyFileErr, 'validation.emptyFile');
});

test('V2.0 Steps 12 & 15: 35 work packages, CIT-01..06, CIT-D01..17, and 36 operations reconciled honestly', () => {
  assert.equal(Object.keys(CITIZEN_API_OPERATIONS).length, 36);
  assert.equal(B01_ACCEPTANCE_MATRIX.length, 6);
  assert.equal(CITIZEN_WORK_PACKAGE_MATRIX.length, 35);
  assert.equal(CIT_D_DEFECT_REGISTER.length, 17);

  const phase01 = CITIZEN_WORK_PACKAGE_MATRIX.filter((wp) => wp.phase === 'PHASE_01');
  const b02 = CITIZEN_WORK_PACKAGE_MATRIX.filter((wp) => wp.phase === 'PHASE_02_B02');
  const b03 = CITIZEN_WORK_PACKAGE_MATRIX.filter((wp) => wp.phase === 'PHASE_02_B03');
  assert.equal(phase01.length, 20);
  assert.equal(b02.length, 4);
  assert.equal(b03.length, 11);

  const wpIds = new Set(CITIZEN_WORK_PACKAGE_MATRIX.map((wp) => wp.wpId));
  assert.equal(wpIds.size, 35);

  const defectIds = CIT_D_DEFECT_REGISTER.map((d) => d.defectId);
  for (let i = 1; i <= 17; i += 1) {
    const expectedId = `CIT-D${String(i).padStart(2, '0')}`;
    assert.equal(defectIds.includes(expectedId as (typeof defectIds)[number]), true, `Missing ${expectedId}`);
  }

  // Honesty check: no API-dependent deliverable falsely claims live hosted acceptance or production release
  for (const row of CIT_D_DEFECT_REGISTER) {
    assert.notEqual(row.hostedAcceptance, 'PASS');
    if (row.hostedAcceptance === 'BLOCKED') {
      assert.ok(row.remainingBlocker && row.remainingBlocker.length > 0, `${row.defectId} must document remainingBlocker`);
    }
  }
});

