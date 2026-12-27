import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildAuthRoutePath,
  goBackLocalAuthModalState,
  openLocalAuthModalState,
  parseActivateDeepLinkParams,
  parseRecoveryDeepLinkParams,
  resolveAuthModeFromPath,
  switchLocalAuthModalState,
} from '../features/authentication/authModalState';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const ROOT = process.cwd();

test('One-Page Citizen Website: integrates Overview, Journey, Eligibility, and Wellbeing with office-led Country Selection + Application hero', () => {
  const homeSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/public/PublicHomePage.tsx'),
    'utf8'
  );
  for (const sectionId of ['id="overview"', 'id="how-it-works"', 'id="eligibility"', 'id="wellbeing"']) {
    assert.equal(homeSrc.includes(sectionId), true, `PublicHomePage must define section ${sectionId}`);
  }
  assert.equal(homeSrc.includes('id="pathways"'), false, 'PublicHomePage must remove retired account-pathway registration cards');
  assert.equal(homeSrc.includes('WellbeingGuidesSection'), true, 'PublicHomePage must embed live WellbeingGuidesSection');
  assert.equal(homeSrc.includes("openAuthModal('register'"), false, 'PublicHomePage must not link to self-registration');
  assert.equal(homeSrc.includes("openAuthModal('login')"), true, 'PublicHomePage must open login inside AuthModal');
  assert.equal(homeSrc.includes("openAuthModal('activate')"), false, 'PublicHomePage must remove legacy Activate/Claim and Activate Account entry points');
  assert.equal(homeSrc.includes('countrySelectionLabel'), true, 'PublicHomePage must render Country Selection');
  assert.equal(homeSrc.includes('applicationActionLabel'), true, 'PublicHomePage must render Application action');
  assert.equal(homeSrc.includes('/auth/activate'), false, 'PublicHomePage must not expose legacy /auth/activate link');
  assert.equal(en.publicHome.eligItem4.toLowerCase().includes('passport photo'), false, 'EN What to bring must omit extra mandatory passport photo wording');
  assert.equal(bn.publicHome.eligItem4.includes('পাসপোর্ট ছবি'), false, 'BN What to bring must omit extra mandatory passport photo wording');
  assert.equal(sr.publicHome.eligItem4.toLowerCase().includes('фотографија за пасош'), false, 'SR What to bring must omit extra mandatory passport photo wording');
});

test('Reference Auth Modal: AuthModal hosts Login, retired Activate route handling, and Recovery (no self-registration) with EN/BN/SR parity', () => {
  const layoutSrc = fs.readFileSync(path.join(ROOT, 'src/app/layouts/PublicLayout.tsx'), 'utf8');
  const routerSrc = fs.readFileSync(path.join(ROOT, 'src/app/router/AppRouter.tsx'), 'utf8');
  assert.equal(layoutSrc.includes("openAuthModal('login')"), true, 'PublicLayout must open login in AuthModal');
  assert.equal(layoutSrc.includes("openAuthModal('activate')"), false, 'PublicLayout must remove legacy Activate / Claim entry points');
  assert.equal(layoutSrc.includes('/auth/activate'), false, 'PublicLayout must not expose legacy /auth/activate link');
  assert.equal(routerSrc.includes('<AuthModalProvider>'), true, 'AppRouter must wrap PublicLayout in AuthModalProvider');
  assert.equal(routerSrc.includes('<Route path="/auth/activate"'), true, 'AppRouter must keep retired /auth/activate safely handled');
  assert.equal(routerSrc.includes('<LoginPage'), false, 'AppRouter must not render standalone LoginPage');
  assert.equal(routerSrc.includes('<ActivateClaimPage'), false, 'AppRouter must not render standalone ActivateClaimPage');
  assert.equal(routerSrc.includes('<RecoveryPage'), false, 'AppRouter must not render standalone RecoveryPage');

  const modalSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/authentication/AuthModal.tsx'),
    'utf8'
  );
  assert.equal(modalSrc.includes("mode === 'login'"), true);
  assert.equal(modalSrc.includes("mode === 'register'"), false, 'AuthModal must not mount RegisterPage');
  assert.equal(modalSrc.includes("mode === 'activate'"), true);
  assert.equal(modalSrc.includes("mode === 'recovery'"), true);
  assert.equal(modalSrc.includes('initialIdentifier={options.initialIdentifier}'), true);
  assert.equal(modalSrc.includes('maxWidth: 560'), true);
  const shellSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/authentication/AuthModalShell.tsx'),
    'utf8'
  );
  assert.equal(shellSrc.includes('ArrowBackIcon'), true);
  assert.equal(shellSrc.includes('CloseIcon'), true);
  assert.equal(shellSrc.includes('ArrowForwardIcon'), true);
  assert.ok(
    shellSrc.includes("type={formId ? 'submit' : 'button'}"),
    'Form-backed login actions must keep native submit behavior'
  );
  const cancelDefaultIndex = shellSrc.indexOf('event.preventDefault();');
  const callbackIndex = shellSrc.indexOf('onSubmitClick?.();');
  assert.ok(
    cancelDefaultIndex >= 0 && callbackIndex > cancelDefaultIndex,
    'Navigation callbacks must cancel the current click before a form transition'
  );

  for (const key of [
    'forgotDetailsPrompt',
    'recoverAccountAction',
    'loginIdentifierPlaceholder',
    'passwordPlaceholder',
    'modalBackLabel',
    'modalCloseLabel',
    'claimSignInAction',
    'activationTokenLabel',
    'activationTokenPlaceholder',
    'activationTokenHelper',
  ] as const) {
    assert.ok(en.auth[key].trim().length > 0, `en.auth.${key} missing`);
    assert.ok(bn.auth[key].trim().length > 0, `bn.auth.${key} missing`);
    assert.ok(sr.auth[key].trim().length > 0, `sr.auth.${key} missing`);
  }
});

