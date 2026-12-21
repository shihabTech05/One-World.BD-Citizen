import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  Snackbar,
  Stack,
  Typography,
} from '@mui/material';
import { CheckCircleOutlined as CheckCircleOutlineIcon } from '@mui/icons-material';
import { ErrorOutlined as ErrorOutlineIcon } from '@mui/icons-material';
import { AccessTimeOutlined as AccessTimeOutlinedIcon } from '@mui/icons-material';
import { CancelOutlined as CancelOutlinedIcon } from '@mui/icons-material';
import { ArrowForward as ArrowForwardIcon } from '@mui/icons-material';
import { RefreshOutlined as RefreshOutlinedIcon } from '@mui/icons-material';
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
import { selectLocalizedText } from '../../utilities/localizeRecord';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { CitizenSelectField, type SelectOption } from '../../design-system/components/FormControls';
import { PaymentSummaryCard, ReceiptViewer } from '../../design-system/components/PaymentReceiptComponents';

export function PaymentPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const [actionError, setActionError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<string>('');
  const [selectedMethod, setSelectedMethod] = useState<string>('');

  const appQuery = useQuery({
    queryKey: citizenQueryKeys.applicationDetail(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getApplicationDetail(accessToken, applicationId!, signal),
    enabled: Boolean(accessToken && applicationId),
  });

  const channelsQuery = useQuery({
    queryKey: citizenQueryKeys.referenceSet(queryScope, 'paymentChannels', null, language),
    queryFn: ({ signal }) =>
      citizenApi.getReferenceSet({ set: 'paymentChannels', locale: language }, accessToken, signal),
    enabled: Boolean(accessToken),
    staleTime: 5 * 60 * 1000,
  });

  const methodsQuery = useQuery({
    queryKey: citizenQueryKeys.referenceSet(queryScope, 'paymentMethods', null, language),
    queryFn: ({ signal }) =>
      citizenApi.getReferenceSet({ set: 'paymentMethods', locale: language }, accessToken, signal),
    enabled: Boolean(accessToken),
    staleTime: 5 * 60 * 1000,
  });

  const channelOptions = useMemo<SelectOption[]>(
    () =>
      (channelsQuery.data?.items ?? []).map((item) => ({
        value: item.code,
        label: selectLocalizedText(language, {
          en: item.labelEn,
          bn: item.labelBn,
          sr: item.labelSr,
        }),
      })),
    [channelsQuery.data?.items, language]
  );

  const methodOptions = useMemo<SelectOption[]>(
    () =>
      (methodsQuery.data?.items ?? []).map((item) => ({
        value: item.code,
        label: selectLocalizedText(language, {
          en: item.labelEn,
          bn: item.labelBn,
          sr: item.labelSr,
        }),
      })),
    [methodsQuery.data?.items, language]
  );

  useEffect(() => {
    if (!selectedChannel && channelOptions.length > 0) {
      setSelectedChannel(channelOptions[0].value);
    }
  }, [selectedChannel, channelOptions]);

  useEffect(() => {
    if (!selectedMethod && methodOptions.length > 0) {
      setSelectedMethod(methodOptions[0].value);
    }
  }, [selectedMethod, methodOptions]);

  const receiptQuery = useQuery({
    queryKey: citizenQueryKeys.paymentReceipt(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getPaymentReceipt(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(accessToken && applicationId && appQuery.data?.paymentStatus === 'PAID'),
  });

  const createOrderMutation = useMutation({
    mutationFn: () =>
      citizenApi.createPaymentOrder(
        accessToken,
        applicationId!,
        createIdempotencyKey(`order-${applicationId}`),
        {
          ...(selectedChannel ? { channel: selectedChannel } : {}),
          ...(selectedMethod ? { method: selectedMethod } : {}),
        }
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
      const payment = appQuery.data?.payment;
      const paymentId = payment?.paymentId;
      if (!paymentId) throw new Error('Payment order not created yet.');
      return citizenApi.executeSimulatedPayment(
        accessToken,
        paymentId,
        outcome,
        createIdempotencyKey(`sim-${paymentId}-${outcome}`),
        {
          attemptId: payment.attemptId ?? paymentId,
          ...(selectedChannel ? { channel: selectedChannel } : {}),
          ...(selectedMethod ? { selectedMethod } : {}),
        }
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

  const refreshStatusMutation = useMutation({
    mutationFn: async () => {
      const paymentId = appQuery.data?.payment?.paymentId;
      if (!paymentId) throw new Error('Payment order not created yet.');
      return citizenApi.getPaymentOrderStatus(accessToken, paymentId);
    },
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({
        queryKey: citizenQueryKeys.applicationDetail(queryScope, applicationId),
      });
      queryClient.invalidateQueries({
        queryKey: citizenQueryKeys.paymentReceipt(queryScope, applicationId),
      });
      setToastMessage(dict.payment.statusRefreshedToast);
    },
    onError: (err) => {
      reportClientDiagnostic('PaymentPage.refreshStatus', err);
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
  const resolvedPayment = receiptQuery.data;
  const isPaid = app.paymentStatus === 'PAID';
  const canCreateNewOrder =
    app.status === 'SUBMITTED_PENDING_PAYMENT' &&
    (!app.payment ||
      app.payment.status === 'FAILED' ||
      app.payment.status === 'EXPIRED' ||
      app.payment.status === 'CANCELLED');
  const hasActiveOrder = Boolean(app.payment && app.payment.status === 'ORDER_CREATED');
  const showCatalogSelectors =
    (canCreateNewOrder || hasActiveOrder) &&
    (channelOptions.length > 0 || methodOptions.length > 0);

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
          <PaymentSummaryCard application={app} order={app.payment} />
        </Grid>

        <Grid size={{ xs: 12, md: 7 }}>
          {isPaid ? (
            receiptQuery.isLoading && !resolvedPayment ? (
              <LoadingSkeleton rows={3} />
            ) : !resolvedPayment ? (
              <ErrorState
                message={
                  receiptQuery.error
                    ? formatUserFacingApiError(receiptQuery.error, dict)
                    : dict.payment.receiptLoadError
                }
                onRetry={() => {
                  receiptQuery.refetch();
                  appQuery.refetch();
                }}
              />
            ) : (
              <Stack spacing={2.5}>
                {receiptQuery.error && (
                  <Alert
                    severity="warning"
                    action={
                      <Button size="small" color="inherit" onClick={() => receiptQuery.refetch()}>
                        {dict.common.retry}
                      </Button>
                    }
                  >
                    {dict.payment.receiptLoadError}
                  </Alert>
                )}
                <ReceiptViewer application={app} payment={resolvedPayment} />
                {app.status === 'PAID_PENDING_ACTIVATION' && (
                  <Alert severity="info">{dict.payment.activateHint}</Alert>
                )}
              </Stack>
            )
          ) : (
            <Card variant="outlined">
              <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                <Typography variant="h6" sx={{ mb: 1.5 }}>
                  {dict.payment.simulateHeading}
                </Typography>

                {showCatalogSelectors && (
                  <Grid container spacing={2} sx={{ mb: 2.5 }}>
                    {channelOptions.length > 0 && (
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <CitizenSelectField
                          id="payment-channel-select"
                          label={dict.payment.channelLabel}
                          value={selectedChannel}
                          options={channelOptions}
                          disabled={channelsQuery.isLoading}
                          onValueChange={setSelectedChannel}
                        />
                      </Grid>
                    )}
                    {methodOptions.length > 0 && (
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <CitizenSelectField
                          id="payment-method-select"
                          label={dict.payment.methodLabel}
                          value={selectedMethod}
                          options={methodOptions}
                          disabled={methodsQuery.isLoading}
                          onValueChange={setSelectedMethod}
                        />
                      </Grid>
                    )}
                  </Grid>
                )}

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
                      disabled={simulateMutation.isPending || refreshStatusMutation.isPending}
                      onClick={() => simulateMutation.mutate('SUCCEED')}
                    >
                      {dict.payment.simulateSucceed}
                    </Button>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap' }}>
                      <Button
                        variant="outlined"
                        color="error"
                        startIcon={<ErrorOutlineIcon />}
                        disabled={simulateMutation.isPending || refreshStatusMutation.isPending}
                        onClick={() => simulateMutation.mutate('FAIL')}
                      >
                        {dict.payment.simulateFail}
                      </Button>
                      <Button
                        variant="outlined"
                        color="warning"
                        startIcon={<AccessTimeOutlinedIcon />}
                        disabled={simulateMutation.isPending || refreshStatusMutation.isPending}
                        onClick={() => simulateMutation.mutate('EXPIRE')}
                      >
                        {dict.payment.simulateExpire}
                      </Button>
                      <Button
                        variant="outlined"
                        startIcon={<CancelOutlinedIcon />}
                        disabled={simulateMutation.isPending || refreshStatusMutation.isPending}
                        onClick={() => simulateMutation.mutate('CANCEL')}
                      >
                        {dict.payment.simulateCancel}
                      </Button>
                      <Button
                        variant="text"
                        startIcon={<RefreshOutlinedIcon />}
                        disabled={simulateMutation.isPending || refreshStatusMutation.isPending}
                        onClick={() => refreshStatusMutation.mutate()}
                      >
                        {dict.payment.refreshStatusBtn}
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

      <Snackbar
        open={Boolean(toastMessage)}
        autoHideDuration={3000}
        onClose={() => setToastMessage(null)}
        message={toastMessage}
      />
    </Box>
  );
}
