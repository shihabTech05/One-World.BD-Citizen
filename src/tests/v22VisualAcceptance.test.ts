import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { V22_VISUAL_ACCEPTANCE_MATRIX } from '../api/contracts/acceptanceMatrix';
import { DESIGN_TOKENS } from '../design-system/tokens/tokens';
import { createCitizenTheme } from '../design-system/theme/theme';
import { bn as bnDict } from '../localization/bn';
import { en as enDict } from '../localization/en';
import { sr as srDict } from '../localization/sr';

const ROOT = process.cwd();

function flattenKeys(obj: unknown, prefix = ''): string[] {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return prefix ? [prefix] : [];
  }
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

test('V2.2 UI-01: Centralized palette, 4px grid, typography scale, and touch target theme tokens', () => {
  const citizenTheme = createCitizenTheme('en');
  assert.equal(DESIGN_TOKENS.colors.brandPrimary, '#356B8A');
  assert.equal(DESIGN_TOKENS.colors.brandPrimaryDark, '#28546E');
  assert.equal(DESIGN_TOKENS.colors.brandPrimaryLight, '#EBF2F6');
  assert.equal(DESIGN_TOKENS.colors.canvas, '#F7F6F2');
  assert.equal(DESIGN_TOKENS.colors.surface, '#FFFFFF');
  assert.equal(DESIGN_TOKENS.colors.border, '#D7DFDE');
  assert.equal(DESIGN_TOKENS.spacing.unit, 4);
  assert.equal(DESIGN_TOKENS.controls.buttonMinHeight, 44);
  assert.equal(DESIGN_TOKENS.controls.touchTargetMin, 44);
  assert.ok(
    DESIGN_TOKENS.controls.inputMinHeight >= 48 && DESIGN_TOKENS.controls.inputMinHeight <= 56,
    'Single-line input height token must fall within 48-56px'
  );

  // Check compiled MUI theme typography & component defaults
  assert.equal(citizenTheme.typography.body1.fontSize, '1rem');
  assert.equal(citizenTheme.typography.body2.fontSize, '0.875rem');
  assert.equal(citizenTheme.typography.caption.fontSize, '0.875rem');
  assert.equal(citizenTheme.typography.fontFamily?.includes('Poppins'), true);

  const buttonRoot = citizenTheme.components?.MuiButton?.styleOverrides?.root as
    | Record<string, unknown>
    | undefined;
  assert.equal(buttonRoot?.minHeight, 44);

  const iconBtnRoot = citizenTheme.components?.MuiIconButton?.styleOverrides?.root as
    | Record<string, unknown>
    | undefined;
  assert.equal(iconBtnRoot?.minWidth, 44);
  assert.equal(iconBtnRoot?.minHeight, 44);
});

test('V2.2 UI-05 / UI-07: Vertical WizardStepRail and unified AuthLayoutFrame adoption', () => {
  const wizardPage = fs.readFileSync(
    path.join(ROOT, 'src/features/applications/ApplicationWizardPage.tsx'),
    'utf8'
  );
  assert.equal(
    wizardPage.includes('WizardStepRail'),
    true,
    'ApplicationWizardPage must use vertical WizardStepRail'
  );
  assert.equal(
    wizardPage.includes('minWidth: 560'),
    false,
    'Legacy horizontal minWidth: 560 Stepper constraint must be removed'
  );

  const authFiles = [
    'src/features/authentication/LoginPage.tsx',
    'src/features/authentication/RecoveryPage.tsx',
    'src/features/authentication/ActivateClaimPage.tsx',
  ];
  for (const relPath of authFiles) {
    const content = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
    assert.equal(
      content.includes('AuthLayoutFrame'),
      true,
      `${relPath} must adopt shared AuthLayoutFrame`
    );
  }
});

test('V2.2 UI-12 / UI-15: 100% EN / BN / SR dictionary key parity across public, auth, wizard, and portal', () => {
  const enKeys = flattenKeys(enDict);
  const bnKeys = flattenKeys(bnDict);
  const srKeys = flattenKeys(srDict);

  assert.deepEqual(bnKeys, enKeys, 'Bangla dictionary keys must match English keys 1:1');
  assert.deepEqual(srKeys, enKeys, 'Serbian dictionary keys must match English keys 1:1');

  // Verify no empty strings exist in any locale
  for (const keyPath of enKeys) {
    const readVal = (root: unknown) =>
      keyPath.split('.').reduce<unknown>((acc, seg) => (acc as Record<string, unknown>)?.[seg], root);
    const enVal = readVal(enDict);
    const bnVal = readVal(bnDict);
    const srVal = readVal(srDict);
    assert.ok(typeof enVal === 'string' && enVal.trim().length > 0, `Empty EN string at ${keyPath}`);
    assert.ok(typeof bnVal === 'string' && bnVal.trim().length > 0, `Empty BN string at ${keyPath}`);
    assert.ok(typeof srVal === 'string' && srVal.trim().length > 0, `Empty SR string at ${keyPath}`);
  }
});

