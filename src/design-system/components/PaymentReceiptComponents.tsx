import React from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import {
  DownloadOutlined as DownloadOutlinedIcon,
  PrintOutlined as PrintOutlinedIcon,
  ReceiptLongOutlined as ReceiptLongOutlinedIcon,
} from '@mui/icons-material';
import {
  type SimulatedReceiptDocumentLabels,
  canDownloadSimulatedReceipt,
  buildAuthorizedSimulatedReceiptText,
  downloadAuthorizedSimulatedReceipt,
} from '../../app/configuration/simulatedReceipt';
import type { CitizenApplication, PaymentOrder, PaymentReceipt } from '../../api/contracts/types';
import { useLocalization } from '../../localization/i18n';
import { formatCurrencyAmount, formatCurrencyBdt, formatDateTime } from '../../utilities/format';
import { selectDisplayName } from '../../utilities/localizeRecord';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { BrandIdentity } from './BrandIdentity';
import { StatusChip } from './StatusChip';

export {
  type SimulatedReceiptDocumentLabels,
  canDownloadSimulatedReceipt,
  buildAuthorizedSimulatedReceiptText,
  downloadAuthorizedSimulatedReceipt,
};

export function PaymentSummaryCard({
  application,
  order,
}: {
  application: CitizenApplication;
  order?: PaymentOrder;
}) {
  const { dict, language } = useLocalization();
  const serviceFee = order?.serviceFeeBdt;
  const verificationFee = order?.taxBdt ?? order?.verificationFeeBdt;
  const totalAmount =
    order?.amountBdt ??
    (typeof serviceFee === 'number' && typeof verificationFee === 'number'
      ? serviceFee + verificationFee
      : undefined);

  return (
    <Card variant="outlined">
      <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', mb: 2 }}>
          <Typography variant="h6">{dict.payment.summaryHeading}</Typography>
          {(order?.status ?? application.paymentStatus) ? (
            <StatusChip status={(order?.status ?? application.paymentStatus)!} />
          ) : (
            <Typography variant="body2" color="text.secondary">—</Typography>
          )}
        </Stack>

        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
              {dict.common.applicationId}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 600, fontFamily: DESIGN_TOKENS.typography.monoFont, wordBreak: 'break-word' }}>
              {application.applicationCode}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
              {dict.common.applicant}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {selectDisplayName(
                language,
                application.formData.fm02.fm02_full_name_en,
                application.formData.fm02.fm02_full_name_bn
              )}
            </Typography>
          </Stack>

          <Divider />

          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
              {dict.payment.serviceFee}
            </Typography>
            <Typography variant="body2" className="tabular-nums" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont }}>
              {typeof serviceFee === 'number' ? formatCurrencyBdt(serviceFee, language) : '—'}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
              {dict.payment.verificationFee}
            </Typography>
            <Typography variant="body2" className="tabular-nums" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont }}>
              {typeof verificationFee === 'number' ? formatCurrencyBdt(verificationFee, language) : '—'}
            </Typography>
          </Stack>

          <Divider />

          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="subtitle1">{dict.payment.totalAmount}</Typography>
            <Typography
              variant="h5"
              className="tabular-nums"
              sx={{
                fontFamily: DESIGN_TOKENS.typography.monoFont,
                fontWeight: 700,
                color: DESIGN_TOKENS.colors.brandPrimary,
              }}
            >
              {typeof totalAmount === 'number' ? formatCurrencyBdt(totalAmount, language) : '—'}
            </Typography>
          </Stack>

          {order && (
            <Box sx={{ pt: 1 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', wordBreak: 'break-word' }}>
                {dict.payment.orderRef}: {order.orderReference}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {dict.payment.expiresAt}: {formatDateTime(order.expiresAt, language, true)}
              </Typography>
            </Box>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

export function ReceiptViewer({
  application,
  payment,
  clientReference,
}: {
  application: CitizenApplication;
  payment: PaymentReceipt;
  clientReference?: string;
}) {
  const { dict, language } = useLocalization();
  const [downloaded, setDownloaded] = React.useState(false);

  const allowDownload = canDownloadSimulatedReceipt(payment, application);

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    const ok = downloadAuthorizedSimulatedReceipt(payment, application, clientReference, {
      heading: dict.payment.receiptHeading,
      simulationLabel: dict.receipt.simulationLabel,
      receiptNumberLabel: dict.payment.receiptNumber,
      transactionRefLabel: dict.receipt.transactionRef,
      applicationIdLabel: dict.common.applicationId,
      clientIdLabel: dict.receipt.clientIdLabel,
      paidAtLabel: dict.payment.paidAt,
      statusLabel: dict.receipt.receiptStatusLabel,
      paidStatusValue: dict.receipt.receiptPaidStatus,
      totalAmountLabel: dict.payment.totalAmount,
    });
    if (ok) {
      setDownloaded(true);
    }
  };

  return (
    <Card variant="outlined">
      <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
        <Box sx={{ pb: 2, mb: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <BrandIdentity variant="document" />
        </Box>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', mb: 2.5 }}
        >
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
            <ReceiptLongOutlinedIcon color="primary" sx={{ flexShrink: 0 }} />
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h6">{dict.payment.receiptHeading}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ wordBreak: 'break-word', display: 'block' }}>
                {dict.brand.name} · {payment.receiptRef}
              </Typography>
              <Typography variant="caption" color="primary" sx={{ fontWeight: 600 }}>
                {dict.receipt.simulationLabel}
              </Typography>
            </Box>
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {allowDownload && (
              <Button variant="contained" size="small" startIcon={<DownloadOutlinedIcon />} onClick={handleDownload}>
                {dict.receipt.downloadReceiptBtn}
              </Button>
            )}
            <Button variant="outlined" size="small" startIcon={<PrintOutlinedIcon />} onClick={handlePrint}>
              {dict.common.print}
            </Button>
          </Stack>
        </Stack>

        <Alert severity="success" sx={{ mb: 2 }}>
          {dict.payment.alreadyPaidNotice}
        </Alert>

        {downloaded && (
          <Alert severity="info" sx={{ mb: 2 }}>
            {dict.receipt.downloadSuccess}
          </Alert>
        )}

        <Stack spacing={1.25}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
              {dict.payment.receiptNumber}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 700, fontFamily: DESIGN_TOKENS.typography.monoFont, wordBreak: 'break-word' }}>
              {payment.receiptRef}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
              {dict.receipt.transactionRef}
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, wordBreak: 'break-word' }}>
              {payment.transactionRef || '—'}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
              {dict.common.applicationId}
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, wordBreak: 'break-word' }}>
              {application.applicationCode}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
              {dict.payment.paidAt}
            </Typography>
            <Typography variant="body2" className="tabular-nums">
              {formatDateTime(payment.issuedAt, language, true)}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">
              {dict.receipt.receiptStatusLabel}
            </Typography>
            {(payment.status ?? application.paymentStatus) ? (
              <StatusChip status={(payment.status ?? application.paymentStatus)!} />
            ) : (
              <Typography variant="body2" color="text.secondary">—</Typography>
            )}
          </Stack>
          <Divider />
          <Stack direction="row" spacing={1} useFlexGap sx={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Typography variant="subtitle1">{dict.payment.totalAmount}</Typography>
            <Typography
              variant="h6"
              className="tabular-nums"
              sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, color: DESIGN_TOKENS.colors.statusSuccess }}
            >
              {formatCurrencyAmount(payment.total, payment.currency, language)}
            </Typography>
          </Stack>
        </Stack>

        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
          {dict.payment.simulationBanner}
        </Typography>
      </CardContent>
    </Card>
  );
}