test('Auth Modal Behavior: route resolution, local open/switch/back history, and direct route path building', () => {
  assert.equal(resolveAuthModeFromPath('/auth/login'), 'login');
  assert.equal(resolveAuthModeFromPath('/auth/activate/'), 'activate');
  assert.equal(resolveAuthModeFromPath('/auth/recovery'), 'recovery');
  assert.equal(resolveAuthModeFromPath('/auth/register'), null);
  assert.equal(resolveAuthModeFromPath('/'), null);
  assert.equal(resolveAuthModeFromPath('/wellbeing'), null);

  assert.equal(buildAuthRoutePath('login'), '/auth/login');
  assert.equal(buildAuthRoutePath('activate'), '/auth/activate');
  assert.equal(buildAuthRoutePath('recovery'), '/auth/recovery');

  // Local open -> switch -> switch -> back -> back -> close
  const s1 = openLocalAuthModalState('login');
  assert.equal(s1.mode, 'login');
  assert.deepEqual(s1.history, []);

  const s2 = switchLocalAuthModalState(s1, 'recovery');
  assert.equal(s2.mode, 'recovery');
  assert.deepEqual(s2.history, ['login']);

  const s3 = switchLocalAuthModalState(s2, 'login', { initialIdentifier: 'citizen@example.org' });
  assert.equal(s3.mode, 'login');
  assert.deepEqual(s3.history, ['login', 'recovery']);
  assert.equal(s3.options.initialIdentifier, 'citizen@example.org');

  // Switching to same mode is idempotent on history
  const s3Same = switchLocalAuthModalState(s3, 'login', { initialIdentifier: 'citizen@example.org' });
  assert.deepEqual(s3Same.history, ['login', 'recovery']);

  const back1 = goBackLocalAuthModalState(s3);
  assert.ok(back1);
  assert.equal(back1.mode, 'recovery');
  assert.deepEqual(back1.history, ['login']);

  const back2 = goBackLocalAuthModalState(back1);
  assert.ok(back2);
  assert.equal(back2.mode, 'login');
  assert.deepEqual(back2.history, []);

  const closed = goBackLocalAuthModalState(back2);
  assert.equal(closed, null);
});

test('Auth Deep-Link Behavior: Activate preserves case-sensitive opaque tokens in connected mode vs uppercase in sandbox, and Recovery handles expired/valid tokens', () => {
  // Connected A19 mode must NEVER uppercase opaque tokens and must ignore sandbox-only query params
  const connectedParams = parseActivateDeepLinkParams(
    '?token=AbCdEf_12345-Zz&passport=a12345678&email=user@example.org',
    false
  );
  assert.equal(connectedParams.claimCode, 'AbCdEf_12345-Zz');
  assert.equal(connectedParams.passport, '');
  assert.equal(connectedParams.email, '');
  assert.equal(connectedParams.expired, false);
  assert.equal(connectedParams.invalid, false);

  // Connected fallback when claimCode param is present must also stay case-sensitive
  const connectedFallback = parseActivateDeepLinkParams('?claimCode=tok_MixEdCaSe99&expired=1', false);
  assert.equal(connectedFallback.claimCode, 'tok_MixEdCaSe99');
  assert.equal(connectedFallback.expired, true);

  // Sandbox mode uppercases claimCode and passport
  const sandboxParams = parseActivateDeepLinkParams(
    '?claimCode=clm-2026-1001&passport=bg1234567&email=test@example.org&status=invalid',
    true
  );
  assert.equal(sandboxParams.claimCode, 'CLM-2026-1001');
  assert.equal(sandboxParams.passport, 'BG1234567');
  assert.equal(sandboxParams.email, 'test@example.org');
  assert.equal(sandboxParams.invalid, true);

  // Recovery deep link with valid future expiry enters CONFIRM
  const now = Date.parse('2026-12-22T12:00:00Z');
  const validRec = parseRecoveryDeepLinkParams(
    '?token=rec_Tok_987&identifier=user%40example.org&expiresAt=2026-12-22T12:08:00Z',
    now
  );
  assert.equal(validRec.initialStep, 'CONFIRM');
  assert.equal(validRec.token, 'rec_Tok_987');
  assert.equal(validRec.identifier, 'user@example.org');
  assert.equal(validRec.initialSecondsLeft, 480);
  assert.equal(validRec.expired, false);

  // Recovery deep link with past expiry drops token and enters REQUEST with expired=true
  const expiredRec = parseRecoveryDeepLinkParams(
    '?token=rec_Old_123&identifier=user%40example.org&expiresAt=2026-12-22T11:55:00Z',
    now
  );
  assert.equal(expiredRec.initialStep, 'REQUEST');
  assert.equal(expiredRec.token, '');
  assert.equal(expiredRec.expired, true);

  // Recovery deep link with error=invalid drops token and sets invalid=true
  const invalidRec = parseRecoveryDeepLinkParams('?token=bad_tok&error=invalid', now);
  assert.equal(invalidRec.initialStep, 'REQUEST');
  assert.equal(invalidRec.token, '');
  assert.equal(invalidRec.invalid, true);
});

