import fs from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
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

export type HostedLifecycleCheckName =
  | 'apiAvailability'
  | 'individualAuth'
  | 'companyAuth'
  | 'sessionRefresh'
  | 'sessionRestoration'
  | 'fileGrantRevocation'
  | 'logoutRevocation';

export interface HostedLifecycleResult {
  readonly checks: Record<HostedLifecycleCheckName, ReleaseGateTestState>;
  readonly notes: readonly string[];
  readonly managedAuthFlowState: ReleaseGateTestState;
  readonly sessionRestoreAndLogoutState: ReleaseGateTestState;
}

export interface ReleaseGateReport {
  readonly app: 'One-World.BD-Citizen';
  readonly version: string;
  readonly revision: string;
  readonly releaseChannel: ReleaseChannel;
  readonly certifiedReleasePermitted: boolean;
  readonly checkedAt: string;
  readonly checks: ReleaseGateChecks;
  readonly lifecycle?: Record<HostedLifecycleCheckName, ReleaseGateTestState>;
  readonly counts: Record<ReleaseGateTestState, number>;
  readonly evaluation: ReleaseGateEvaluation;
  readonly notes: readonly string[];
}

const DEFAULT_ACCEPTANCE_URL = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api-acceptance';
const DEFAULT_PRODUCTION_API_URL = 'https://kxnwyeqyutuedowmrjll.supabase.co/functions/v1/owbd-api';
const APPROVED_SUPABASE_ORIGIN = 'https://kxnwyeqyutuedowmrjll.supabase.co';

