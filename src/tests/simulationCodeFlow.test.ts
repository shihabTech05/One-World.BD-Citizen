import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CITIZEN_API_OPERATIONS,
  SIMULATION_BACKEND_CONTRACTS,
} from '../api/contracts/operations';
import { ApiClientError } from '../api/client/httpClient';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { citizenApi } from '../api/endpoints/citizenApi';
import { isValidSimulationLoginCode } from '../app/configuration/sessionRules';
import {
  buildAuthorizedSimulatedReceiptText,
  canDownloadSimulatedReceipt,
} from '../app/configuration/simulatedReceipt';
import { en } from '../localization/en';

test('SIM-01: Simulation login contract stays isolated from canonical 36 Citizen operations', () => {
  assert.equal(Object.keys(CITIZEN_API_OPERATIONS).length, 36);
  const simContract = SIMULATION_BACKEND_CONTRACTS.AUTH_SIMULATION_CODE_LOGIN;
  assert.equal(simContract.operationId, 'OW_CIT_SIM_001');
  assert.equal(simContract.method, 'POST');
  assert.equal(simContract.path, '/auth/simulation/code-login');
  assert.equal(simContract.authMechanism, 'NONE');
  assert.equal(simContract.handoffStatus, 'PENDING_BACKEND_HANDOFF');
  assert.equal(simContract.authoritativePath, null);
});

test('SIM-01A: Office-led login lifecycle matches deployed production owbd-api v4 routes', () => {
  const expected = {
    SIM_FIRST_TIME: ['POST', '/account/simulation/first-time'],
    SIM_SET_PASSWORD: ['POST', '/account/simulation/set-password'],
    SIM_LOGIN: ['POST', '/account/simulation/login'],
    SIM_FORGOT_PASSWORD: ['POST', '/account/simulation/forgot-password'],
    SIM_GET_CASE_PROFILE: ['GET', '/account/simulation/profile/:caseId'],
  } as const;
  for (const [key, [method, path]] of Object.entries(expected)) {
    const contract = SIMULATION_BACKEND_CONTRACTS[key as keyof typeof expected];
    assert.equal(contract.method, method);
    assert.equal(contract.path, path);
    assert.equal(contract.authoritativePath, path);
    assert.equal(contract.handoffStatus, 'RECONCILED_FRONTEND_CONTRACT');
    assert.equal(contract.liveProbeStatus, 'VERIFIED_PRODUCTION_SIMULATION_V4');
  }
});

test('SIM-02: Sample simulation login codes 111111, 222222, 333333 authenticate verified paid individual personas', async () => {
  devSandboxServer.reset();

  const session111 = await citizenApi.loginWithSimulationCode({ loginCode: '111111' });
  assert.equal(session111.authMode, 'SIMULATION_CODE');
  assert.equal(session111.user.userId, 'usr-ind-001');
  assert.equal(session111.user.clientReference, 'OWBD-CIT-10421');
  assert.equal(session111.user.accountType, 'INDIVIDUAL');

  // 111111 owns multiple cases belonging to the same verified Citizen (including 3 paid cases)
  const apps111 = await citizenApi.listApplications(session111.accessToken);
  assert.ok(apps111.length >= 3);
  assert.ok(apps111.every((app) => app.ownerUserId === 'usr-ind-001'));
  assert.ok(apps111.some((app) => app.status === 'REPORT_RELEASED'));
  assert.ok(apps111.some((app) => app.status === 'EVIDENCE_REQUESTED'));

  const session222 = await citizenApi.loginWithSimulationCode({ loginCode: '222222' });
  assert.equal(session222.authMode, 'SIMULATION_CODE');
  assert.equal(session222.user.userId, 'usr-ind-222');
  assert.equal(session222.user.clientReference, 'OWBD-CIT-22201');
  const apps222 = await citizenApi.listApplications(session222.accessToken);
  assert.equal(apps222.length, 1);
  assert.equal(apps222[0]?.applicationCode, 'OWBD-2026-22201');
  assert.equal(apps222[0]?.paymentStatus, 'PAID');
  assert.equal(apps222[0]?.status, 'SERBIA_OFFICE_PROCESSING');

  const session333 = await citizenApi.loginWithSimulationCode({ loginCode: '333333' });
  assert.equal(session333.authMode, 'SIMULATION_CODE');
  assert.equal(session333.user.userId, 'usr-ind-333');
  assert.equal(session333.user.clientReference, 'OWBD-CIT-33301');
  const apps333 = await citizenApi.listApplications(session333.accessToken);
  assert.equal(apps333.length, 1);
  assert.equal(apps333[0]?.applicationCode, 'OWBD-2026-33301');
  assert.equal(apps333[0]?.paymentStatus, 'PAID');
  assert.equal(apps333[0]?.status, 'REPORT_RELEASED');
  const reports333 = await citizenApi.listReports(session333.accessToken);
  assert.equal(reports333.length, 1);
  assert.equal(reports333[0]?.reportId, 'rpt-2026-33301-v1');

  devSandboxServer.reset();
});

