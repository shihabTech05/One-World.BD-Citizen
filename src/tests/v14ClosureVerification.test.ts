import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildSessionFromSupabasePayload,
  mapSupabaseUserToCitizenProfile,
} from '../api/client/managedAuthClient';
import {
  B01_ACCEPTANCE_MATRIX,
  evaluateB01ReleaseGate,
} from '../api/contracts/acceptanceMatrix';
import { CITIZEN_API_OPERATIONS } from '../api/contracts/operations';
import {
  validateAuthUserProfile,
  validateAuthorizedDocumentPreview,
  validateAuthorizedReportDownload,
  validateCitizenApplication,
  validateCompanyRosterCitizen,
  validateNotificationItem,
  validatePaymentOrder,
  validateReferenceDataset,
  validateVerificationReport,
  validateWellbeingArticles,
} from '../api/contracts/runtimeValidators';
import { APP_REVISION, APP_VERSION } from '../app/configuration/env';
import {
  hasAccountPermission,
  isAuthoritativeUserScopeConsistent,
  isPortalPathAllowedForUser,
} from '../app/configuration/sessionRules';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';
import {
  isSerbianMissingBackendTranslation,
  selectDisplayName,
  selectLocalizedStringList,
  selectLocalizedText,
} from '../utilities/localizeRecord';

const WORKSPACE_ROOT = process.cwd();

function collectFiles(dirPath: string, extensions: readonly string[]): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

test('V1.4 Fix 01: public deployment directory contains zero internal ledgers, SQL artifacts, or leaked synthetic credentials', () => {
  const publicDir = path.join(WORKSPACE_ROOT, 'public');
  assert.equal(
    fs.existsSync(path.join(publicDir, 'assets', 'aistudio')),
    false,
    'public/assets/aistudio must not exist'
  );

  const publicFiles = collectFiles(publicDir, ['.txt', '.sql', '.json', '.md', '.js', '.html', '.bundle']);
  for (const file of publicFiles) {
    assert.equal(
      /ledger|aistudio|\.sql$|\.bundle$/i.test(file),
      false,
      `Forbidden internal artifact in public/: ${file}`
    );
  }

  // Ensure ActivateClaimPage and localization dictionaries do not contain leaked synthetic test identities
  const sensitiveFiles = [
    path.join(WORKSPACE_ROOT, 'src/features/authentication/ActivateClaimPage.tsx'),
    path.join(WORKSPACE_ROOT, 'src/localization/en.ts'),
    path.join(WORKSPACE_ROOT, 'src/localization/bn.ts'),
    path.join(WORKSPACE_ROOT, 'src/localization/sr.ts'),
  ];
  const forbiddenPatterns = [
    'CLM-2026-9910',
    'E07219482',
    'nabila.rahman@example.test',
    'ariful.islam@example.test',
    'rep@dhakatalent.example.test',
    'dev-synthetic-pass',
    'OWBD-CIT-10421',
  ];
  for (const file of sensitiveFiles) {
    const text = fs.readFileSync(file, 'utf8');
    for (const forbidden of forbiddenPatterns) {
      assert.equal(
        text.includes(forbidden),
        false,
        `Leaked synthetic identity "${forbidden}" found in ${path.relative(WORKSPACE_ROOT, file)}`
      );
    }
  }
});

