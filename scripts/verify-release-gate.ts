import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  evaluateB01ReleaseGate,
  type ReleaseGateEvaluation,
  type ReleaseGateTestState,
} from '../src/api/contracts/acceptanceMatrix';
import { validateHostedHelpResponse } from '../src/api/contracts/runtimeValidators';
import { unwrapApiResponseEnvelope } from '../src/api/client/httpClient';
import { APP_REVISION, APP_VERSION, evaluateApiConfiguration } from '../src/app/configuration/env';

export type ReleaseChannel = 'preview' | 'certified-production';

export interface ReleaseGateChecks {
  readonly localUnitAndSecurity: ReleaseGateTestState;
  readonly hostedPublicHelpContract: ReleaseGateTestState;
  readonly hostedProductionApiAvailability: ReleaseGateTestState;
  readonly hostedManagedAuthFlows: ReleaseGateTestState;
  readonly hostedSessionRestoreAndLogout: ReleaseGateTestState;
}

export interface ReleaseGateReport {
  readonly app: 'One-World.BD-Citizen';
  readonly version: string;
  readonly revision: string;
  readonly releaseChannel: ReleaseChannel;
  readonly certifiedReleasePermitted: boolean;
  readonly checkedAt: string;
  readonly checks: ReleaseGateChecks;
  readonly counts: Record<ReleaseGateTestState, number>;
  readonly evaluation: ReleaseGateEvaluation;
  readonly notes: readonly string[];
}

const DEFAULT_ACCEPTANCE_URL = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api-acceptance';
const DEFAULT_PRODUCTION_API_URL = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';

function checkPublicAndDistSecurity(workspaceRoot: string, checkDist: boolean): { ok: boolean; note: string } {
  const publicAiStudio = path.join(workspaceRoot, 'public', 'assets', 'aistudio');
  if (fs.existsSync(publicAiStudio)) {
    return { ok: false, note: 'Forbidden internal directory public/assets/aistudio exists.' };
  }

  if (checkDist) {
    const distDir = path.join(workspaceRoot, 'dist');
    if (!fs.existsSync(distDir)) {
      return { ok: false, note: 'dist/ directory is missing for --check-dist verification.' };
    }
    const releasePath = path.join(distDir, 'release.json');
    if (!fs.existsSync(releasePath)) {
      return { ok: false, note: 'dist/release.json is missing.' };
    }
    const releaseMeta = JSON.parse(fs.readFileSync(releasePath, 'utf8')) as {
      version?: string;
      revision?: string;
    };
    if (releaseMeta.version !== APP_VERSION || releaseMeta.revision !== APP_REVISION) {
      return {
        ok: false,
        note: `dist/release.json mismatch (${releaseMeta.version}/${releaseMeta.revision} vs ${APP_VERSION}/${APP_REVISION}).`,
      };
    }
  }
  return { ok: true, note: 'Public assets & build release metadata verified clean.' };
}

export function buildReleaseGateReport(params: {
  readonly channel: ReleaseChannel;
  readonly checks: ReleaseGateChecks;
  readonly notes?: readonly string[];
}): { report: ReleaseGateReport; exitCode: number } {
  const evaluation = evaluateB01ReleaseGate(params.checks);
  const counts: Record<ReleaseGateTestState, number> = {
    PASS: 0,
    FAIL: 0,
    BLOCKED: 0,
    SKIPPED: 0,
  };
  for (const state of Object.values(params.checks) as ReleaseGateTestState[]) {
    counts[state] += 1;
  }

  const certifiedReleasePermitted =
    params.channel === 'certified-production' &&
    evaluation.completeHostedAcceptanceAllowed &&
    evaluation.overallStatus === 'ACCEPTED';

  const exitCode =
    params.channel === 'certified-production'
      ? evaluation.completeHostedAcceptanceAllowed
        ? 0
        : 1
      : params.checks.localUnitAndSecurity === 'FAIL' ||
          params.checks.hostedPublicHelpContract === 'FAIL' ||
          params.checks.hostedProductionApiAvailability === 'FAIL' ||
          params.checks.hostedManagedAuthFlows === 'FAIL' ||
          params.checks.hostedSessionRestoreAndLogout === 'FAIL'
        ? 1
        : 0;

  return {
    report: {
      app: 'One-World.BD-Citizen',
      version: APP_VERSION,
      revision: APP_REVISION,
      releaseChannel: params.channel,
      certifiedReleasePermitted,
      checkedAt: new Date().toISOString(),
      checks: params.checks,
      counts,
      evaluation,
      notes: params.notes ?? [],
    },
    exitCode,
  };
}

