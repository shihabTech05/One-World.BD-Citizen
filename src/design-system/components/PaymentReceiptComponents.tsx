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
import { PrintOutlined as PrintOutlinedIcon } from '@mui/icons-material';
import { ReceiptLongOutlined as ReceiptLongOutlinedIcon } from '@mui/icons-material';
import type { CitizenApplication, PaymentOrder } from '../../api/contracts/types';
import { useLocalization } from '../../localization/i18n';
import { formatCurrencyBdt, formatDateTime } from '../../utilities/format';
import { selectDisplayName } from '../../utilities/localizeRecord';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { BrandIdentity } from './BrandIdentity';
import { StatusChip } from './StatusChip';

export function PaymentSummaryCard({
  application,
  order,
}: {
  application: CitizenApplication;
  order?: PaymentOrder;
}) {
  const { dict, language } = useLocalization();
  const serviceFee = order?.serviceFeeBdt ?? 1000;
  const verificationFee = order?.taxBdt ?? order?.verificationFeeBdt ?? 100;
  const totalAmount = order?.amountBdt ?? serviceFee + verificationFee;

  return (
    <Card variant="outlined">
      <CardContent sx={{ p: 3 }}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between",  mb: 2 }}>
          <Typography variant="h6">{dict.payment.summaryHeading}</Typography>
          <StatusChip status={order?.status ?? application.paymentStatus} />
        </Stack>

        <Stack spacing={1.5}>
          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography variant="body2" color="text.secondary">
              {dict.common.applicationId}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 600,  fontFamily: DESIGN_TOKENS.typography.monoFont }}>
              {application.applicationCode}
            </Typography>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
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

          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography variant="body2" color="text.secondary">
              {dict.payment.serviceFee}
            </Typography>
            <Typography variant="body2" className="tabular-nums" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont }}>
              {formatCurrencyBdt(serviceFee, language)}
            </Typography>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography variant="body2" color="text.secondary">
              {dict.payment.verificationFee}
            </Typography>
            <Typography variant="body2" className="tabular-nums" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont }}>
              {formatCurrencyBdt(verificationFee, language)}
            </Typography>
          </Stack>

          <Divider />

          <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between" }}>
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
              {formatCurrencyBdt(totalAmount, language)}
            </Typography>
          </Stack>

          {order && (
            <Box sx={{ pt: 1 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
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
}: {
  application: CitizenApplication;
  payment: PaymentOrder;
}) {
  const { dict, language } = useLocalization();

  const handlePrint = () => {
    window.print();
  };

  return (
    <Card variant="outlined">
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ pb: 2, mb: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
          <BrandIdentity variant="document" />
        </Box>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', mb: 2.5 }}
        >
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
            <ReceiptLongOutlinedIcon color="primary" />
            <Box>
              <Typography variant="h6">{dict.payment.receiptHeading}</Typography>
              <Typography variant="caption" color="text.secondary">
                {dict.brand.name} · {payment.receiptNumber}
              </Typography>
            </Box>
          </Stack>
          <Button variant="outlined" size="small" startIcon={<PrintOutlinedIcon />} onClick={handlePrint}>
            {dict.common.print}
          </Button>
        </Stack>

        <Alert severity="success" sx={{ mb: 2.5 }}>
          {dict.payment.alreadyPaidNotice}
        </Alert>

        <Stack spacing={1.25}>
          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography variant="body2" color="text.secondary">
              {dict.payment.receiptNumber}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 700,  fontFamily: DESIGN_TOKENS.typography.monoFont }}>
              {payment.receiptNumber}
            </Typography>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography variant="body2" color="text.secondary">
              {dict.payment.orderRef}
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont }}>
              {payment.orderReference}
            </Typography>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography variant="body2" color="text.secondary">
              {dict.common.applicationId}
            </Typography>
            <Typography variant="body2" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont }}>
              {application.applicationCode}
            </Typography>
          </Stack>
          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography variant="body2" color="text.secondary">
              {dict.payment.paidAt}
            </Typography>
            <Typography variant="body2" className="tabular-nums">
              {formatDateTime(payment.paidAt ?? payment.createdAt, language, true)}
            </Typography>
          </Stack>
          <Divider />
          <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            <Typography variant="subtitle1">{dict.payment.totalAmount}</Typography>
            <Typography
              variant="h6"
              className="tabular-nums"
              sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, color: DESIGN_TOKENS.colors.statusSuccess }}
            >
              {formatCurrencyBdt(payment.amountBdt, language)}
            </Typography>
          </Stack>
        </Stack>

        {payment.simulationNote && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
            {payment.simulationNote}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
