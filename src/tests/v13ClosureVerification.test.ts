import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DESIGN_TOKENS } from '../design-system/tokens/tokens';
import { createCitizenTheme } from '../design-system/theme/theme';
import appI18n, {
  SUPPORTED_LANGUAGES,
  getBcp47Locale,
  normalizeLanguageCode,
} from '../localization/i18next';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';
import {
  formatCurrencyBdt,
  formatCurrencyEur,
  formatDateTime,
  formatFileSize,
  formatNumber,
} from '../utilities/format';
import { ApiClientError } from '../api/client/httpClient';
import { buildSessionFromSupabasePayload } from '../api/client/managedAuthClient';
import {
  formatUserFacingApiError,
  parseJwtExpiryIso,
  validateAuthSession,
  validateCitizenPermissions,
  validateDashboardSummary,
  validateHostedHelpResponse,
} from '../api/contracts/runtimeValidators';
import type { ApiErrorCode } from '../api/contracts/types';

function makeSignedLookingJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

function listSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listSourceFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

test('Task 04 & Task 07: Shared Execution Master brand tokens, typography, and zero legacy green/font leftovers', () => {
  assert.equal(DESIGN_TOKENS.colors.brandPrimary, '#0B6258');
  assert.equal(DESIGN_TOKENS.colors.brandPrimaryHover, '#084B44');
  assert.equal(DESIGN_TOKENS.colors.brandPrimarySelected, '#E6F2F0');
  assert.equal(DESIGN_TOKENS.colors.surface, '#FFFFFF');
  assert.equal(DESIGN_TOKENS.colors.canvas, '#F5F7F9');
  assert.equal(DESIGN_TOKENS.colors.border, '#CBD5DC');
  assert.equal(DESIGN_TOKENS.spacing.unit, 4);

  const enTheme = createCitizenTheme('en');
  const bnTheme = createCitizenTheme('bn');
  const srTheme = createCitizenTheme('sr');

  assert.equal(enTheme.palette.primary.main, '#0B6258');
  assert.equal(enTheme.palette.primary.dark, '#084B44');
  assert.equal(enTheme.palette.background.default, '#F5F7F9');
  assert.ok(String(enTheme.typography.fontFamily).includes('Poppins'));
  assert.ok(String(bnTheme.typography.fontFamily).includes('Noto Sans Bengali'));
  assert.ok(String(srTheme.typography.fontFamily).includes('Noto Sans'));

  // Audit src/ for zero obsolete #0B6E4F / Plus Jakarta Sans / Public Sans (excluding this test file)
  const srcRoot = path.resolve(process.cwd(), 'src');
  const sourceFiles = listSourceFiles(srcRoot).filter(
    (filePath) => !filePath.endsWith('v13ClosureVerification.test.ts')
  );
  for (const filePath of sourceFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    assert.equal(
      /#0b6e4f/i.test(content),
      false,
      `Obsolete green primary #0B6E4F found in ${path.relative(process.cwd(), filePath)}`
    );
    assert.equal(
      /Plus Jakarta Sans|Public Sans/i.test(content),
      false,
      `Obsolete font reference found in ${path.relative(process.cwd(), filePath)}`
    );
  }
});