test('SIM-03: Malformed, invalid, arbitrary, unpaid, and cancelled codes fail closed with neutral error', async () => {
  devSandboxServer.reset();

  assert.equal(isValidSimulationLoginCode('111111'), true);
  assert.equal(isValidSimulationLoginCode('12345'), false);
  assert.equal(isValidSimulationLoginCode('abcdef'), false);
  assert.equal(isValidSimulationLoginCode('1111117'), false);

  // Format check blocks malformed codes before hitting login lookup
  for (const malformed of ['', '12345', 'abcdef', '11-22-33']) {
    await assert.rejects(
      () => citizenApi.loginWithSimulationCode({ loginCode: malformed }),
      (err: unknown) => err instanceof ApiClientError && err.shape.code === 'VALIDATION_ERROR'
    );
  }

  // Unknown, arbitrary, unpaid (444444), and cancelled (555555) cases return identical neutral 401
  const rejectedMessages: string[] = [];
  for (const ineligibleCode of ['999999', '000000', '444444', '555555']) {
    try {
      await citizenApi.loginWithSimulationCode({ loginCode: ineligibleCode });
      assert.fail(`Expected rejection for code ${ineligibleCode}`);
    } catch (err) {
      assert.ok(err instanceof ApiClientError);
      assert.equal(err.shape.code, 'UNAUTHORIZED');
      assert.equal(err.shape.statusCode, 401);
      rejectedMessages.push(err.shape.message);
    }
  }
  assert.equal(new Set(rejectedMessages).size, 1);

  devSandboxServer.reset();
});

test('SIM-04: Cross-user isolation prevents reading another citizen cases, receipts, or private fields', async () => {
  devSandboxServer.reset();

  const session111 = await citizenApi.loginWithSimulationCode({ loginCode: '111111' });
  const session222 = await citizenApi.loginWithSimulationCode({ loginCode: '222222' });

  const apps111 = await citizenApi.listApplications(session111.accessToken);
  const targetApp111 = apps111[0]!;
  assert.ok(targetApp111);

  // Citizen 222222 cannot read 111111's application or receipt
  await assert.rejects(
    () => citizenApi.getApplicationDetail(session222.accessToken, targetApp111.applicationId),
    (err: unknown) =>
      err instanceof ApiClientError &&
      (err.shape.code === 'FORBIDDEN' || err.shape.code === 'NOT_FOUND')
  );
  await assert.rejects(
    () => citizenApi.getPaymentReceipt(session222.accessToken, targetApp111.applicationId),
    (err: unknown) =>
      err instanceof ApiClientError &&
      (err.shape.code === 'FORBIDDEN' || err.shape.code === 'NOT_FOUND')
  );

  // Profile and application payloads never expose secret credentials or private staff/checker notes
  const serializedSession = JSON.stringify(session222);
  const serializedApps = JSON.stringify(await citizenApi.listApplications(session222.accessToken));
  for (const forbiddenField of ['password', 'staffNotes', 'internalCheckerNotes', 'dev-synthetic-pass', 'loginCode']) {
    assert.equal(serializedSession.includes(forbiddenField), false);
    assert.equal(serializedApps.includes(forbiddenField), false);
  }

  devSandboxServer.reset();
});