test('V2.3 P02 / P03 / P04: Retired wizard/company navigation removed from PortalLayout and FormControls purity maintained', () => {
  const portalLayout = fs.readFileSync(path.join(ROOT, 'src/app/layouts/PortalLayout.tsx'), 'utf8');
  assert.equal(
    portalLayout.includes('/portal/applications/new'),
    false,
    'PortalLayout must not link to retired application creation route'
  );
  assert.equal(
    portalLayout.includes('/portal/company/roster'),
    false,
    'PortalLayout must not link to retired company roster route'
  );
  assert.equal(
    portalLayout.includes('isWizardFocusRoute'),
    false,
    'PortalLayout no longer needs retired wizard focus collapse branch'
  );

  const routerSrc = fs.readFileSync(path.join(ROOT, 'src/app/router/AppRouter.tsx'), 'utf8');
  assert.equal(routerSrc.includes('ApplicationWizardPage'), false, 'AppRouter must not mount ApplicationWizardPage');
  assert.equal(routerSrc.includes('RegisterPage'), false, 'AppRouter must not mount RegisterPage');
  assert.equal(routerSrc.includes('CompanyDashboardPage'), false, 'AppRouter must not mount CompanyDashboardPage');
  assert.equal(routerSrc.includes('PaymentPage'), false, 'AppRouter must not mount PaymentPage');

  const featuresDir = path.join(ROOT, 'src/features');
  const walkTsx = (dir: string): string[] => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries.flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walkTsx(full);
      return entry.name.endsWith('.tsx') ? [full] : [];
    });
  };
  for (const file of walkTsx(featuresDir)) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(
      /<TextField\b/.test(src),
      false,
      `Feature screen must use FormControls wrappers instead of raw <TextField>: ${path.relative(ROOT, file)}`
    );
  }
});

test('V2.3 UI-17: Visual acceptance register tracks implementation, browser, Figma comparison, responsive, and localization honestly', () => {
  assert.equal(V22_VISUAL_ACCEPTANCE_MATRIX.length, 17);
  const allowedFigmaStates = new Set(['PASS', 'PARTIAL', 'UNAVAILABLE_NO_EXPORTED_FRAMES']);
  const allowedCheckStates = new Set(['PASS', 'PARTIAL', 'BLOCKED', 'NOT_APPLICABLE']);

  for (let i = 1; i <= 17; i += 1) {
    const expectedId = `UI-${String(i).padStart(2, '0')}`;
    const row = V22_VISUAL_ACCEPTANCE_MATRIX.find((r) => r.uiId === expectedId);
    assert.ok(row, `Missing ${expectedId} in V22_VISUAL_ACCEPTANCE_MATRIX`);
    assert.equal(row.implementationStatus, 'IMPLEMENTED');
    assert.ok(
      row.renderedBrowserVerification === 'PASS' || row.renderedBrowserVerification === 'PARTIAL'
    );
    assert.ok(
      allowedFigmaStates.has(row.figmaExportComparison),
      `${expectedId} figmaExportComparison must be PASS, PARTIAL, or UNAVAILABLE_NO_EXPORTED_FRAMES`
    );
    assert.ok(allowedCheckStates.has(row.responsiveVerification));
    assert.ok(allowedCheckStates.has(row.localizationVerification));
    assert.ok(allowedCheckStates.has(row.regressionVerification));
    assert.ok(row.visualAcceptance === 'PASS' || row.visualAcceptance === 'PARTIAL');
  }

  const ui17 = V22_VISUAL_ACCEPTANCE_MATRIX.find((r) => r.uiId === 'UI-17');
  assert.ok(ui17);
  if (ui17.figmaExportComparison === 'UNAVAILABLE_NO_EXPORTED_FRAMES') {
    assert.notEqual(
      ui17.visualAcceptance,
      'PASS',
      'UI-17 cannot claim full PASS while Figma frame exports remain unavailable'
    );
  }
});
