import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import {
  DownloadOutlined as DownloadOutlinedIcon,
  ReceiptLongOutlined as ReceiptLongOutlinedIcon,
  UploadFileOutlined as UploadFileOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
} from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { ApiClientError } from '../../api/client/httpClient';
import { formatUserFacingApiError } from '../../api/contracts/runtimeValidators';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { StatusChip } from '../../design-system/components/StatusChip';
import { LifecycleTimeline } from '../../design-system/components/LifecycleTimeline';
import { DocumentUploader } from '../../design-system/components/DocumentUploader';
import {
  canDownloadSimulatedReceipt,
  downloadAuthorizedSimulatedReceipt,
} from '../../design-system/components/PaymentReceiptComponents';
import { formatCurrencyEur, formatDateTime, toLocaleDigits } from '../../utilities/format';
import type { PaymentReceipt } from '../../api/contracts/types';

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <Grid size={{ xs: 12, sm: 6 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
        {label}
      </Typography>
      <Typography variant="body1" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
        {value || '—'}
      </Typography>
    </Grid>
  );
}

function formatReceiptAmount(order: PaymentReceipt): string {
  const numeric = Number(order.total);
  if (!Number.isFinite(numeric)) return '—';
  return `${numeric.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${order.currency}`;
}

export function ApplicationDetailPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();

  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptDownloaded, setReceiptDownloaded] = useState(false);

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const appQuery = useQuery({
    queryKey: citizenQueryKeys.applicationDetail(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getApplicationDetail(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(accessToken && applicationId),
  });

  const requestsQuery = useQuery({
    queryKey: citizenQueryKeys.caseRequests(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.listCaseRequests(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(accessToken && applicationId && appQuery.data &&
      (!appQuery.data.trackingOnly || appQuery.data.allowedActions.includes('RESPOND_EVIDENCE'))),
  });

  const releasedReportQuery = useQuery({
    queryKey: citizenQueryKeys.releasedReport(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getReleasedReport(accessToken, applicationId!, signal),
    enabled: Boolean(
      accessToken &&
        applicationId &&
        (appQuery.data?.status === 'REPORT_RELEASED' || (appQuery.data?.reports.length ?? 0) > 0)
    ),
  });

  const refQuery = useQuery({
    queryKey: citizenQueryKeys.referenceDatasets(queryScope, language, Boolean(accessToken)),
    queryFn: ({ signal }) => citizenApi.getReferenceDatasets(signal, language, accessToken),
    enabled: Boolean(accessToken),
  });

  const receiptQuery = useQuery({
    queryKey: ['citizen', queryScope, 'receipt', applicationId],
    queryFn: ({ signal }) => citizenApi.getPaymentReceipt(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(receiptOpen && accessToken && applicationId),
    retry: false,
  });

  if (appQuery.isLoading || refQuery.isLoading) return <LoadingSkeleton rows={6} />;
  if (appQuery.error || !appQuery.data || !refQuery.data) {
    const errObj = appQuery.error ?? refQuery.error;
    return (
      <ErrorState
        message={errObj ? formatUserFacingApiError(errObj, dict) : dict.common.somethingWentWrong}
        onRetry={() => {
          appQuery.refetch();
          refQuery.refetch();
          requestsQuery.refetch();
          if (appQuery.data?.status === 'REPORT_RELEASED' || (appQuery.data?.reports.length ?? 0) > 0) {
            releasedReportQuery.refetch();
          }
        }}
      />
    );
  }

  const app = appQuery.data;
  const resolvedRequests =
    requestsQuery.data && requestsQuery.data.length > 0
      ? requestsQuery.data
      : app.evidenceRequests;
  const hasOpenEvidenceRequest = resolvedRequests.some((req) => req.status === 'OPEN');
  const canRespondEvidence =
    app.allowedActions.includes('RESPOND_EVIDENCE') && hasOpenEvidenceRequest;
  const canViewReceipt = app.allowedActions.includes('VIEW_RECEIPT');

  const embeddedReleased = app.reports.find((r) => r.status === 'RELEASED');
  const releasedReport =
    releasedReportQuery.data !== undefined
      ? releasedReportQuery.data &&
        !releasedReportQuery.data.withdrawn &&
        releasedReportQuery.data.status === 'RELEASED'
        ? releasedReportQuery.data
        : undefined
      : embeddedReleased;

  const claimStatusLabel =
    app.citizenClaimStatus && Object.prototype.hasOwnProperty.call(dict.status, app.citizenClaimStatus)
      ? dict.status[app.citizenClaimStatus]
      : app.citizenClaimStatus
        ? dict.common.statusUnavailable
        : '—';

  const receiptMissing =
    receiptQuery.error instanceof ApiClientError && receiptQuery.error.shape.statusCode === 404;

  return (
    <Box>
      <PageHeader
        title={app.applicationCode}
        subtitle={`${dict.tracking.subtitle} · ${dict.common.revisionLabel} ${toLocaleDigits(app.revision, language)}`}
        breadcrumbs={[
          { label: dict.nav.portal, to: '/portal/individual' },
          { label: dict.nav.applications, to: '/portal/applications' },
          { label: app.applicationCode },
        ]}
        actions={
          <Stack direction="row" spacing={1.25} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <StatusChip status={app.status} />
            {canViewReceipt && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<ReceiptLongOutlinedIcon />}
                onClick={() => setReceiptOpen(true)}
              >
                {dict.tracking.viewReceipt}
              </Button>
            )}
            {canRespondEvidence && (
              <Button
                variant="contained"
                color="error"
                size="small"
                startIcon={<UploadFileOutlinedIcon />}
                onClick={() => navigate(`/portal/applications/${app.applicationId}/evidence`)}
              >
                {dict.tracking.respondEvidence}
              </Button>
            )}
            {(releasedReport || app.allowedActions.includes('VIEW_REPORT')) && (
              <Button
                variant="contained"
                size="small"
                startIcon={<VerifiedUserOutlinedIcon />}
                onClick={() => navigate('/portal/reports')}
              >
                {dict.tracking.viewReport}
              </Button>
            )}
          </Stack>
        }
      />

      {canRespondEvidence && (
        <Alert
          severity="warning"
          sx={{ mb: 3 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => navigate(`/portal/applications/${app.applicationId}/evidence`)}
            >
              {dict.tracking.respondEvidence}
            </Button>
          }
        >
          {dict.dashboard.actionRequiredBanner}
        </Alert>
      )}

      {app.trackingOnly ? (
        <Card variant="outlined">
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <Typography variant="h6" sx={{ mb: 2 }}>{dict.tracking.title}</Typography>
            <Grid container spacing={1.75}>
              <DetailField label={dict.common.applicationId} value={app.applicationCode} />
              <DetailField label={dict.common.submittedDate}
                value={app.submittedAt ? formatDateTime(app.submittedAt, language, true) : '—'} />
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                  {dict.common.status}
                </Typography>
                <StatusChip status={app.status} />
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      ) : (
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Stack spacing={3}>
            <Card variant="outlined">
              <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                <Stack
                  direction="row"
                  spacing={1}
                  useFlexGap
                  sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', mb: 2 }}
                >
                  <Typography variant="h6">{dict.tracking.lockedSnapshot}</Typography>
                  {app.paymentStatus ? (
                    <StatusChip status={app.paymentStatus} />
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      —
                    </Typography>
                  )}
                </Stack>
                <Grid container spacing={1.75}>
                  <DetailField label={dict.common.destination} value={dict.common.serbiaRs} />
                  <DetailField
                    label={dict.common.submittedDate}
                    value={
                      app.submittedAt
                        ? formatDateTime(app.submittedAt, language, true)
                        : app.createdAt
                          ? formatDateTime(app.createdAt, language, true)
                          : '—'
                    }
                  />
                  {app.submittedByCompanyName && (
                    <DetailField
                      label={dict.common.submittingCompany}
                      value={app.submittedByCompanyName}
                    />
                  )}
                  <DetailField
                    label={dict.wizard.fm02.fullNameEn}
                    value={app.formData.fm02.fm02_full_name_en}
                  />
                  <DetailField
                    label={dict.wizard.fm02.fullNameBn}
                    value={app.formData.fm02.fm02_full_name_bn}
                  />
                  <DetailField
                    label={dict.wizard.fm02.nidNumber}
                    value={app.formData.fm02.fm02_nid_number}
                  />
                  <DetailField
                    label={dict.wizard.fm03.passportNumber}
                    value={app.formData.fm03.fm03_passport_number}
                  />
                  <DetailField
                    label={dict.wizard.fm04.mobile}
                    value={app.formData.fm04.fm04_mobile_number}
                  />
                  <DetailField label={dict.wizard.fm04.email} value={app.formData.fm04.fm04_email} />
                </Grid>

                <Divider sx={{ my: 2.5 }} />

                <Grid container spacing={1.75}>
                  <DetailField
                    label={dict.wizard.fm05.employerName}
                    value={app.formData.fm05.fm05_serbia_employer_name}
                  />
                  <DetailField
                    label={dict.wizard.fm05.jobTitleSerbia}
                    value={app.formData.fm05.fm05_job_title_serbia}
                  />
                  <DetailField
                    label={dict.wizard.fm05.contractRef}
                    value={app.formData.fm05.fm05_contract_reference}
                  />
                  <DetailField
                    label={dict.wizard.fm05.salaryEur}
                    value={
                      app.formData.fm05.fm05_expected_monthly_salary_eur
                        ? formatCurrencyEur(
                            Number(app.formData.fm05.fm05_expected_monthly_salary_eur),
                            language
                          )
                        : '—'
                    }
                  />
                  <DetailField
                    label={dict.common.updated}
                    value={app.updatedAt ? formatDateTime(app.updatedAt, language, true) : '—'}
                  />
                  <DetailField label={dict.company.claimStatusCol} value={claimStatusLabel} />
                </Grid>
              </CardContent>
            </Card>

            <Card variant="outlined">
              <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                <Typography variant="h6" sx={{ mb: 2 }}>
                  {dict.tracking.documentsHeading}
                </Typography>
                <DocumentUploader
                  slots={refQuery.data.documentSlots}
                  documents={app.documents}
                  readOnly
                  onAuthorizePreview={(docId) =>
                    citizenApi.getAuthorizedDocumentPreview(accessToken, app.applicationId, docId)
                  }
                />
              </CardContent>
            </Card>
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, lg: 5 }}>
          <Card variant="outlined">
            <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
              <Typography variant="h6" sx={{ mb: 2.5 }}>
                {dict.tracking.timelineHeading}
              </Typography>
              <LifecycleTimeline events={app.timeline} />
            </CardContent>
          </Card>
        </Grid>
      </Grid>
      )}

      {/* Read-only authorized payment receipt dialog (SC14 — zero checkout/retry/payment controls) */}
      <Dialog
        open={receiptOpen}
        onClose={() => {
          setReceiptOpen(false);
          setReceiptDownloaded(false);
        }}
        maxWidth="sm"
        fullWidth
        aria-labelledby="receipt-dialog-title"
      >
        <DialogTitle id="receipt-dialog-title">{dict.receipt.readOnlyTitle}</DialogTitle>
        <DialogContent dividers>
          {receiptQuery.isLoading ? (
            <Stack sx={{ alignItems: 'center', py: 3 }}>
              <CircularProgress size={28} />
            </Stack>
          ) : receiptMissing ? (
            <Alert severity="info">{dict.receipt.missingReceiptNotice}</Alert>
          ) : receiptQuery.error ? (
            <Alert severity="warning">
              {formatUserFacingApiError(receiptQuery.error, dict)}
            </Alert>
          ) : receiptQuery.data ? (
            <Stack spacing={2}>
              <Alert severity="info">{dict.receipt.simulationLabel}</Alert>
              {receiptDownloaded && (
                <Alert severity="success">{dict.receipt.downloadSuccess}</Alert>
              )}
              <Grid container spacing={1.75}>
                <DetailField
                  label={dict.payment.receiptNumber}
                  value={receiptQuery.data.receiptRef}
                />
                <DetailField
                  label={dict.receipt.transactionRef}
                  value={receiptQuery.data.transactionRef || receiptQuery.data.receiptRef}
                />
                <DetailField label={dict.common.applicationId} value={app.applicationCode} />
                <DetailField
                  label={dict.payment.totalAmount}
                  value={formatReceiptAmount(receiptQuery.data)}
                />
                <DetailField
                  label={dict.payment.paidAt}
                  value={formatDateTime(receiptQuery.data.issuedAt, language, true)}
                />
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                    {dict.common.status}
                  </Typography>
                  <StatusChip status="PAID" />
                </Grid>
                {user?.clientReference && (
                  <DetailField
                    label={dict.receipt.clientIdLabel}
                    value={user.clientReference}
                  />
                )}
              </Grid>
            </Stack>
          ) : (
            <Alert severity="info">{dict.receipt.missingReceiptNotice}</Alert>
          )}
        </DialogContent>
        <DialogActions>
          {receiptQuery.data && canDownloadSimulatedReceipt(receiptQuery.data, app) && (
            <Button
              variant="contained"
              startIcon={<DownloadOutlinedIcon />}
              onClick={() => {
                const ok = downloadAuthorizedSimulatedReceipt(
                  receiptQuery.data!,
                  app,
                  user?.clientReference,
                  {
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
                  }
                );
                if (ok) setReceiptDownloaded(true);
              }}
            >
              {dict.receipt.downloadReceiptBtn}
            </Button>
          )}
          <Button
            onClick={() => {
              setReceiptOpen(false);
              setReceiptDownloaded(false);
            }}
            variant="outlined"
          >
            {dict.common.close}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
