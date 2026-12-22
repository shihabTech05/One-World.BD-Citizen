import type { CitizenApplication, PaymentReceipt } from '../../api/contracts/types';

export interface SimulatedReceiptDocumentLabels {
  readonly heading: string;
  readonly simulationLabel: string;
  readonly receiptNumberLabel: string;
  readonly transactionRefLabel: string;
  readonly applicationIdLabel: string;
  readonly clientIdLabel: string;
  readonly paidAtLabel: string;
  readonly statusLabel: string;
  readonly paidStatusValue: string;
  readonly totalAmountLabel: string;
}

export function canDownloadSimulatedReceipt(
  receipt: PaymentReceipt | null | undefined,
  application: Pick<CitizenApplication, 'allowedActions' | 'paymentStatus'> | null | undefined
): boolean {
  if (!receipt || !application) return false;
  if (receipt.downloadAllowed === false) return false;
  if (!application.allowedActions.includes('VIEW_RECEIPT')) return false;
  return application.paymentStatus === 'PAID' || receipt.total > 0;
}

export function buildAuthorizedSimulatedReceiptText(
  receipt: PaymentReceipt,
  application: Pick<CitizenApplication, 'applicationCode'>,
  userClientRef: string | undefined,
  labels: SimulatedReceiptDocumentLabels
): string {
  const lines = [
    labels.heading,
    labels.simulationLabel,
    '',
    `${labels.receiptNumberLabel}: ${receipt.receiptRef}`,
    `${labels.transactionRefLabel}: ${receipt.transactionRef || receipt.receiptRef}`,
    `${labels.applicationIdLabel}: ${application.applicationCode}`,
    ...(userClientRef ? [`${labels.clientIdLabel}: ${userClientRef}`] : []),
    `${labels.paidAtLabel}: ${receipt.issuedAt}`,
    `${labels.statusLabel}: ${labels.paidStatusValue}`,
    `${labels.totalAmountLabel}: ${receipt.total.toFixed(2)} ${receipt.currency}`,
  ];
  return lines.join('\n');
}

export function downloadAuthorizedSimulatedReceipt(
  receipt: PaymentReceipt,
  application: Pick<CitizenApplication, 'applicationCode' | 'allowedActions' | 'paymentStatus'>,
  userClientRef: string | undefined,
  labels: SimulatedReceiptDocumentLabels
): boolean {
  if (!canDownloadSimulatedReceipt(receipt, application)) {
    return false;
  }
  const text = buildAuthorizedSimulatedReceiptText(receipt, application, userClientRef, labels);
  if (typeof window === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return true;
  }
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `${receipt.receiptRef}-simulated-receipt.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
  return true;
}