test('SIM-05: Simulated receipt carries required references and enforces authorized download checks', async () => {
  devSandboxServer.reset();

  const session222 = await citizenApi.loginWithSimulationCode({ loginCode: '222222' });
  const apps222 = await citizenApi.listApplications(session222.accessToken);
  const app222 = apps222[0]!;

  const receipt = await citizenApi.getPaymentReceipt(session222.accessToken, app222.applicationId);
  assert.equal(receipt.isSimulated, true);
  assert.equal(receipt.currency, 'BDT');
  assert.equal(receipt.total, 1100);
  assert.ok(receipt.receiptRef.length > 0);
  assert.ok((receipt.transactionRef ?? '').length > 0);
  assert.equal(receipt.downloadAllowed, true);
  assert.equal(canDownloadSimulatedReceipt(receipt, app222), true);

  // Blocked if downloadAllowed is false or VIEW_RECEIPT is not granted
  assert.equal(
    canDownloadSimulatedReceipt({ ...receipt, downloadAllowed: false }, app222),
    false
  );
  assert.equal(
    canDownloadSimulatedReceipt(receipt, { ...app222, allowedActions: ['VIEW_REPORT'] }),
    false
  );

  const exportedText = buildAuthorizedSimulatedReceiptText(
    receipt,
    app222,
    session222.user.clientReference,
    {
      heading: en.payment.receiptHeading,
      simulationLabel: en.receipt.simulationLabel,
      receiptNumberLabel: en.payment.receiptNumber,
      transactionRefLabel: en.receipt.transactionRef,
      applicationIdLabel: en.common.applicationId,
      clientIdLabel: en.receipt.clientIdLabel,
      paidAtLabel: en.payment.paidAt,
      statusLabel: en.receipt.receiptStatusLabel,
      paidStatusValue: en.receipt.receiptPaidStatus,
      totalAmountLabel: en.payment.totalAmount,
    }
  );
  assert.ok(exportedText.includes(en.receipt.simulationLabel));
  assert.ok(exportedText.includes(receipt.receiptRef));
  assert.ok(exportedText.includes(app222.applicationCode));
  assert.ok(exportedText.includes('OWBD-CIT-22201'));
  assert.ok(exportedText.includes('1100.00 BDT'));
  assert.ok(exportedText.includes('PAID'));

  devSandboxServer.reset();
});

test('SIM-06: Session restore, expiration, and logout revocation enforce strict access control', async () => {
  devSandboxServer.reset();

  const session = await citizenApi.loginWithSimulationCode({ loginCode: '111111' });
  const activeSession = devSandboxServer.getSession(session.accessToken);
  assert.equal(activeSession.authMode, 'SIMULATION_CODE');

  // Expired session fails with SESSION_EXPIRED
  devSandboxServer.expireSessionForTesting(session.accessToken);
  await assert.rejects(
    () => citizenApi.listApplications(session.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_EXPIRED'
  );

  // Logout revokes active session permanently
  const freshSession = await citizenApi.loginWithSimulationCode({ loginCode: '222222' });
  await citizenApi.logout(freshSession.accessToken);
  await assert.rejects(
    () => citizenApi.listApplications(freshSession.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
  );

  // Re-restoring a revoked session does not resurrect it
  devSandboxServer.restoreSessionRecord(freshSession);
  await assert.rejects(
    () => citizenApi.listApplications(freshSession.accessToken),
    (err: unknown) => err instanceof ApiClientError && err.shape.code === 'SESSION_REVOKED'
  );

  devSandboxServer.reset();
});

test('SIM-07: Remote simulation login fails closed when backend returns 401 or 404 without client fallback', async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: { code: 'UNAUTHORIZED', message: 'Invalid or ineligible login code.' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    await assert.rejects(
      () =>
        citizenApi.loginWithSimulationCode(
          { loginCode: '111111' },
          { baseUrlOverride: 'https://remote-sim-api.example' }
        ),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.shape.code === 'UNAUTHORIZED' &&
        err.shape.statusCode === 401
    );

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: { code: 'NOT_FOUND', message: 'Not deployed.' },
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    await assert.rejects(
      () =>
        citizenApi.loginWithSimulationCode(
          { loginCode: '222222' },
          { baseUrlOverride: 'https://remote-sim-api.example' }
        ),
      (err: unknown) => err instanceof ApiClientError && err.shape.statusCode === 404
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