test('V1.4 Fix 02: authoritative authentication strictly rejects user_metadata privilege claims, missing account_type, and cross-scope anomalies', () => {
  // Missing authoritative app_metadata.account_type must fail closed (never default to INDIVIDUAL)
  assert.throws(
    () =>
      mapSupabaseUserToCitizenProfile({
        id: 'u-no-type',
        email: 'citizen@example.com',
        email_confirmed_at: '2026-12-13T00:00:00Z',
        app_metadata: { permissions: ['CITIZEN_PORTAL_ACCESS'] },
        user_metadata: { accountType: 'COMPANY', companyId: 'forged-company' },
      }),
    /account_type/i
  );

  // COMPANY account missing authoritative app_metadata.company_id must fail closed even if user_metadata supplies companyId
  assert.throws(
    () =>
      mapSupabaseUserToCitizenProfile({
        id: 'u-comp-no-id',
        email: 'rep@example.com',
        email_confirmed_at: '2026-12-13T00:00:00Z',
        app_metadata: {
          account_type: 'COMPANY',
          permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'],
        },
        user_metadata: { companyId: 'spoofed-comp-id' },
      }),
    /company_id/i
  );

  // INDIVIDUAL account carrying company_id in app_metadata must fail closed
  assert.throws(
    () =>
      mapSupabaseUserToCitizenProfile({
        id: 'u-ind-with-comp',
        email: 'ind@example.com',
        email_confirmed_at: '2026-12-13T00:00:00Z',
        app_metadata: {
          account_type: 'INDIVIDUAL',
          company_id: 'comp-1',
          permissions: ['CITIZEN_PORTAL_ACCESS'],
        },
      }),
    /must not carry an authoritative company_id/i
  );

  // Cross-scope permissions must fail closed during session build and DTO validation
  assert.throws(
    () =>
      buildSessionFromSupabasePayload(
        {
          access_token: 'jwt-token',
          expires_in: 3600,
          user: {
            id: 'u-ind-bad-perm',
            email: 'ind@example.com',
            email_confirmed_at: '2026-12-13T00:00:00Z',
            app_metadata: {
              account_type: 'INDIVIDUAL',
              permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'],
            },
          },
        },
        'OW_CIT_AUTH_001'
      ),
    /incompatible company roster permissions/i
  );

  assert.throws(
    () =>
      validateAuthUserProfile(
        {
          userId: 'u-comp-missing-id',
          accountType: 'COMPANY',
          fullNameEn: 'Company Rep',
          fullNameBn: 'কোম্পানি প্রতিনিধি',
          email: 'rep@example.com',
          phone: '+8801712345678',
          emailVerified: true,
          phoneVerified: true,
          accountActivated: true,
          preferredLanguage: 'en',
          permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'],
        },
        'OW_CIT_AUTH_005'
      ),
    /authoritative companyId/i
  );

  // sessionRules fail-closed consistency checks
  assert.equal(
    isAuthoritativeUserScopeConsistent({
      accountType: 'COMPANY',
      permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'],
    }),
    false
  );
  assert.equal(
    hasAccountPermission(
      {
        accountType: 'COMPANY',
        permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_COMPANY_ROSTER'],
      },
      'MANAGE_COMPANY_ROSTER'
    ),
    false
  );
  assert.equal(
    isPortalPathAllowedForUser(
      {
        accountType: 'INDIVIDUAL',
        companyId: 'leaked-comp',
        permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_INDIVIDUAL_APPLICATIONS'],
      },
      '/portal/individual'
    ),
    false
  );
});

test('V1.4 Fix 03: session lifecycle enforces memory-only tokens, global logout scope, and cross-tab expiry propagation', () => {
  const managedAuthSrc = fs.readFileSync(
    path.join(WORKSPACE_ROOT, 'src/api/client/managedAuthClient.ts'),
    'utf8'
  );
  const authProviderSrc = fs.readFileSync(
    path.join(WORKSPACE_ROOT, 'src/app/providers/AuthProvider.tsx'),
    'utf8'
  );
  const citizenApiSrc = fs.readFileSync(
    path.join(WORKSPACE_ROOT, 'src/api/endpoints/citizenApi.ts'),
    'utf8'
  );

  assert.match(managedAuthSrc, /\/auth\/v1\/logout\?scope=global/);
  assert.equal(/(localStorage|sessionStorage)\s*\./.test(managedAuthSrc), false);
  assert.equal(/(localStorage|sessionStorage)\s*\./.test(authProviderSrc), false);
  assert.match(authProviderSrc, /SESSION_EXPIRED/);
  assert.match(authProviderSrc, /BroadcastChannel/);
  // Managed auth / Supabase Edge API routes must NOT call nonexistent /auth/v1/user on Edge Functions
  assert.match(citizenApiSrc, /isSupabaseEdgeApiBaseUrl/);
});