export async function evaluateLiveReleaseGate(options: {
  readonly channel: ReleaseChannel;
  readonly checkDist?: boolean;
  readonly offline?: boolean;
  readonly env?: Record<string, string | boolean | undefined>;
  readonly workspaceRoot?: string;
  readonly fetchImpl?: typeof fetch;
}): Promise<{ report: ReleaseGateReport; exitCode: number }> {
  const workspaceRoot = options.workspaceRoot ?? process.cwd();
  const env = options.env ?? (process.env as Record<string, string | undefined>);
  const fetchFn = options.fetchImpl ?? fetch;
  const notes: string[] = [];

  const securityCheck = checkPublicAndDistSecurity(workspaceRoot, Boolean(options.checkDist));
  const localUnitAndSecurity: ReleaseGateTestState = securityCheck.ok ? 'PASS' : 'FAIL';
  notes.push(securityCheck.note);

  const runtimeConfig = evaluateApiConfiguration({
    PROD: true,
    VITE_API_BASE_URL: env.VITE_API_BASE_URL ?? '',
    VITE_SUPABASE_URL: env.VITE_SUPABASE_URL ?? '',
    VITE_SUPABASE_ANON_KEY: env.VITE_SUPABASE_ANON_KEY ?? '',
    VITE_ENABLE_DEV_SANDBOX: 'false',
  });

  let hostedPublicHelpContract: ReleaseGateTestState = 'SKIPPED';
  let hostedProductionApiAvailability: ReleaseGateTestState = 'BLOCKED';
  let hostedManagedAuthFlows: ReleaseGateTestState = 'BLOCKED';
  let hostedSessionRestoreAndLogout: ReleaseGateTestState = 'BLOCKED';

  if (options.offline) {
    hostedPublicHelpContract = 'SKIPPED';
    hostedProductionApiAvailability = 'SKIPPED';
    hostedManagedAuthFlows = 'SKIPPED';
    hostedSessionRestoreAndLogout = 'SKIPPED';
    notes.push('Offline flag set: live hosted probes skipped; certified release denied.');
    return buildReleaseGateReport({
      channel: options.channel,
      checks: {
        localUnitAndSecurity,
        hostedPublicHelpContract,
        hostedProductionApiAvailability,
        hostedManagedAuthFlows,
        hostedSessionRestoreAndLogout,
      },
      notes,
    });
  }

  // 1. Probe diagnostic public /help contract (owbd-api-acceptance v3)
  try {
    const accRes = await fetchFn(`${DEFAULT_ACCEPTANCE_URL}/help?locale=EN`, {
      signal: AbortSignal.timeout(6000),
    });
    if (accRes.status === 200) {
      const json = await accRes.json();
      const unwrapped = unwrapApiResponseEnvelope(json, 'OW_CIT_PUBLIC_001');
      const validated = validateHostedHelpResponse(unwrapped, 'OW_CIT_PUBLIC_001');
      hostedPublicHelpContract = validated.items.length > 0 ? 'PASS' : 'FAIL';
      notes.push(`Public acceptance /help?locale=EN returned 200 OK (${validated.items.length} notices).`);
    } else {
      hostedPublicHelpContract = 'BLOCKED';
      notes.push(`Public acceptance /help?locale=EN returned HTTP ${accRes.status}.`);
    }
  } catch (err) {
    hostedPublicHelpContract = 'SKIPPED';
    notes.push(`Public acceptance /help unreachable: ${err instanceof Error ? err.message : 'network error'}`);
  }

  // 2. Probe production owbd-api availability (HTTP 404 or missing VITE_API_BASE_URL is strictly BLOCKED, never PASS)
  const targetProdBase = runtimeConfig.apiBaseUrl || DEFAULT_PRODUCTION_API_URL;
  try {
    const prodRes = await fetchFn(`${targetProdBase}/help?locale=EN`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!runtimeConfig.apiBaseUrl) {
      hostedProductionApiAvailability = 'BLOCKED';
      notes.push(
        `VITE_API_BASE_URL not configured; default production probe (${targetProdBase}/help?locale=EN) returned HTTP ${prodRes.status}.`
      );
    } else if (prodRes.status === 200) {
      const json = await prodRes.json();
      const unwrapped = unwrapApiResponseEnvelope(json, 'OW_CIT_PUBLIC_001');
      const validated = validateHostedHelpResponse(unwrapped, 'OW_CIT_PUBLIC_001');
      hostedProductionApiAvailability = validated.items.length > 0 ? 'PASS' : 'FAIL';
      notes.push(`Configured production API ${targetProdBase}/help?locale=EN returned 200 OK.`);
    } else if (prodRes.status === 404) {
      hostedProductionApiAvailability = 'BLOCKED';
      notes.push(`Production API ${targetProdBase}/help?locale=EN returned HTTP 404 NOT_FOUND (never accepted as PASS).`);
    } else {
      hostedProductionApiAvailability = prodRes.status >= 500 ? 'FAIL' : 'BLOCKED';
      notes.push(`Production API ${targetProdBase}/help?locale=EN returned HTTP ${prodRes.status}.`);
    }
  } catch (err) {
    hostedProductionApiAvailability = runtimeConfig.apiBaseUrl ? 'FAIL' : 'BLOCKED';
    notes.push(`Production API probe failed: ${err instanceof Error ? err.message : 'network error'}`);
  }

  // 3. Managed Auth + Session Restore & Logout require valid Supabase public config + verified live session probe
  if (!runtimeConfig.managedAuthReady) {
    hostedManagedAuthFlows = 'BLOCKED';
    hostedSessionRestoreAndLogout = 'BLOCKED';
    notes.push(
      'Managed Auth prerequisites missing (VITE_SUPABASE_URL / publishable VITE_SUPABASE_ANON_KEY / active citizen accounts).'
    );
  } else if (hostedProductionApiAvailability !== 'PASS') {
    hostedManagedAuthFlows = 'BLOCKED';
    hostedSessionRestoreAndLogout = 'BLOCKED';
    notes.push('Production owbd-api unavailable; managed Auth and session restoration acceptance remain BLOCKED.');
  } else if (!env.OWBD_HOSTED_CITIZEN_TEST_TOKEN) {
    hostedManagedAuthFlows = 'SKIPPED';
    hostedSessionRestoreAndLogout = 'SKIPPED';
    notes.push('No live citizen acceptance token supplied (OWBD_HOSTED_CITIZEN_TEST_TOKEN); certified release blocked.');
  } else {
    try {
      const userRes = await fetchFn(`${runtimeConfig.supabaseUrl}/auth/v1/user`, {
        headers: {
          apikey: runtimeConfig.supabaseAnonKey,
          Authorization: `Bearer ${env.OWBD_HOSTED_CITIZEN_TEST_TOKEN}`,
        },
        signal: AbortSignal.timeout(6000),
      });
      const casesRes = await fetchFn(`${targetProdBase}/cases`, {
        headers: {
          apikey: runtimeConfig.supabaseAnonKey,
          Authorization: `Bearer ${env.OWBD_HOSTED_CITIZEN_TEST_TOKEN}`,
        },
        signal: AbortSignal.timeout(6000),
      });
      if (userRes.status === 200 && casesRes.status === 200) {
        hostedManagedAuthFlows = 'PASS';
        hostedSessionRestoreAndLogout = 'PASS';
        notes.push('Live Managed Auth /auth/v1/user and authenticated /cases probe returned 200 OK.');
      } else {
        hostedManagedAuthFlows = userRes.status === 200 ? 'PASS' : 'FAIL';
        hostedSessionRestoreAndLogout = casesRes.status === 200 ? 'PASS' : 'FAIL';
        notes.push(
          `Authenticated hosted probe failed (/auth/v1/user -> ${userRes.status}, /cases -> ${casesRes.status}).`
        );
      }
    } catch (err) {
      hostedManagedAuthFlows = 'FAIL';
      hostedSessionRestoreAndLogout = 'FAIL';
      notes.push(
        `Authenticated hosted probe error: ${err instanceof Error ? err.message : 'network error'}`
      );
    }
  }

  return buildReleaseGateReport({
    channel: options.channel,
    checks: {
      localUnitAndSecurity,
      hostedPublicHelpContract,
      hostedProductionApiAvailability,
      hostedManagedAuthFlows,
      hostedSessionRestoreAndLogout,
    },
    notes,
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const channelArg = args.find((a) => a.startsWith('--channel='))?.split('=')[1];
  const channel: ReleaseChannel =
    channelArg === 'certified' ||
    channelArg === 'certified-production' ||
    args.includes('--require-accepted') ||
    process.env.VITE_RELEASE_CHANNEL === 'certified-production'
      ? 'certified-production'
      : 'preview';

  const checkDist = args.includes('--check-dist');
  const offline = args.includes('--offline');
  const jsonOutputPath = args.find((a) => a.startsWith('--out='))?.split('=')[1];

  const { report, exitCode } = await evaluateLiveReleaseGate({
    channel,
    checkDist,
    offline,
  });

  const serialized = JSON.stringify(report, null, 2);
  if (jsonOutputPath) {
    fs.writeFileSync(path.resolve(process.cwd(), jsonOutputPath), serialized);
  }
  console.log(serialized);

  if (exitCode !== 0) {
    console.error(
      `RELEASE GATE BLOCKED (${report.releaseChannel}): overallStatus=${report.evaluation.overallStatus}; reasons=${report.evaluation.blockingReasons.join('; ')}`
    );
    process.exit(exitCode);
  }
}

const isEntrypoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  void main();
}