test('Task 05: Official national emblem SVG assets are stored locally with zero external hotlinks', () => {
  const bdSvgPath = path.resolve(process.cwd(), 'src/assets/emblems/bangladesh-national-emblem.svg');
  const rsSvgPath = path.resolve(process.cwd(), 'src/assets/emblems/serbia-coat-of-arms.svg');

  assert.ok(fs.existsSync(bdSvgPath), 'Bangladesh emblem SVG must exist locally');
  assert.ok(fs.existsSync(rsSvgPath), 'Serbia coat of arms SVG must exist locally');

  const bdSvg = fs.readFileSync(bdSvgPath, 'utf8');
  const rsSvg = fs.readFileSync(rsSvgPath, 'utf8');

  assert.ok(bdSvg.includes('<svg') && bdSvg.length > 5000);
  assert.ok(rsSvg.includes('<svg') && rsSvg.length > 5000);
  assert.equal(/https?:\/\/upload\.wikimedia\.org/i.test(bdSvg), false);
  assert.equal(/https?:\/\/upload\.wikimedia\.org/i.test(rsSvg), false);

  const brandComponent = fs.readFileSync(
    path.resolve(process.cwd(), 'src/design-system/components/BrandIdentity.tsx'),
    'utf8'
  );
  assert.ok(brandComponent.includes('bangladesh-national-emblem.svg'));
  assert.ok(brandComponent.includes('serbia-coat-of-arms.svg'));
  assert.equal(/https?:\/\//i.test(brandComponent), false, 'BrandIdentity must not hotlink remote images');
});

test('Task 06: Three-language i18next config disables silent English fallback and formats EN/BN/SR locales cleanly', async () => {
  assert.equal(appI18n.options.fallbackLng, false);
  const labelByCode = Object.fromEntries(
    SUPPORTED_LANGUAGES.map((entry) => [entry.code, entry.nativeLabel])
  );
  assert.equal(labelByCode.en, 'English');
  assert.equal(labelByCode.bn, 'বাংলা');
  assert.equal(labelByCode.sr, 'Српски');
  assert.equal(getBcp47Locale('en'), 'en');
  assert.equal(getBcp47Locale('bn'), 'bn-BD');
  assert.equal(getBcp47Locale('sr'), 'sr-Cyrl-RS');

  assert.equal(normalizeLanguageCode('sr-Cyrl-RS'), 'sr');
  assert.equal(normalizeLanguageCode('bn-BD'), 'bn');
  assert.equal(normalizeLanguageCode('en-GB'), 'en');

  await appI18n.changeLanguage('sr');
  assert.equal(appI18n.language, 'sr');
  assert.equal(appI18n.t('nav.signIn'), sr.nav.signIn);
  assert.notEqual(appI18n.t('nav.signIn'), en.nav.signIn);

  await appI18n.changeLanguage('bn');
  assert.equal(appI18n.language, 'bn');
  assert.equal(appI18n.t('nav.signIn'), bn.nav.signIn);

  await appI18n.changeLanguage('en');
  assert.equal(appI18n.language, 'en');
  assert.equal(appI18n.t('nav.signIn'), en.nav.signIn);

  // Locale-aware formatting across EN, BN, SR
  for (const lang of ['en', 'bn', 'sr'] as const) {
    assert.ok(formatNumber(12345, lang).length > 0);
    assert.ok(formatCurrencyBdt(1100, lang).length > 0);
    assert.ok(formatCurrencyEur(850, lang).length > 0);
    assert.ok(formatDateTime('2026-12-13T10:00:00Z', lang, false).length > 0);
    assert.ok(formatDateTime('2026-12-13T10:00:00Z', lang, true).length > 0);
    assert.ok(formatFileSize(1_500_000, lang).length > 0);
  }
});

test('Task 02 & Task 08: Managed Auth and runtime validators fail closed without JWT exp or backend permissions and reject malformed payloads', () => {
  const futureExp = Math.floor(Date.now() / 1000) + 3600;
  const pastExp = Math.floor(Date.now() / 1000) - 60;
  const validJwt = makeSignedLookingJwt({ sub: 'u1', exp: futureExp });
  const expiredJwt = makeSignedLookingJwt({ sub: 'u1', exp: pastExp });
  const noExpJwt = makeSignedLookingJwt({ sub: 'u1' });

  assert.ok(parseJwtExpiryIso(validJwt));
  assert.equal(parseJwtExpiryIso(noExpJwt), null);
  assert.equal(parseJwtExpiryIso('not-a-jwt'), null);

  // Rejects missing permissions (never fabricates default permissions)
  assert.throws(
    () =>
      buildSessionFromSupabasePayload(
        {
          access_token: validJwt,
          user: {
            id: 'usr-1',
            email: 'citizen@example.test',
            email_confirmed_at: '2026-12-12T00:00:00Z',
            app_metadata: { account_type: 'INDIVIDUAL' },
          },
        },
        'OW_CIT_AUTH_001'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'FORBIDDEN'
  );

  // Rejects missing expiry (never fabricates 55-minute lifetime)
  assert.throws(
    () =>
      buildSessionFromSupabasePayload(
        {
          access_token: noExpJwt,
          user: {
            id: 'usr-1',
            email: 'citizen@example.test',
            email_confirmed_at: '2026-12-12T00:00:00Z',
            app_metadata: {
              account_type: 'INDIVIDUAL',
              permissions: ['CITIZEN_PORTAL_ACCESS'],
            },
          },
        },
        'OW_CIT_AUTH_001'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_EXPIRED'
  );

  // Rejects expired JWT
  assert.throws(
    () =>
      buildSessionFromSupabasePayload(
        {
          access_token: expiredJwt,
          user: {
            id: 'usr-1',
            email: 'citizen@example.test',
            email_confirmed_at: '2026-12-12T00:00:00Z',
            app_metadata: {
              account_type: 'INDIVIDUAL',
              permissions: ['CITIZEN_PORTAL_ACCESS'],
            },
          },
        },
        'OW_CIT_AUTH_001'
      ),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_EXPIRED'
  );

  // Succeeds strictly when JWT exp is future and backend-signed permissions include CITIZEN_PORTAL_ACCESS
  const validSession = buildSessionFromSupabasePayload(
    {
      access_token: validJwt,
      user: {
        id: 'usr-valid-1',
        email: 'citizen@example.test',
        email_confirmed_at: '2026-12-12T00:00:00Z',
        app_metadata: {
          account_type: 'INDIVIDUAL',
          permissions: ['CITIZEN_PORTAL_ACCESS', 'MANAGE_INDIVIDUAL_APPLICATIONS'],
        },
      },
    },
    'OW_CIT_AUTH_001'
  );
  assert.equal(validSession.expiresAt, new Date(futureExp * 1000).toISOString());
  assert.deepEqual(validSession.user.permissions, [
    'CITIZEN_PORTAL_ACCESS',
    'MANAGE_INDIVIDUAL_APPLICATIONS',
  ]);

  // Runtime validators reject malformed shapes cleanly with UNEXPECTED_RESPONSE
  assert.deepEqual(validateCitizenPermissions(['CITIZEN_PORTAL_ACCESS', 'FAKE_PERM']), [
    'CITIZEN_PORTAL_ACCESS',
  ]);
  assert.throws(
    () => validateAuthSession({ accessToken: 'tok' }, 'OW_CIT_AUTH_001'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );
  assert.throws(
    () => validateDashboardSummary({ totalApplications: 'not-a-number' }, 'OW_CIT_DASH_001'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );
  assert.throws(
    () => validateHostedHelpResponse({ items: 'bad', total: 1 }, 'OW_CIT_PUBLIC_001'),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'UNEXPECTED_RESPONSE'
  );
});

test('Task 08: formatUserFacingApiError translates all error codes across EN/BN/SR without leaking raw technical strings', () => {
  const rawSecretError = new Error('TypeError: Cannot read properties of undefined at /internal/secret.ts:42');
  const codes: ApiErrorCode[] = [
    'NETWORK_ERROR',
    'UNEXPECTED_RESPONSE',
    'UNAUTHORIZED',
    'UNAUTHENTICATED',
    'SESSION_EXPIRED',
    'SESSION_REVOKED',
    'FORBIDDEN',
    'CONTACT_VERIFICATION_REQUIRED',
    'RECOVERY_INVALID_OR_EXPIRED',
    'RATE_LIMITED',
    'CONFLICT_REVISION',
    'UNAVAILABLE',
    'BACKEND_UNCONFIGURED',
    'VALIDATION_ERROR',
  ];

  for (const dict of [en, bn, sr]) {
    const rawFormatted = formatUserFacingApiError(rawSecretError, dict);
    assert.equal(rawFormatted.includes('TypeError'), false);
    assert.equal(rawFormatted.includes('/internal/secret.ts'), false);
    assert.ok(rawFormatted.trim().length > 0);

    for (const code of codes) {
      const apiErr = new ApiClientError({
        code,
        message: 'RAW_SQL_OR_STACK_TRACE_LEAK_TOKEN_999',
        operationId: 'OW_CIT_TEST',
        statusCode: 500,
      });
      const formatted = formatUserFacingApiError(apiErr, dict);
      assert.equal(
        formatted.includes('RAW_SQL_OR_STACK_TRACE_LEAK_TOKEN_999'),
        false,
        `Raw technical message leaked for code ${code}`
      );
      assert.ok(formatted.trim().length > 0);
    }
  }
});
