import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isValidApplicationRouteId } from '../app/configuration/sessionRules';
import {
  buildEvidenceRetrySignature,
  resolvePinnedOpenRequest,
  resolveStableEvidenceIdempotencyKey,
} from '../features/tracking/evidenceSubmissionState';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';
import type { EvidenceRequestItem } from '../api/contracts/types';

function makeRequest(
  overrides: Partial<EvidenceRequestItem> & Pick<EvidenceRequestItem, 'requestId' | 'status'>
): EvidenceRequestItem {
  return {
    applicationId: 'OWBD-2026-11809',
    createdAt: '2026-12-01T10:00:00Z',
    dueDate: '2026-12-15T10:00:00Z',
    office: 'BD_OFFICE',
    reasonEn: 'Upload clearer passport bio page.',
    reasonBn: 'পাসপোর্টের স্পষ্ট ছবি আপলোড করুন।',
    requiredSlots: ['DOC_PASSPORT_BIO'],
    allowReopenedCorrection: false,
    version: 1,
    ...overrides,
  };
}

test('isValidApplicationRouteId accepts valid IDs and rejects malformed or reserved route params', () => {
  assert.equal(isValidApplicationRouteId('OWBD-2026-10421'), true);
  assert.equal(isValidApplicationRouteId('app_abc-123.4'), true);

  assert.equal(isValidApplicationRouteId(''), false);
  assert.equal(isValidApplicationRouteId('   '), false);
  assert.equal(isValidApplicationRouteId(null), false);
  assert.equal(isValidApplicationRouteId(undefined), false);
  assert.equal(isValidApplicationRouteId('new'), false);
  assert.equal(isValidApplicationRouteId('NEW'), false);
  assert.equal(isValidApplicationRouteId('.'), false);
  assert.equal(isValidApplicationRouteId('..'), false);
  assert.equal(isValidApplicationRouteId('foo..bar'), false);
  assert.equal(isValidApplicationRouteId('foo/bar'), false);
  assert.equal(isValidApplicationRouteId('foo\\bar'), false);
  assert.equal(isValidApplicationRouteId('foo bar'), false);
  assert.equal(isValidApplicationRouteId('foo\nbar'), false);
  assert.equal(isValidApplicationRouteId('a'.repeat(129)), false);
  assert.equal(isValidApplicationRouteId('a'.repeat(128)), true);
});

test('evidence retry key stays stable for identical payload and rotates on any material change', () => {
  let seq = 0;
  const nextKey = () => `idem-key-${++seq}`;

  const baseSig = buildEvidenceRetrySignature({
    applicationId: 'OWBD-2026-11809',
    requestId: 'REQ-1',
    expectedVersion: 2,
    attachmentFileId: 'FILE-10',
    responseNote: 'Updated scan attached.',
  });

  const first = resolveStableEvidenceIdempotencyKey(null, baseSig, nextKey);
  assert.equal(first.key, 'idem-key-1');

  // Whitespace-only difference yields the exact same signature and reuses the key
  const sameSig = buildEvidenceRetrySignature({
    applicationId: ' OWBD-2026-11809 ',
    requestId: 'REQ-1',
    expectedVersion: 2,
    attachmentFileId: 'FILE-10',
    responseNote: '  Updated scan attached.  ',
  });
  const retry = resolveStableEvidenceIdempotencyKey(first, sameSig, nextKey);
  assert.equal(retry.key, 'idem-key-1');

  // Changing note, attachment, version, or requestId mints a fresh key
  const noteChanged = buildEvidenceRetrySignature({
    applicationId: 'OWBD-2026-11809',
    requestId: 'REQ-1',
    expectedVersion: 2,
    attachmentFileId: 'FILE-10',
    responseNote: 'Different note.',
  });
  assert.equal(resolveStableEvidenceIdempotencyKey(retry, noteChanged, nextKey).key, 'idem-key-2');

  const fileChanged = buildEvidenceRetrySignature({
    applicationId: 'OWBD-2026-11809',
    requestId: 'REQ-1',
    expectedVersion: 2,
    attachmentFileId: 'FILE-11',
    responseNote: 'Updated scan attached.',
  });
  assert.equal(resolveStableEvidenceIdempotencyKey(retry, fileChanged, nextKey).key, 'idem-key-3');

  const versionChanged = buildEvidenceRetrySignature({
    applicationId: 'OWBD-2026-11809',
    requestId: 'REQ-1',
    expectedVersion: 3,
    attachmentFileId: 'FILE-10',
    responseNote: 'Updated scan attached.',
  });
  assert.equal(resolveStableEvidenceIdempotencyKey(retry, versionChanged, nextKey).key, 'idem-key-4');

  const reqChanged = buildEvidenceRetrySignature({
    applicationId: 'OWBD-2026-11809',
    requestId: 'REQ-2',
    expectedVersion: 2,
    attachmentFileId: 'FILE-10',
    responseNote: 'Updated scan attached.',
  });
  assert.equal(resolveStableEvidenceIdempotencyKey(retry, reqChanged, nextKey).key, 'idem-key-5');
});

