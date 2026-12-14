import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import { CheckCircleOutlined as CheckCircleOutlineIcon } from '@mui/icons-material';
import { ErrorOutlined as ErrorOutlineIcon } from '@mui/icons-material';
import { AccessTimeOutlined as AccessTimeOutlinedIcon } from '@mui/icons-material';
import { CancelOutlined as CancelOutlinedIcon } from '@mui/icons-material';
import { ArrowForward as ArrowForwardIcon } from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { createIdempotencyKey } from '../../utilities/format';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { PaymentSummaryCard, ReceiptViewer } from '../../design-system/components/PaymentReceiptComponents';

export function PaymentPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict } = useLocalization();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const [actionError, setActionError] = useState<string | null>(null);

  const appQuery = useQuery({
    queryKey: citizenQueryKeys.applicationDetail(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getApplicationDetail(accessToken, applicationId!, signal),
    enabled: Boolean(accessToken && applicationId),
  });

  const receiptQuery = useQuery({
    queryKey: citizenQueryKeys.paymentReceipt(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getPaymentReceipt(accessToken, applicationId!, signal),
    enabled: Boolean(accessToken && applicationId && appQuery.data?.paymentStatus === 'PAID'),
  });

  const createOrderMutation = useMutation({
    mutationFn: () =>
      citizenApi.createPaymentOrder(
        accessToken,
        applicationId!,
        createIdempotencyKey(`order-${applicationId}`)
      ),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({
        queryKey: citizenQueryKeys.applicationDetail(queryScope, applicationId),
      });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.applications(queryScope) });
    },
    onError: (err) => {
      reportClientDiagnostic('PaymentPage.createOrder', err);
      setActionError(formatUserFacingApiError(err, dict));
    },
  });

  const simulateMutation = useMutation({
    mutationFn: (outcome: 'SUCCEED' | 'FAIL' | 'EXPIRE' | 'CANCEL') => {
      const paymentId = appQuery.data?.payment?.paymentId;
      if (!paymentId) throw new Error('Payment order not created yet.');
      return citizenApi.executeSimulatedPayment(
        accessToken,
        paymentId,
        outcome,
        createIdempotencyKey(`sim-${paymentId}-${outcome}`)
      );
    },
    onSuccess: (updated) => {
      setActionError(null);
      queryClient.setQueryData(
        citizenQueryKeys.applicationDetail(queryScope, applicationId),
        updated
      );
      queryClient.invalidateQueries({
        queryKey: citizenQueryKeys.paymentReceipt(queryScope, applicationId),
      });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.applications(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.dashboardSummary(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.notifications(queryScope) });
    },
    onError: (err) => {
      reportClientDiagnostic('PaymentPage.simulatePayment', err);
      setActionError(formatUserFacingApiError(err, dict));
    },
  });

  const dashboardHome =
    user?.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual';

  if (appQuery.isLoading) return <LoadingSkeleton rows={4} />;
  if (appQuery.error || !appQuery.data) {
    return (
      <ErrorState
        message={
          appQuery.error
            ? formatUserFacingApiError(appQuery.error, dict)
            : dict.common.somethingWentWrong
        }
        onRetry={() => appQuery.refetch()}
      />
    );
  }

  const app = appQuery.data;
  const resolvedPayment = receiptQuery.data ?? app.payment;
  const isPaid = app.paymentStatus === 'PAID' && Boolean(resolvedPayment);
  const canCreateNewOrder =
    app.status === 'SUBMITTED_PENDING_PAYMENT' &&
    (!app.payment ||
      app.payment.status === 'FAILED' ||
      app.payment.status === 'EXPIRED' ||
      app.payment.status === 'CANCELLED');
  const hasActiveOrder = app.payment && app.payment.status === 'ORDER_CREATED';

  return (
    <Box>
      <PageHeader
        title={dict.payment.title}
        subtitle={dict.payment.subtitle}
        breadcrumbs={[
          { label: dict.nav.portal, to: dashboardHome },
          { label: app.applicationCode, to: `/portal/applications/${app.applicationId}` },
          { label: dict.common.payment },
        ]}
        actions={
          <Button
            variant="outlined"
            endIcon={<ArrowForwardIcon />}
            onClick={() => navigate(`/portal/applications/${app.applicationId}`)}
          >
            {dict.payment.proceedToTracking}
          </Button>
        }
      />

      <Alert severity="info" sx={{ mb: 3 }}>
        {dict.payment.simulationBanner}
      </Alert>

      {actionError && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setActionError(null)}>
          {actionError}
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 5 }}>
          <PaymentSummaryCard application={app} order={resolvedPayment} />
        </Grid>

        <Grid size={{ xs: 12, md: 7 }}>
          {isPaid && resolvedPayment ? (
            <Stack spacing={2.5}>
              <ReceiptViewer application={app} payment={resolvedPayment} />
              {app.status === 'PAID_PENDING_ACTIVATION' && (
                <Alert severity="info">{dict.payment.activateHint}</Alert>
              )}
            </Stack>
          ) : (
            <Card variant="outlined">
              <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                <Typography variant="h6" sx={{ mb: 1.5 }}>
                  {dict.payment.simulateHeading}
                </Typography>

                {canCreateNewOrder && (
                  <Stack spacing={2}>
                    {app.payment && (
                      <Alert severity="warning">
                        {dict.common.status}: {dict.status[app.payment.status]}
                      </Alert>
                    )}
                    <Box>
                      <Button
                        variant="contained"
                        size="large"
                        disabled={createOrderMutation.isPending}
                        onClick={() => createOrderMutation.mutate()}
                      >
                        {app.payment ? dict.payment.retryOrderBtn : dict.payment.createOrderBtn}
                      </Button>
                    </Box>
                  </Stack>
                )}

                {hasActiveOrder && (
                  <Stack spacing={1.5} sx={{ mt: 1 }}>
                    <Button
                      variant="contained"
                      color="primary"
                      size="large"
                      startIcon={<CheckCircleOutlineIcon />}
                      disabled={simulateMutation.isPending}
                      onClick={() => simulateMutation.mutate('SUCCEED')}
                    >
                      {dict.payment.simulateSucceed}
                    </Button>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap' }}>
                      <Button
                        variant="outlined"
                        color="error"
                        startIcon={<ErrorOutlineIcon />}
                        disabled={simulateMutation.isPending}
                        onClick={() => simulateMutation.mutate('FAIL')}
                      >
                        {dict.payment.simulateFail}
                      </Button>
                      <Button
                        variant="outlined"
                        color="warning"
                        startIcon={<AccessTimeOutlinedIcon />}
                        disabled={simulateMutation.isPending}
                        onClick={() => simulateMutation.mutate('EXPIRE')}
                      >
                        {dict.payment.simulateExpire}
                      </Button>
                      <Button
                        variant="outlined"
                        startIcon={<CancelOutlinedIcon />}
                        disabled={simulateMutation.isPending}
                        onClick={() => simulateMutation.mutate('CANCEL')}
                      >
                        {dict.payment.simulateCancel}
                      </Button>
                    </Stack>
                  </Stack>
                )}

                {app.status === 'DRAFT' && (
                  <Alert severity="warning">
                    {dict.wizard.submitConfirmBody}
                  </Alert>
                )}
              </CardContent>
            </Card>
          )}
        </Grid>
      </Grid>
    </Box>
  );
}
