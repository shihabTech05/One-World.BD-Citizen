import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

const ROOT = process.cwd();

test('One-Page Citizen Website: integrates Overview, Journey, Eligibility, Pathways, Wellbeing, and FAQ in PublicHomePage', () => {
  const homeSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/public/PublicHomePage.tsx'),
    'utf8'
  );
  for (const sectionId of ['id="overview"', 'id="how-it-works"', 'id="eligibility"', 'id="pathways"', 'id="wellbeing"', 'id="faq"']) {
    assert.equal(homeSrc.includes(sectionId), true, `PublicHomePage must define section ${sectionId}`);
  }
  assert.equal(homeSrc.includes('WellbeingGuidesSection'), true, 'PublicHomePage must embed live WellbeingGuidesSection');
  assert.equal(homeSrc.includes("openAuthModal('login')"), true);
  assert.equal(homeSrc.includes("openAuthModal('register'"), true);
  assert.equal(homeSrc.includes("openAuthModal('activate')"), true);
});

test('Reference Auth Modal: AuthModal hosts Login, Register, Activate/Claim, and Recovery with EN/BN/SR parity', () => {
  const modalSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/authentication/AuthModal.tsx'),
    'utf8'
  );
  assert.equal(modalSrc.includes("mode === 'login'"), true);
  assert.equal(modalSrc.includes("mode === 'register'"), true);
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