test('V1.4 Fix 04 & Fix 06: 100% of applicable remote API calls use runtime validators and zero UI files render raw error.message', () => {
  assert.equal(Object.keys(CITIZEN_API_OPERATIONS).length, 36);

  const citizenApiSrc = fs.readFileSync(
    path.join(WORKSPACE_ROOT, 'src/api/endpoints/citizenApi.ts'),
    'utf8'
  );
  // Every non-void executeRemoteHttpRequest<T> call must specify responseValidator
  const remoteCallMatches = citizenApiSrc.match(/executeRemoteHttpRequest<[^>]+>\(\{[\s\S]*?\}\);/g) ?? [];
  const nonVoidCalls = remoteCallMatches.filter((call) => !call.startsWith('executeRemoteHttpRequest<void>'));
  assert.ok(nonVoidCalls.length >= 25, `Expected >=25 non-void remote calls, found ${nonVoidCalls.length}`);
  for (const call of nonVoidCalls) {
    assert.match(
      call,
      /responseValidator\s*:/,
      `Missing responseValidator in citizenApi remote call:\n${call.slice(0, 180)}`
    );
  }

  // Verify zero raw error.message rendering in UI feature and design-system files
  const uiFiles = [
    ...collectFiles(path.join(WORKSPACE_ROOT, 'src/features'), ['.ts', '.tsx']),
    ...collectFiles(path.join(WORKSPACE_ROOT, 'src/design-system'), ['.ts', '.tsx']),
  ];
  for (const file of uiFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /\.message\b/.test(content),
      false,
      `Raw .message access found in UI file ${path.relative(WORKSPACE_ROOT, file)}`
    );
  }

  // Spot-check newly added DTO validators (valid + malformed rejection)
  assert.throws(() => validateReferenceDataset({ divisions: 'bad' }, 'OW_CIT_REF_001'));
  assert.ok(
    validateReferenceDataset(
      {
        divisions: [{ code: 'DHK', nameEn: 'Dhaka', nameBn: 'ঢাকা' }],
        districts: [{ code: 'DHK-01', divisionCode: 'DHK', nameEn: 'Dhaka', nameBn: 'ঢাকা' }],
        upazilas: [],
        trades: [{ code: 'WELD', labelEn: 'Welder', labelBn: 'ওয়েল্ডার' }],
        serbiaCities: [{ code: 'BG', labelEn: 'Belgrade', labelBn: 'বেলগ্রেড' }],
        documentSlots: [
          { slotCode: 'DOC_PASSPORT_BIO', required: true, acceptedMimeTypes: ['application/pdf'], maxSizeMb: 5 },
        ],
      },
      'OW_CIT_REF_001'
    )
  );

  assert.throws(() => validateWellbeingArticles([{ articleId: 'a1' }], 'OW_CIT_PUBLIC_001'));
  assert.throws(() => validateCompanyRosterCitizen({ citizenId: 'c1' }, 'OW_CIT_COMP_002'));
  assert.throws(() => validatePaymentOrder({ paymentId: 'p1', amountBdt: 'bad' }, 'OW_CIT_PAY_001'));
  assert.throws(() => validateVerificationReport({ reportId: 'r1' }, 'OW_CIT_REP_001'));
  assert.throws(() => validateAuthorizedReportDownload({ contentText: 'x' }, 'OW_CIT_REP_002'));
  assert.throws(() => validateAuthorizedDocumentPreview({ documentId: 'd1' }, 'OW_CIT_APP_008'));
  assert.throws(() => validateCitizenApplication({ applicationId: 'a1' }, 'OW_CIT_APP_001'));
  assert.throws(() => validateNotificationItem({ notificationId: 'n1' }, 'OW_CIT_NOTIF_001'));
});

test('V1.4 Fix 05: complete EN/BN/SR parity, zero binary EN/BN UI branches, and honest Serbian backend fallback', () => {
  const enKeys = flattenKeys(en as unknown as Record<string, unknown>);
  const bnKeys = flattenKeys(bn as unknown as Record<string, unknown>);
  const srKeys = flattenKeys(sr as unknown as Record<string, unknown>);

  assert.deepEqual(bnKeys, enKeys, 'Bangla keys must match English keys 100%');
  assert.deepEqual(srKeys, enKeys, 'Serbian keys must match English keys 100%');
  assert.ok(enKeys.length >= 486, `Expected >=486 localization keys, got ${enKeys.length}`);

  // Zero binary language === 'bn' or 'en' branches in features/design-system/app (excluding theme.ts font selector)
  const uiFiles = [
    ...collectFiles(path.join(WORKSPACE_ROOT, 'src/features'), ['.ts', '.tsx']),
    ...collectFiles(path.join(WORKSPACE_ROOT, 'src/design-system'), ['.ts', '.tsx']),
    ...collectFiles(path.join(WORKSPACE_ROOT, 'src/app'), ['.ts', '.tsx']),
  ].filter((f) => !f.endsWith(path.join('theme', 'theme.ts')));

  for (const file of uiFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /language\s*[=!]==?\s*'(en|bn)'/.test(content),
      false,
      `Binary EN/BN branch found in ${path.relative(WORKSPACE_ROOT, file)}`
    );
  }

  // Verify localizeRecord helper behavior
  assert.equal(selectLocalizedText('sr', { en: 'Official Notice', bn: 'বিজ্ঞপ্তি', sr: 'Званично обавештење' }), 'Званично обавештење');
  assert.equal(selectLocalizedText('sr', { en: 'Official Notice', bn: 'বিজ্ঞপ্তি' }), 'Official Notice');
  assert.equal(selectLocalizedText('bn', { en: 'Official Notice', bn: 'বিজ্ঞপ্তি' }), 'বিজ্ঞপ্তি');
  assert.deepEqual(selectLocalizedStringList('sr', { en: ['Point A'], bn: ['পয়েন্ট ক'] }), ['Point A']);
  assert.equal(selectDisplayName('sr', 'Ariful Islam', 'আরিফুল ইসলাম'), 'Ariful Islam');
  assert.equal(selectDisplayName('bn', 'Ariful Islam', 'আরিফুল ইসলাম'), 'আরিফুল ইসলাম');
  assert.equal(isSerbianMissingBackendTranslation('sr', undefined), true);
  assert.equal(isSerbianMissingBackendTranslation('sr', 'Српски текст'), false);
  assert.equal(isSerbianMissingBackendTranslation('en', undefined), false);
});

