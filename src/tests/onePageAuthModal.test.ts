import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const ROOT = process.cwd();

test('One-Page Citizen Website: integrates Overview, Journey, Eligibility, Wellbeing, and FAQ with office-led Country Selection + Application hero', () => {
  const homeSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/public/PublicHomePage.tsx'),
    'utf8'
  );
  for (const sectionId of ['id="overview"', 'id="how-it-works"', 'id="eligibility"', 'id="wellbeing"', 'id="faq"']) {
    assert.equal(homeSrc.includes(sectionId), true, `PublicHomePage must define section ${sectionId}`);
  }
  assert.equal(homeSrc.includes('id="pathways"'), false, 'PublicHomePage must remove retired account-pathway registration cards');
  assert.equal(homeSrc.includes('WellbeingGuidesSection'), true, 'PublicHomePage must embed live WellbeingGuidesSection');
  assert.equal(homeSrc.includes("openAuthModal('register'"), false, 'PublicHomePage must not link to self-registration');
  assert.equal(homeSrc.includes("openAuthModal('login')"), true, 'PublicHomePage must open login inside AuthModal');
  assert.equal(homeSrc.includes("openAuthModal('activate')"), true, 'PublicHomePage must open claim activation inside AuthModal');
  assert.equal(homeSrc.includes('countrySelectionLabel'), true, 'PublicHomePage must render Country Selection');
  assert.equal(homeSrc.includes('applicationActionLabel'), true, 'PublicHomePage must render Application action');
  assert.equal(homeSrc.includes('/auth/activate'), true, 'PublicHomePage must preserve paid-case claim activation link');
});

test('Reference Auth Modal: AuthModal hosts Login, Activate/Claim, and Recovery (no self-registration) with EN/BN/SR parity', () => {
  const layoutSrc = fs.readFileSync(path.join(ROOT, 'src/app/layouts/PublicLayout.tsx'), 'utf8');
  const routerSrc = fs.readFileSync(path.join(ROOT, 'src/app/router/AppRouter.tsx'), 'utf8');
  assert.equal(layoutSrc.includes("openAuthModal('login')"), true, 'PublicLayout must open login in AuthModal');
  assert.equal(layoutSrc.includes("openAuthModal('activate')"), true, 'PublicLayout must open activate in AuthModal');
  assert.equal(routerSrc.includes('<AuthModalProvider>'), true, 'AppRouter must wrap PublicLayout in AuthModalProvider');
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
  const shellSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/authentication/AuthModalShell.tsx'),
    'utf8'
  );
  assert.equal(shellSrc.includes('ArrowBackIcon'), true);
  assert.equal(shellSrc.includes('CloseIcon'), true);
  assert.equal(shellSrc.includes('ArrowForwardIcon'), true);

  for (const key of [
    'forgotDetailsPrompt',
    'recoverAccountAction',
    'loginIdentifierPlaceholder',
    'passwordPlaceholder',
    'modalBackLabel',
    'modalCloseLabel',
  ] as const) {
    assert.ok(en.auth[key].trim().length > 0, `en.auth.${key} missing`);
    assert.ok(bn.auth[key].trim().length > 0, `bn.auth.${key} missing`);
    assert.ok(sr.auth[key].trim().length > 0, `sr.auth.${key} missing`);
  }
});