test('resolvePinnedOpenRequest preserves request binding across background refetches', () => {
  const reqA = makeRequest({ requestId: 'REQ-A', status: 'OPEN', version: 2 });
  const reqB = makeRequest({ requestId: 'REQ-B', status: 'OPEN', version: 1 });

  // No pin picks the first open request
  const initial = resolvePinnedOpenRequest([reqA, reqB], null, null);
  assert.equal(initial.status, 'MATCHED');
  if (initial.status === 'MATCHED') {
    assert.equal(initial.request.requestId, 'REQ-A');
  }

  // Reordering keeps REQ-A pinned instead of drifting to REQ-B
  const reordered = resolvePinnedOpenRequest([reqB, reqA], 'REQ-A', 2);
  assert.equal(reordered.status, 'MATCHED');
  if (reordered.status === 'MATCHED') {
    assert.equal(reordered.request.requestId, 'REQ-A');
  }

  // Closed or missing pinned request never silently falls back to REQ-B
  const closed = resolvePinnedOpenRequest(
    [reqB, makeRequest({ requestId: 'REQ-A', status: 'RESOLVED', version: 3 })],
    'REQ-A',
    2
  );
  assert.equal(closed.status, 'MISSING_OR_CLOSED');

  const missing = resolvePinnedOpenRequest([reqB], 'REQ-A', 2);
  assert.equal(missing.status, 'MISSING_OR_CLOSED');

  // Version drift is surfaced explicitly
  const drifted = resolvePinnedOpenRequest(
    [makeRequest({ requestId: 'REQ-A', status: 'OPEN', version: 3 }), reqB],
    'REQ-A',
    2
  );
  assert.equal(drifted.status, 'VERSION_CHANGED');
});

test('EN/BN/SR localization strings do not leak sample login codes or simulation recovery copy outside sandbox', () => {
  const sampleCodes = ['111111', '222222', '333333'];
  const locales = { en, bn, sr };

  for (const [lang, dict] of Object.entries(locales)) {
    for (const code of sampleCodes) {
      assert.equal(
        dict.auth.simulationCodePlaceholder.includes(code),
        false,
        `${lang}.auth.simulationCodePlaceholder must not expose ${code}`
      );
      assert.equal(
        dict.auth.simulationCodeHelper.includes(code),
        false,
        `${lang}.auth.simulationCodeHelper must not expose ${code}`
      );
    }

    assert.ok(
      dict.auth.recoveryOfficeGuidanceTitle.trim().length > 0,
      `${lang}.auth.recoveryOfficeGuidanceTitle must be non-empty`
    );
    assert.ok(
      dict.auth.recoveryOfficeGuidanceBody.trim().length > 0,
      `${lang}.auth.recoveryOfficeGuidanceBody must be non-empty`
    );
    assert.equal(
      /synthetic simulation/i.test(dict.auth.recoveryOfficeGuidanceTitle),
      false,
      `${lang}.auth.recoveryOfficeGuidanceTitle must not reference synthetic simulation`
    );
    assert.equal(
      /synthetic simulation/i.test(dict.auth.recoveryOfficeGuidanceBody),
      false,
      `${lang}.auth.recoveryOfficeGuidanceBody must not reference synthetic simulation`
    );
  }
});

test('receipt cache keys and blob URL cleanup guards are wired in source files', () => {
  const appDetail = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/tracking/ApplicationDetailPage.tsx'),
    'utf8'
  );
  const profile = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/profile/ProfilePage.tsx'),
    'utf8'
  );
  const reportViewer = fs.readFileSync(
    path.resolve(process.cwd(), 'src/design-system/components/ReportViewer.tsx'),
    'utf8'
  );
  const uploader = fs.readFileSync(
    path.resolve(process.cwd(), 'src/design-system/components/DocumentUploader.tsx'),
    'utf8'
  );
  const login = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/authentication/LoginPage.tsx'),
    'utf8'
  );
  const recovery = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/authentication/RecoveryPage.tsx'),
    'utf8'
  );

  assert.match(appDetail, /citizenQueryKeys\.paymentReceipt\(/);
  assert.match(profile, /citizenQueryKeys\.paymentReceipt\(/);
  assert.match(reportViewer, /blobUrlsToRevokeRef/);
  assert.match(reportViewer, /URL\.revokeObjectURL/);
  assert.match(uploader, /previewRequestSeqRef/);
  assert.ok(
    /SHOW_DEV_SANDBOX_HELPERS\s*\?\s*\(/.test(login) || !/devAccountsHeading|useIndividualDev/.test(login),
    'LoginPage must either gate dev helpers behind SHOW_DEV_SANDBOX_HELPERS or omit dev account helper panels completely'
  );
  assert.match(recovery, /appConfig\.useDevSandbox/);
});