test('V1.4 Fix 07: national emblems are locally bundled official SVGs with zero external hotlinks and intact aspect ratios', () => {
  const bdSvgPath = path.join(WORKSPACE_ROOT, 'src/assets/emblems/bangladesh-national-emblem.svg');
  const srSvgPath = path.join(WORKSPACE_ROOT, 'src/assets/emblems/serbia-coat-of-arms.svg');

  assert.equal(fs.existsSync(bdSvgPath), true);
  assert.equal(fs.existsSync(srSvgPath), true);

  const bdSvg = fs.readFileSync(bdSvgPath, 'utf8');
  const srSvg = fs.readFileSync(srSvgPath, 'utf8');

  assert.match(bdSvg, /<svg[^>]+viewBox="0 0 132\.29167 132\.29167"/);
  assert.match(srSvg, /<svg[^>]+viewBox="0 0 214\.1 423\.75"/);
  assert.equal(/https?:\/\/upload\.wikimedia\.org/i.test(bdSvg), false);
  assert.equal(/https?:\/\/upload\.wikimedia\.org/i.test(srSvg), false);

  const brandIdentitySrc = fs.readFileSync(
    path.join(WORKSPACE_ROOT, 'src/design-system/components/BrandIdentity.tsx'),
    'utf8'
  );
  assert.match(brandIdentitySrc, /BRAND_EMBLEM_PROVENANCE/);
  assert.match(brandIdentitySrc, /objectFit:\s*'contain'/);
});

test('V1.4 Fix 08: release metadata version is synchronized and B01 release gate refuses acceptance when mandatory hosted checks are BLOCKED or SKIPPED', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(WORKSPACE_ROOT, 'package.json'), 'utf8')) as { version: string };
  assert.equal(pkg.version, '3.2.2');
  assert.equal(APP_VERSION, 'R3.2.2');
  assert.equal(APP_REVISION, 'B01-V1.6');

  const blockedGate = evaluateB01ReleaseGate({
    localUnitAndSecurity: 'PASS',
    hostedPublicHelpContract: 'PASS',
    hostedProductionApiAvailability: 'BLOCKED',
    hostedManagedAuthFlows: 'SKIPPED',
    hostedSessionRestoreAndLogout: 'BLOCKED',
  });
  assert.equal(blockedGate.completeHostedAcceptanceAllowed, false);
  assert.equal(blockedGate.overallStatus, 'BLOCKED_PENDING_HOSTED_BACKEND');
  assert.equal(blockedGate.blockingReasons.length, 3);

  const failedGate = evaluateB01ReleaseGate({
    localUnitAndSecurity: 'PASS',
    hostedPublicHelpContract: 'PASS',
    hostedProductionApiAvailability: 'FAIL',
    hostedManagedAuthFlows: 'BLOCKED',
    hostedSessionRestoreAndLogout: 'BLOCKED',
  });
  assert.equal(failedGate.completeHostedAcceptanceAllowed, false);
  assert.equal(failedGate.overallStatus, 'FAILED');
  assert.equal(failedGate.blockingReasons.length, 1);

  const passedGate = evaluateB01ReleaseGate({
    localUnitAndSecurity: 'PASS',
    hostedPublicHelpContract: 'PASS',
    hostedProductionApiAvailability: 'PASS',
    hostedManagedAuthFlows: 'PASS',
    hostedSessionRestoreAndLogout: 'PASS',
  });
  assert.equal(passedGate.completeHostedAcceptanceAllowed, true);
  assert.equal(passedGate.overallStatus, 'ACCEPTED');
  assert.equal(passedGate.blockingReasons.length, 0);

  assert.ok(B01_ACCEPTANCE_MATRIX.length >= 6);
});