test('Auth Modal Helpers: formatRecoveryCountdown formats MM:SS, HH:MM:SS, and clamps negatives', async () => {
  const { formatRecoveryCountdown } = await import('../features/authentication/authModalState');
  assert.equal(formatRecoveryCountdown(-5), '00:00');
  assert.equal(formatRecoveryCountdown(0), '00:00');
  assert.equal(formatRecoveryCountdown(65), '01:05');
  assert.equal(formatRecoveryCountdown(599), '09:59');
  assert.equal(formatRecoveryCountdown(3661), '1:01:01');
  assert.equal(formatRecoveryCountdown(7200), '2:00:00');
});

test('Login Identifier Suggestions: stores only bounded unique non-secret identifiers and merges sandbox options cleanly', async () => {
  const {
    buildLoginSuggestions,
    loadRecentLoginIdentifiers,
    removeRecentLoginIdentifier,
    saveRecentLoginIdentifier,
    sanitizeStoredLoginIdentifier,
  } = await import('../features/authentication/loginSuggestions');

  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
    key: () => null,
    get length() {
      return store.size;
    },
  } as Storage;

  assert.equal(sanitizeStoredLoginIdentifier('   '), null);
  assert.equal(sanitizeStoredLoginIdentifier('has space@example.org'), null);
  assert.equal(sanitizeStoredLoginIdentifier('eyJhbGciOiJIUzI1NiJ9.payload.sig'), null);
  assert.equal(sanitizeStoredLoginIdentifier('  citizen@example.org  '), 'citizen@example.org');

  saveRecentLoginIdentifier('user1@example.org', mockStorage);
  saveRecentLoginIdentifier('user2@example.org', mockStorage);
  saveRecentLoginIdentifier('USER1@example.org', mockStorage);
  assert.deepEqual(loadRecentLoginIdentifiers(mockStorage), ['USER1@example.org', 'user2@example.org']);

  for (let i = 3; i <= 7; i += 1) {
    saveRecentLoginIdentifier(`user${i}@example.org`, mockStorage);
  }
  assert.equal(loadRecentLoginIdentifiers(mockStorage).length, 5);

  const merged = buildLoginSuggestions(loadRecentLoginIdentifiers(mockStorage), [
    { value: 'sandbox@example.test', label: 'Sandbox', group: 'sandbox' },
    { value: 'user7@example.org', label: 'Dup', group: 'sandbox' },
  ]);
  assert.equal(merged[0].value, 'sandbox@example.test');
  assert.equal(merged[0].group, 'sandbox');
  assert.equal(
    merged.filter((m) => m.value.toLowerCase() === 'user7@example.org').length,
    1,
    'Merged suggestions must deduplicate case-insensitively'
  );

  removeRecentLoginIdentifier('user7@example.org', mockStorage);
  assert.equal(
    loadRecentLoginIdentifiers(mockStorage).some((x) => x.toLowerCase() === 'user7@example.org'),
    false
  );

  for (const key of ['recentAccountsLabel', 'sandboxAccountsLabel', 'removeSuggestionLabel'] as const) {
    assert.ok(en.auth[key].trim().length > 0, `en.auth.${key} missing`);
    assert.ok(bn.auth[key].trim().length > 0, `bn.auth.${key} missing`);
    assert.ok(sr.auth[key].trim().length > 0, `sr.auth.${key} missing`);
  }
});