export async function runHostedLifecycleAcceptance(options: {
  readonly supabaseUrl: string;
  readonly supabaseAnonKey: string;
  readonly apiBaseUrl: string;
  readonly individualEmail: string;
  readonly individualPassword: string;
  readonly companyEmail?: string;
  readonly companyPassword?: string;
  readonly fetchImpl?: typeof fetch;
}): Promise<HostedLifecycleResult> {
  const fetchFn = options.fetchImpl ?? fetch;
  const notes: string[] = [];
  const checks: Record<HostedLifecycleCheckName, ReleaseGateTestState> = {
    apiAvailability: 'BLOCKED',
    individualAuth: 'BLOCKED',
    companyAuth: 'SKIPPED',
    sessionRefresh: 'BLOCKED',
    sessionRestoration: 'BLOCKED',
    fileGrantRevocation: 'BLOCKED',
    logoutRevocation: 'BLOCKED',
  };

  if (
    options.supabaseUrl !== APPROVED_SUPABASE_ORIGIN ||
    options.apiBaseUrl !== DEFAULT_PRODUCTION_API_URL
  ) {
    notes.push('Hosted lifecycle runner refused non-approved production origin.');
    return {
      checks,
      notes,
      managedAuthFlowState: 'BLOCKED',
      sessionRestoreAndLogoutState: 'BLOCKED',
    };
  }

  // 1. Public API availability check
  try {
    const helpRes = await fetchFn(`${options.apiBaseUrl}/help?locale=EN`, {
      signal: AbortSignal.timeout(6000),
      redirect: 'error',
    });
    if (helpRes.status !== 200) {
      checks.apiAvailability = helpRes.status >= 500 ? 'FAIL' : 'BLOCKED';
      notes.push(`Hosted lifecycle: production /help returned HTTP ${helpRes.status}.`);
      return {
        checks,
        notes,
        managedAuthFlowState: checks.apiAvailability,
        sessionRestoreAndLogoutState: checks.apiAvailability,
      };
    }
    const helpUnwrapped = unwrapApiResponseEnvelope(await helpRes.json(), 'OW_CIT_PUBLIC_001');
    const validatedHelp = validateHostedHelpResponse(helpUnwrapped, 'OW_CIT_PUBLIC_001');
    checks.apiAvailability = validatedHelp.items.length > 0 ? 'PASS' : 'FAIL';
  } catch {
    checks.apiAvailability = 'FAIL';
    notes.push('Hosted lifecycle: production /help network probe failed.');
    return {
      checks,
      notes,
      managedAuthFlowState: 'FAIL',
      sessionRestoreAndLogoutState: 'FAIL',
    };
  }

  // 2. Individual login + A78 authorization
  let accessToken = '';
  let refreshToken = '';
  let individualSubjectId = '';
  try {
    const loginRes = await fetchFn(`${options.supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: options.supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: options.individualEmail,
        password: options.individualPassword,
      }),
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
    if (loginRes.status !== 200) {
      checks.individualAuth = 'FAIL';
      notes.push(`Hosted lifecycle: Individual login returned HTTP ${loginRes.status}.`);
      return {
        checks,
        notes,
        managedAuthFlowState: 'FAIL',
        sessionRestoreAndLogoutState: 'BLOCKED',
      };
    }
    const loginJson = (await loginRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      user?: { id?: string };
    };
    accessToken = typeof loginJson.access_token === 'string' ? loginJson.access_token : '';
    refreshToken = typeof loginJson.refresh_token === 'string' ? loginJson.refresh_token : '';
    individualSubjectId = typeof loginJson.user?.id === 'string' ? loginJson.user.id : '';

    if (!accessToken || !individualSubjectId) {
      checks.individualAuth = 'FAIL';
      notes.push('Hosted lifecycle: Individual login did not return access_token and user.id.');
      return {
        checks,
        notes,
        managedAuthFlowState: 'FAIL',
        sessionRestoreAndLogoutState: 'BLOCKED',
      };
    }

    const a78Res = await fetchFn(`${options.apiBaseUrl}/session/access`, {
      headers: {
        apikey: options.supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });
    if (a78Res.status !== 200) {
      checks.individualAuth = 'FAIL';
      notes.push(`Hosted lifecycle: Individual A78 /session/access returned HTTP ${a78Res.status}.`);
    } else {
      const projection = unwrapApiResponseEnvelope<Record<string, unknown>>(
        await a78Res.json(),
        'OW_CIT_AUTH_007'
      );
      const validInd =
        projection &&
        projection.subjectId === individualSubjectId &&
        Array.isArray(projection.activeRoles) &&
        projection.activeRoles.includes('CITIZEN') &&
        Array.isArray(projection.allowedWorkspaces) &&
        projection.allowedWorkspaces.includes('CITIZEN');
      checks.individualAuth = validInd ? 'PASS' : 'FAIL';
      notes.push(
        validInd
          ? 'Hosted lifecycle: Individual login + A78 projection verified.'
          : 'Hosted lifecycle: Individual A78 projection failed validation.'
      );
    }
  } catch {
    checks.individualAuth = 'FAIL';
    notes.push('Hosted lifecycle: Individual login/A78 request threw.');
  }

  // 3. Company login + A78 authorization (required for complete acceptance)
  if (options.companyEmail && options.companyPassword) {
    try {
      const compLoginRes = await fetchFn(`${options.supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: {
          apikey: options.supabaseAnonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: options.companyEmail,
          password: options.companyPassword,
        }),
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      if (compLoginRes.status !== 200) {
        checks.companyAuth = 'FAIL';
        notes.push(`Hosted lifecycle: Company login returned HTTP ${compLoginRes.status}.`);
      } else {
        const compJson = (await compLoginRes.json()) as {
          access_token?: string;
          user?: { id?: string };
        };
        const compToken = typeof compJson.access_token === 'string' ? compJson.access_token : '';
        const compSub = typeof compJson.user?.id === 'string' ? compJson.user.id : '';
        if (!compToken || !compSub) throw new Error('Missing managed company identity');
        const companyHeaders = { apikey: options.supabaseAnonKey, Authorization: `Bearer ${compToken}`, 'x-owbd-context': 'COMPANY' };
        const compA78Res = await fetchFn(`${options.apiBaseUrl}/session/access`, {
          headers: companyHeaders,
          signal: AbortSignal.timeout(8000),
          redirect: 'error',
        });
        if (compA78Res.status !== 200) {
          checks.companyAuth = 'FAIL';
          notes.push(`Hosted lifecycle: Company A78 returned HTTP ${compA78Res.status}.`);
        } else {
          const compProj = unwrapApiResponseEnvelope<Record<string, unknown>>(
            await compA78Res.json(),
            'OW_CIT_AUTH_007'
          );
          // R3 A78 establishes context and actor, not a companyId. OW13-A02
          // returns the actual company identity under the SAME managed subject.
          const validContext =
            compProj &&
            compProj.subjectId === compSub &&
            compProj.effectiveContext === 'COMPANY' &&
            Array.isArray(compProj.allowedContexts) &&
            compProj.allowedContexts.includes('COMPANY') &&
            JSON.stringify(compProj.activeRoles) === '["COMPANY_REPRESENTATIVE"]' &&
            JSON.stringify(compProj.allowedWorkspaces) === '["COMPANY"]' &&
            Array.isArray(compProj.officeIds) && compProj.officeIds.length === 0 &&
            Array.isArray(compProj.allowedActions) &&
            compProj.allowedActions.includes('OW13-A02');
          let validCompany = false;
          if (validContext) {
            const companyRes = await fetchFn(options.apiBaseUrl+'/company?locale=EN', {
              headers: companyHeaders, signal: AbortSignal.timeout(8000), redirect: 'error',
            });
            if (companyRes.status === 200) {
              const profile = unwrapApiResponseEnvelope<Record<string, unknown>>(await companyRes.json(), 'OW_CIT_AUTH_007');
              const id = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
              validCompany = typeof profile.companyId === 'string' && id.test(profile.companyId) &&
                typeof profile.profileVersionId === 'string' && id.test(profile.profileVersionId) &&
                typeof profile.revision === 'number' && Number.isSafeInteger(profile.revision) && profile.revision >= 1 &&
                (profile.status === 'ACTIVE' || profile.status === 'DRAFT') &&
                Array.isArray(profile.allowedActions) && profile.allowedActions.includes('OW13-A02');
            }
          }
          checks.companyAuth = validContext && validCompany ? 'PASS' : 'FAIL';
          notes.push(checks.companyAuth === 'PASS'
            ? 'Hosted lifecycle: A78 company scope and same-subject OW13-A02 profile verified.'
            : 'Hosted lifecycle: canonical company context or profile verification failed.');
        }
        if (compToken) {
          await fetchFn(`${options.supabaseUrl}/auth/v1/logout?scope=global`, {
            method: 'POST',
            headers: {
              apikey: options.supabaseAnonKey,
              Authorization: `Bearer ${compToken}`,
            },
            signal: AbortSignal.timeout(6000),
            redirect: 'error',
          }).catch(() => undefined);
        }
      }
    } catch {
      checks.companyAuth = 'FAIL';
      notes.push('Hosted lifecycle: Company login/A78 request threw.');
    }
  } else {
    checks.companyAuth = 'SKIPPED';
    notes.push('Hosted lifecycle: Company credentials not supplied; companyAuth SKIPPED.');
  }

  // 4. Token refresh check
  let activeToken = accessToken;
  if (refreshToken) {
    try {
      const refRes = await fetchFn(`${options.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: {
          apikey: options.supabaseAnonKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      if (refRes.status === 200) {
        const refJson = (await refRes.json()) as { access_token?: string; refresh_token?: string };
        if (typeof refJson.access_token === 'string' && refJson.access_token.length > 0 &&
            typeof refJson.refresh_token === 'string' && refJson.refresh_token.length > 0) {
          activeToken = refJson.access_token;
          refreshToken = refJson.refresh_token;
          checks.sessionRefresh = 'PASS';
          notes.push('Hosted lifecycle: refresh_token rotation succeeded.');
        } else {
          checks.sessionRefresh = 'FAIL';
          notes.push('Hosted lifecycle: refresh did not return both session credentials.');
        }
      } else {
        checks.sessionRefresh = 'FAIL';
        notes.push(`Hosted lifecycle: refresh_token returned HTTP ${refRes.status}.`);
      }
    } catch {
      checks.sessionRefresh = 'FAIL';
      notes.push('Hosted lifecycle: refresh_token request threw.');
    }
  } else {
    checks.sessionRefresh = 'SKIPPED';
    notes.push('Hosted lifecycle: login did not return refresh_token; sessionRefresh SKIPPED.');
  }

  // 5. Session restoration check (/auth/v1/user + A78 with active rotated token)
  if (activeToken) {
    try {
      const userRes = await fetchFn(`${options.supabaseUrl}/auth/v1/user`, {
        headers: {
          apikey: options.supabaseAnonKey,
          Authorization: `Bearer ${activeToken}`,
        },
        signal: AbortSignal.timeout(6000),
        redirect: 'error',
      });
      const restoredUser = userRes.status === 200 ? await userRes.json() : null;
      const accessRes = await fetchFn(options.apiBaseUrl+'/session/access', {
        headers: {apikey: options.supabaseAnonKey, Authorization: 'Bearer '+activeToken, 'x-owbd-context': 'INDIVIDUAL'},
        signal: AbortSignal.timeout(6000), redirect: 'error',
      });
      const restored = accessRes.status === 200
        ? unwrapApiResponseEnvelope<Record<string, unknown>>(await accessRes.json(), 'OW_CIT_AUTH_007') : null;
      const restoredOk = restoredUser?.id === individualSubjectId && restored?.subjectId === individualSubjectId &&
        Array.isArray(restored.activeRoles) && restored.activeRoles.includes('CITIZEN') &&
        Array.isArray(restored.allowedWorkspaces) && restored.allowedWorkspaces.includes('CITIZEN');
      checks.sessionRestoration = restoredOk ? 'PASS' : 'FAIL';
      notes.push(restoredOk ? 'Hosted lifecycle: restored provider identity and A78 citizen scope match.' : 'Hosted lifecycle: restored identity or A78 scope mismatch.');
    } catch {
      checks.sessionRestoration = 'FAIL';
      notes.push('Hosted lifecycle: session restoration request threw.');
    }
  }

  // 6. Real A50/A71 evidence: first redeem an authorized current intake file,
  // explicitly revoke grants (A77), then deny the SAME previously working URL.
  // A nonexistent URL returning 404 is never evidence of revocation.
  if (activeToken) {
    const headers = { apikey: options.supabaseAnonKey, Authorization: 'Bearer ' + activeToken };
    const call = (url: string, init?: RequestInit) => {
      const mergedHeaders = new Headers(headers);
      new Headers(init?.headers).forEach((value, key) => mergedHeaders.set(key,value));
      return fetchFn(url, {...init, headers:mergedHeaders, signal:AbortSignal.timeout(10000), redirect:'error'});
    };
    const getData = async <T>(url: string, init?: RequestInit): Promise<T> => {
      const response = await call(url, init);
      if (response.status !== 200) throw new Error('Hosted operation unsuccessful');
      return unwrapApiResponseEnvelope<T>(await response.json(), 'OW_CIT_AUTH_007');
    };
    const deny = (r: Response) => r.status === 401 || r.status === 403 || r.status === 404;
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let verifiedGrantUrl: string | undefined;
    let revokedGrant = false;
    try {
      if (checks.individualAuth === 'PASS' && checks.sessionRestoration === 'PASS') {
        const list = await getData<{items?: {caseId?: string}[]}>(options.apiBaseUrl+'/me/cases?locale=EN&limit=20');
        if (!Array.isArray(list.items)) throw new Error('Invalid case list');
        for (const item of list.items.slice(0,20)) {
          if (typeof item.caseId !== 'string' || !uuid.test(item.caseId)) throw new Error('Invalid case identity');
          const detail = await getData<{caseId?: string; documents?: {fileId?: string; mimeType?: string; sha256?: string; sizeBytes?: number}[]}>(options.apiBaseUrl+'/cases/'+item.caseId+'?locale=EN');
          if (detail.caseId !== item.caseId || !Array.isArray(detail.documents)) throw new Error('Invalid case detail');
          const file = detail.documents.find(d => typeof d.fileId === 'string' && uuid.test(d.fileId) &&
            typeof d.sha256 === 'string' && /^[a-f0-9]{64}$/.test(d.sha256) &&
            typeof d.sizeBytes === 'number' && Number.isSafeInteger(d.sizeBytes) && d.sizeBytes > 0 && d.sizeBytes <= 10*1024*1024 &&
            ['application/pdf','image/jpeg','image/png'].includes(d.mimeType ?? ''));
          if (!file) continue;
          const grant = await getData<{grantUrl?: string; fileId?: string; mimeType?: string}>(options.apiBaseUrl+'/files/'+file.fileId+'/grant', {
            method: 'POST', headers: {'Content-Type':'application/json'},
            body: JSON.stringify({purpose:'INTAKE',requestKey:randomUUID()}),
          });
          const prefix = options.apiBaseUrl+'/files/grants/';
          if (grant.fileId !== file.fileId || grant.mimeType !== file.mimeType || typeof grant.grantUrl !== 'string' ||
              !grant.grantUrl.startsWith(prefix) || !/^[a-f0-9]{64}$/.test(grant.grantUrl.slice(prefix.length))) throw new Error('Invalid grant binding');
          const bytesResponse = await call(grant.grantUrl);
          if (bytesResponse.status !== 200 || bytesResponse.headers.get('content-type')?.split(';')[0] !== file.mimeType) throw new Error('Grant did not yield authorized bytes');
          const bytes = Buffer.from(await bytesResponse.arrayBuffer());
          if (bytes.length !== file.sizeBytes || createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw new Error('File checksum mismatch');
          verifiedGrantUrl = grant.grantUrl;
          break;
        }
      }
      if (!verifiedGrantUrl) notes.push('Hosted lifecycle: no authorized intake document with verified bytes; file-grant acceptance remains unverified.');
    } catch {
      checks.fileGrantRevocation = 'FAIL';
      notes.push('Hosted lifecycle: actual A50/A71 positive file proof failed.');
    }
    try {
      const revoke = await getData<{accepted?: boolean}>(options.apiBaseUrl+'/session/revoke-file-grants', {
        method: 'POST', headers: {'Content-Type':'application/json'}, body:'{}',
      });
      if (revoke.accepted !== true) throw new Error('A77 not accepted');
      if (verifiedGrantUrl) {
        const denied = await call(verifiedGrantUrl);
        const stillActive = await call(options.apiBaseUrl+'/session/access');
        revokedGrant = deny(denied) && stillActive.status === 200;
        if (!revokedGrant) checks.fileGrantRevocation = 'FAIL';
      }
    } catch {
      checks.fileGrantRevocation = 'FAIL';
      notes.push('Hosted lifecycle: explicit A77 file-grant revocation failed.');
    }
    try {
      const logoutRes = await call(options.supabaseUrl+'/auth/v1/logout?scope=global', {method:'POST'});
      const postLogoutAccess = await call(options.apiBaseUrl+'/session/access');
      // GoTrue access JWTs may remain valid until expiry. Test the current rotated
      // refresh credential with the provider and immediate denial by our session-aware API.
      // Do not accept a missing token, malformed request, network outage or arbitrary 400.
      let providerRevoked = false;
      if (refreshToken && checks.sessionRefresh === 'PASS') {
        const postLogoutRefresh = await fetchFn(options.supabaseUrl+'/auth/v1/token?grant_type=refresh_token', {
          method:'POST', headers:{apikey:options.supabaseAnonKey,'Content-Type':'application/json'},
          body:JSON.stringify({refresh_token:refreshToken}),
          signal:AbortSignal.timeout(8000), redirect:'error',
        });
        const rejection = await postLogoutRefresh.json().catch(()=>null);
        providerRevoked = [400,401,403].includes(postLogoutRefresh.status) &&
          ['refresh_token_not_found','refresh_token_already_used','session_not_found'].includes(rejection?.error_code ?? rejection?.code);
      }
      const logoutOk = (logoutRes.status === 200 || logoutRes.status === 204) &&
        providerRevoked && (postLogoutAccess.status === 401 || postLogoutAccess.status === 403);
      checks.logoutRevocation = logoutOk ? 'PASS' : 'FAIL';
      notes.push(logoutOk ? 'Hosted lifecycle: current rotated provider refresh token revoked and application session access denied.' : 'Hosted lifecycle: provider refresh revocation or immediate application denial was not verified.');
      if (verifiedGrantUrl && revokedGrant && checks.fileGrantRevocation !== 'FAIL') {
        checks.fileGrantRevocation = deny(await call(verifiedGrantUrl)) ? 'PASS' : 'FAIL';
        notes.push(checks.fileGrantRevocation === 'PASS' ? 'Hosted lifecycle: actual checksum-verified grant denied after explicit revocation and logout.' : 'Hosted lifecycle: previously verified grant remained accessible after logout.');
      }
    } catch {
      checks.logoutRevocation = 'FAIL';
      checks.fileGrantRevocation = 'FAIL';
      notes.push('Hosted lifecycle: logout / verified-grant probe failed.');
    }
  }

  const combine = (states: readonly ReleaseGateTestState[]): ReleaseGateTestState => {
    if (states.includes('FAIL')) return 'FAIL';
    if (states.includes('BLOCKED')) return 'BLOCKED';
    if (states.includes('SKIPPED')) return 'SKIPPED';
    return 'PASS';
  };

  return {
    checks,
    notes,
    managedAuthFlowState: combine([checks.individualAuth, checks.companyAuth]),
    sessionRestoreAndLogoutState: combine([
      checks.sessionRefresh,
      checks.sessionRestoration,
      checks.fileGrantRevocation,
      checks.logoutRevocation,
    ]),
  };
}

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
  readonly lifecycle?: Record<HostedLifecycleCheckName, ReleaseGateTestState>;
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
      ...(params.lifecycle ? { lifecycle: params.lifecycle } : {}),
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
  // Do not send credentials or certify a different origin or an acceptance-only API.
  if (
    runtimeConfig.configurationStatus === 'INVALID_API_URL' ||
    (runtimeConfig.apiBaseUrl && runtimeConfig.apiBaseUrl !== DEFAULT_PRODUCTION_API_URL)
  ) {
    hostedProductionApiAvailability = 'BLOCKED';
    notes.push(
      runtimeConfig.configurationIssue ??
        'Configured API is not the authoritative production owbd-api endpoint; certification denied.'
    );
  } else {
    try {
      const prodRes = await fetchFn(`${targetProdBase}/help?locale=EN`, {
        signal: AbortSignal.timeout(6000),
        redirect: 'error',
      });
      if (!runtimeConfig.apiBaseUrl) {
        hostedProductionApiAvailability = 'BLOCKED';
        notes.push(`VITE_API_BASE_URL not configured; production probe returned HTTP ${prodRes.status}.`);
      } else if (prodRes.status === 200) {
        const json = await prodRes.json();
        const unwrapped = unwrapApiResponseEnvelope(json, 'OW_CIT_PUBLIC_001');
        const validated = validateHostedHelpResponse(unwrapped, 'OW_CIT_PUBLIC_001');
        hostedProductionApiAvailability = validated.items.length > 0 ? 'PASS' : 'FAIL';
        notes.push('Authoritative production /help?locale=EN returned a valid response.');
      } else {
        hostedProductionApiAvailability = prodRes.status >= 500 ? 'FAIL' : 'BLOCKED';
        notes.push(`Production API returned HTTP ${prodRes.status}.`);
      }
    } catch {
      hostedProductionApiAvailability = runtimeConfig.apiBaseUrl ? 'FAIL' : 'BLOCKED';
      notes.push('Production API probe failed.');
    }
  }

  let lifecycle: Record<HostedLifecycleCheckName, ReleaseGateTestState> | undefined;

  // 3. Execute full hosted lifecycle acceptance when authorized Individual/Company credentials are supplied;
  // otherwise fall back to the read-only diagnostic token probe (which deliberately stays BLOCKED).
  const indEmail =
    typeof env.OWBD_HOSTED_INDIVIDUAL_EMAIL === 'string' ? env.OWBD_HOSTED_INDIVIDUAL_EMAIL.trim() : '';
  const indPassword =
    typeof env.OWBD_HOSTED_INDIVIDUAL_PASSWORD === 'string'
      ? env.OWBD_HOSTED_INDIVIDUAL_PASSWORD.trim()
      : '';
  const compEmail =
    typeof env.OWBD_HOSTED_COMPANY_EMAIL === 'string' ? env.OWBD_HOSTED_COMPANY_EMAIL.trim() : '';
  const compPassword =
    typeof env.OWBD_HOSTED_COMPANY_PASSWORD === 'string'
      ? env.OWBD_HOSTED_COMPANY_PASSWORD.trim()
      : '';

  if (
    !runtimeConfig.managedAuthReady ||
    runtimeConfig.supabaseUrl !== APPROVED_SUPABASE_ORIGIN
  ) {
    notes.push('Approved Supabase managed Auth configuration is missing.');
  } else if (hostedProductionApiAvailability !== 'PASS') {
    notes.push('Authoritative production API unavailable; authenticated acceptance remains BLOCKED.');
  } else if (indEmail && indPassword) {
    const lifecycleResult = await runHostedLifecycleAcceptance({
      supabaseUrl: runtimeConfig.supabaseUrl,
      supabaseAnonKey: runtimeConfig.supabaseAnonKey,
      apiBaseUrl: targetProdBase,
      individualEmail: indEmail,
      individualPassword: indPassword,
      companyEmail: compEmail || undefined,
      companyPassword: compPassword || undefined,
      fetchImpl: fetchFn,
    });
    lifecycle = lifecycleResult.checks;
    hostedManagedAuthFlows = lifecycleResult.managedAuthFlowState;
    hostedSessionRestoreAndLogout = lifecycleResult.sessionRestoreAndLogoutState;
    notes.push(...lifecycleResult.notes);
  } else if (
    typeof env.OWBD_HOSTED_CITIZEN_TEST_TOKEN !== 'string' ||
    !env.OWBD_HOSTED_CITIZEN_TEST_TOKEN.trim()
  ) {
    hostedManagedAuthFlows = 'SKIPPED';
    hostedSessionRestoreAndLogout = 'SKIPPED';
    notes.push('No authorized live Citizen acceptance credentials or token supplied.');
  } else {
    try {
      const headers = {
        apikey: runtimeConfig.supabaseAnonKey,
        Authorization: `Bearer ${env.OWBD_HOSTED_CITIZEN_TEST_TOKEN}`,
      };
      const userRes = await fetchFn(`${runtimeConfig.supabaseUrl}/auth/v1/user`, {
        headers,
        signal: AbortSignal.timeout(6000),
        redirect: 'error',
      });
      const accessRes = await fetchFn(`${targetProdBase}/session/access`, {
        headers,
        signal: AbortSignal.timeout(6000),
        redirect: 'error',
      });
      if (userRes.status !== 200 || accessRes.status !== 200) {
        hostedManagedAuthFlows = 'FAIL';
        hostedSessionRestoreAndLogout = 'FAIL';
        notes.push(
          `Authenticated diagnostic failed (provider=${userRes.status}, A78=${accessRes.status}).`
        );
      } else {
        const user = await userRes.json();
        const access = unwrapApiResponseEnvelope<unknown>(await accessRes.json(), 'A78');
        const projection = access as Record<string, unknown> | null;
        if (
          !user ||
          typeof user.id !== 'string' ||
          !projection ||
          typeof projection !== 'object' ||
          Array.isArray(projection) ||
          projection.subjectId !== user.id ||
          !Array.isArray(projection.activeRoles) ||
          !projection.activeRoles.includes('CITIZEN') ||
          !Array.isArray(projection.allowedWorkspaces) ||
          !projection.allowedWorkspaces.includes('CITIZEN')
        ) {
          hostedManagedAuthFlows = 'FAIL';
          hostedSessionRestoreAndLogout = 'FAIL';
          notes.push('A78 did not return a matching authorized Individual Citizen projection.');
        } else {
          notes.push(
            'Provider and A78 returned a matching Citizen identity. This verifies a read only; enrollment, Company authorization, recovery, browser restoration and revocation still require executed lifecycle evidence.'
          );
          // Deliberately BLOCKED until the authorized lifecycle test runner executes the
          // required positive and negative tests. Do not infer these from two GETs.
          hostedManagedAuthFlows = 'BLOCKED';
          hostedSessionRestoreAndLogout = 'BLOCKED';
        }
      }
    } catch {
      hostedManagedAuthFlows = 'FAIL';
      hostedSessionRestoreAndLogout = 'FAIL';
      notes.push('Authenticated diagnostic failed.');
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
    lifecycle,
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
