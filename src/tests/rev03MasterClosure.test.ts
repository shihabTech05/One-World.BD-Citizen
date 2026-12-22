import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { devSandboxServer } from '../api/devSandbox/sandboxServer';
import { en } from '../localization/en';
import { bn } from '../localization/bn';
import { sr } from '../localization/sr';

test('Rev03 simulation isolation: individual (111111) and two company-submitted applicants (222222, 333333) have distinct receipts and zero cross-case access; unpaid (444444), cancelled (555555), and invalid (999999) are blocked', () => {
  const server = devSandboxServer;

  const s1 = server.loginWithSimulationCode('111111');
  const s2 = server.loginWithSimulationCode('222222');
  const s3 = server.loginWithSimulationCode('333333');

  assert.equal(s1.authMode, 'SIMULATION_CODE');
  assert.equal(s2.authMode, 'SIMULATION_CODE');
  assert.equal(s3.authMode, 'SIMULATION_CODE');

  // Distinct actors
  assert.notEqual(s1.user.userId, s2.user.userId);
  assert.notEqual(s2.user.userId, s3.user.userId);
  assert.notEqual(s1.user.userId, s3.user.userId);

  const apps1 = server.listApplications(s1.accessToken);
  const apps2 = server.listApplications(s2.accessToken);
  const apps3 = server.listApplications(s3.accessToken);
  assert.ok(apps1.length > 0 && apps2.length > 0 && apps3.length > 0);

  const ids1 = new Set(apps1.map((a) => a.applicationId));
  const ids2 = new Set(apps2.map((a) => a.applicationId));
  const ids3 = new Set(apps3.map((a) => a.applicationId));

  // Zero cross-case leakage
  for (const id of ids2) assert.equal(ids1.has(id), false, `s1 must not see s2 case ${id}`);
  for (const id of ids3) {
    assert.equal(ids1.has(id), false, `s1 must not see s3 case ${id}`);
    assert.equal(ids2.has(id), false, `s2 must not see s3 case ${id}`);
  }

  // Cross-actor detail & receipt reads must fail closed
  const s2CaseId = apps2[0].applicationId;
  const s3CaseId = apps3[0].applicationId;
  assert.throws(() => server.getApplicationDetail(s1.accessToken, s2CaseId));
  assert.throws(() => server.getApplicationDetail(s2.accessToken, s3CaseId));
  assert.throws(() => server.getPaymentReceipt(s1.accessToken, s2CaseId));

  // Distinct receipts for paid applicants
  const paid1 = apps1.find((a) => a.paymentStatus === 'PAID');
  const paid2 = apps2.find((a) => a.paymentStatus === 'PAID');
  const paid3 = apps3.find((a) => a.paymentStatus === 'PAID');
  assert.ok(paid1 && paid2 && paid3);

  const r1 = server.getPaymentReceipt(s1.accessToken, paid1.applicationId);
  const r2 = server.getPaymentReceipt(s2.accessToken, paid2.applicationId);
  const r3 = server.getPaymentReceipt(s3.accessToken, paid3.applicationId);
  assert.ok(r1.receiptNumber && r2.receiptNumber && r3.receiptNumber);
  assert.notEqual(r1.receiptNumber, r2.receiptNumber);
  assert.notEqual(r2.receiptNumber, r3.receiptNumber);
  assert.notEqual(r1.receiptNumber, r3.receiptNumber);

  // Unpaid, cancelled, and unknown codes must be rejected
  for (const badCode of ['444444', '555555', '999999', '000000', 'abc123']) {
    assert.throws(
      () => server.loginWithSimulationCode(badCode),
      /Invalid or ineligible login code/i,
      `Code ${badCode} must be rejected`
    );
  }
});

test('Rev03 Batch D/E: empty A70 clears stale evidence actions, A80 never falls back to embedded RELEASED reports, and ReportViewer clears state on status change', () => {
  const detailSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/tracking/ApplicationDetailPage.tsx'),
    'utf8'
  );
  const evidenceSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/features/tracking/EvidenceResponsePage.tsx'),
    'utf8'
  );
  const viewerSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/design-system/components/ReportViewer.tsx'),
    'utf8'
  );

  // ApplicationDetailPage must NOT gate on requestsQuery.data.length > 0
  assert.equal(detailSrc.includes('requestsQuery.data.length > 0'), false);
  assert.match(detailSrc, /requestsQuery\.data\s*!==\s*undefined/);

  // ApplicationDetailPage must NOT fall back to embedded app.reports
  assert.equal(detailSrc.includes('embeddedReleased'), false);
  assert.match(detailSrc, /releasedReportQuery\.isSuccess/);
  assert.match(detailSrc, /Boolean\(releasedReport\)/);

  // EvidenceResponsePage must reject submission when A70 errored or is absent
  assert.match(evidenceSrc, /requestsQuery\.isError\s*\|\|\s*requestsQuery\.data\s*===\s*undefined/);
  assert.match(evidenceSrc, /pinnedResolution\.status\s*===\s*'VERSION_CHANGED'/);

  // ReportViewer must revoke object URLs and clear messages on reportId/status changes
  assert.match(viewerSrc, /\[report\.reportId,\s*report\.status\]/);
});

test('Rev03 Batch F: EN, BN, and SR include meaningful action button labels', () => {
  assert.equal(en.common.retry, 'Try again');
  assert.equal(bn.common.retry, 'আবার চেষ্টা করুন');
  assert.equal(en.tracking.viewApplication, 'View application');
  assert.equal(bn.tracking.viewApplication, 'আবেদন দেখুন');
  assert.equal(en.tracking.viewReceipt, 'View receipt');
  assert.equal(bn.tracking.viewReceipt, 'রসিদ দেখুন');
  assert.equal(en.tracking.viewReport, 'View released report');
  assert.equal(bn.tracking.viewReport, 'প্রকাশিত প্রতিবেদন দেখুন');
  assert.equal(en.tracking.respondEvidence, 'Respond to request');
  assert.equal(bn.tracking.respondEvidence, 'অনুরোধের জবাব দিন');
  assert.equal(en.notifications.markRead, 'Mark as read');
  assert.equal(bn.notifications.markRead, 'পড়া হয়েছে চিহ্নিত করুন');
  assert.equal(en.auth.simulationCodeLabel, 'Enter login code');
  assert.equal(bn.auth.simulationCodeLabel, 'লগইন কোড লিখুন');

  // Serbian parity for all new/updated keys
  assert.ok(sr.common.retry.length > 0);
  assert.ok(sr.tracking.viewApplication.length > 0);
  assert.ok(sr.tracking.viewReceipt.length > 0);
  assert.ok(sr.tracking.viewReport.length > 0);
  assert.ok(sr.tracking.respondEvidence.length > 0);
  assert.ok(sr.notifications.markRead.length > 0);
  assert.ok(sr.auth.simulationCodeLabel.length > 0);
});
