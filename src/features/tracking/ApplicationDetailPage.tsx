import React, { useEffect, useMemo, useState } from 'react';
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
  ArrowBackOutlined as ArrowBackOutlinedIcon,
  CancelOutlined as CancelOutlinedIcon,
  CheckCircle as CheckCircleIcon,
  DownloadOutlined as DownloadOutlinedIcon,
  ErrorOutlined as ErrorOutlinedIcon,
  HourglassEmptyOutlined as HourglassEmptyOutlinedIcon,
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
import { appConfig } from '../../app/configuration/env';
import {
  hasAccountPermission,
  sanitizeCitizenDisplayEmail,
} from '../../app/configuration/sessionRules';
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
import { formatCurrencyAmount, formatCurrencyEur, formatDateTime, toLocaleDigits } from '../../utilities/format';
import type { ApplicationStatus, LanguageCode, PaymentReceipt } from '../../api/contracts/types';

const CARD_SX = {
  borderRadius: '18px',
  borderColor: '#E4E9ED',
  bgcolor: '#FFFFFF',
  boxShadow: 'none',
};

function CaseProgressStrip({
  status,
  language,
  labels,
}: {
  status: ApplicationStatus;
  language: LanguageCode;
  labels: {
    received: string;
    review: string;
    actionNeeded: string;
    ready: string;
    cancelled: string;
  };
}) {
  if (status === 'CANCELLED') {
    return (
      <Card variant="outlined" sx={{ ...CARD_SX, mb: 2.5 }}>
        <CardContent sx={{ p: { xs: 2, sm: 2.5 }, '&:last-child': { pb: { xs: 2, sm: 2.5 } } }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', color: 'text.secondary' }}>
            <CancelOutlinedIcon fontSize="small" color="error" />
            <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
              {labels.cancelled}
            </Typography>
          </Stack>
        </CardContent>
      </Card>
    );
  }

  const isActionNeeded = status === 'EVIDENCE_REQUESTED' || status === 'REOPENED_FOR_CORRECTION';
  const activeIndex =
    status === 'REPORT_RELEASED'
      ? 3
      : status === 'SERBIA_OFFICE_PROCESSING' ||
          status === 'READY_FOR_TRANSFER' ||
          status === 'TRANSFERRED' ||
          isActionNeeded
        ? 1
        : 0;

  const steps = [
    {
      key: 'received',
      label: labels.received,
      state: activeIndex > 0 ? 'done' : 'active',
    },
    {
      key: 'review',
      label: isActionNeeded ? labels.actionNeeded : labels.review,
      state: activeIndex > 1 ? 'done' : activeIndex === 1 ? (isActionNeeded ? 'warning' : 'active') : 'todo',
    },
    {
      key: 'ready',
      label: labels.ready,
      state: activeIndex >= 3 ? 'done' : 'todo',
    },
  ] as const;

  return (
    <Card variant="outlined" sx={{ ...CARD_SX, mb: 2.5 }}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 }, '&:last-child': { pb: { xs: 2, sm: 2.5 } } }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: { xs: 1, sm: 2 },
            position: 'relative',
          }}
        >
          {steps.map((step, idx) => {
            const isDone = step.state === 'done';
            const isWarn = step.state === 'warning';
            const isActive = step.state === 'active';

            const circleBg = isDone
              ? '#1E7A56'
              : isWarn
                ? '#B42318'
                : isActive
                  ? '#2A5F82'
                  : '#EEF2F5';
            const circleColor = isDone || isWarn || isActive ? '#FFFFFF' : '#7A8794';
            const labelColor = isDone
              ? '#1E7A56'
              : isWarn
                ? '#B42318'
                : isActive
                  ? '#1F3A4D'
                  : 'text.secondary';

            return (
              <Stack
                key={step.key}
                spacing={0.75}
                sx={{ alignItems: 'center', textAlign: 'center', position: 'relative' }}
              >
                {idx > 0 && (
                  <Box
                    aria-hidden
                    sx={{
                      position: 'absolute',
                      top: 14.5,
                      right: '50%',
                      left: '-50%',
                      height: 3,
                      borderRadius: 2,
                      bgcolor:
                        idx <= activeIndex
                          ? isWarn
                            ? '#F0C7C3'
                            : '#B7DFCE'
                          : '#E4E9ED',
                      zIndex: 0,
                    }}
                  />
                )}
                <Box
                  sx={{
                    mt: '0 !important',
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    bgcolor: circleBg,
                    color: circleColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    position: 'relative',
                    zIndex: 1,
                    boxShadow: isActive ? '0 0 0 4px rgba(42, 95, 130, 0.14)' : isWarn ? '0 0 0 4px rgba(180, 35, 24, 0.14)' : 'none',
                  }}
                >
                  {isDone ? (
                    <CheckCircleIcon sx={{ fontSize: 18 }} />
                  ) : isWarn ? (
                    <ErrorOutlinedIcon sx={{ fontSize: 18 }} />
                  ) : isActive ? (
                    <HourglassEmptyOutlinedIcon sx={{ fontSize: 16 }} />
                  ) : (
                    toLocaleDigits(idx + 1, language)
                  )}
                </Box>
                <Typography
                  variant="caption"
                  sx={{
                    fontWeight: isDone || isActive || isWarn ? 700 : 500,
                    color: labelColor,
                    fontSize: { xs: '0.72rem', sm: '0.8rem' },
                    lineHeight: 1.25,
                  }}
                >
                  {step.label}
                </Typography>
              </Stack>
            );
          })}
        </Box>
      </CardContent>
    </Card>
  );
}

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

function formatReceiptAmount(order: PaymentReceipt, language: LanguageCode): string {
  return formatCurrencyAmount(order.total, order.currency, language);
}

export function ApplicationDetailPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const { user, session, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();

  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptDownloaded, setReceiptDownloaded] = useState(false);

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const appQuery = useQuery({
    queryKey: [...citizenQueryKeys.applicationDetail(queryScope, applicationId), language],
    queryFn: ({ signal }) => citizenApi.getApplicationDetail(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(accessToken && applicationId),
  });

  const isSimulationProfileEligible =
    Boolean(accessToken && applicationId) &&
    (session?.authMode === 'SIMULATION_PASSWORD' ||
      appConfig.simulationIntegrationMode ||
      appConfig.useDevSandbox);

  const simulationProfileQuery = useQuery({
    queryKey: citizenQueryKeys.simulationCaseProfile(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getSimulationCaseProfile(accessToken, applicationId!, signal),
    enabled: isSimulationProfileEligible,
    retry: false,
  });

  const requestsQuery = useQuery({
    queryKey: [...citizenQueryKeys.caseRequests(queryScope, applicationId), language],
    queryFn: ({ signal }) => citizenApi.listCaseRequests(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(accessToken && applicationId && appQuery.data &&
      (!appQuery.data.trackingOnly || appQuery.data.allowedActions.includes('RESPOND_EVIDENCE'))),
  });

  const canViewReports = hasAccountPermission(user, 'VIEW_VERIFICATION_REPORTS');

  const releasedReportQuery = useQuery({
    queryKey: citizenQueryKeys.releasedReport(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getReleasedReport(accessToken, applicationId!, signal),
    enabled: Boolean(
      accessToken &&
        applicationId &&
        canViewReports &&
        (appQuery.data?.status === 'REPORT_RELEASED' ||
          appQuery.data?.allowedActions.includes('VIEW_REPORT') ||
          (appQuery.data?.reports.length ?? 0) > 0)
    ),
  });

  const refQuery = useQuery({
    queryKey: citizenQueryKeys.referenceDatasets(queryScope, language, Boolean(accessToken)),
    queryFn: ({ signal }) => citizenApi.getReferenceDatasets(signal, language, accessToken),
    enabled: Boolean(accessToken),
  });

  const appCanViewReceipt = Boolean(appQuery.data?.allowedActions.includes('VIEW_RECEIPT'));

  useEffect(() => {
    setReceiptOpen(false);
    setReceiptDownloaded(false);
  }, [applicationId, user?.userId, sessionGeneration]);

  useEffect(() => {
    if (appQuery.data && !appCanViewReceipt && receiptOpen) {
      setReceiptOpen(false);
      setReceiptDownloaded(false);
    }
  }, [appQuery.data, appCanViewReceipt, receiptOpen]);

  const receiptQuery = useQuery({
    queryKey: [...citizenQueryKeys.paymentReceipt(queryScope, applicationId), language],
    queryFn: ({ signal }) => citizenApi.getPaymentReceipt(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(receiptOpen && accessToken && applicationId && appCanViewReceipt),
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
          if (
            canViewReports &&
            (appQuery.data?.status === 'REPORT_RELEASED' || (appQuery.data?.reports.length ?? 0) > 0)
          ) {
            releasedReportQuery.refetch();
          }
        }}
      />
    );
  }

  const app = appQuery.data;
  const resolvedRequests =
    requestsQuery.data !== undefined
      ? requestsQuery.data
      : requestsQuery.isLoading || requestsQuery.isError
        ? []
        : app.evidenceRequests;
  const hasOpenEvidenceRequest = resolvedRequests.some((req) => req.status === 'OPEN');
  const canRespondEvidence =
    app.allowedActions.includes('RESPOND_EVIDENCE') && hasOpenEvidenceRequest;
  const canViewReceipt = app.allowedActions.includes('VIEW_RECEIPT');

  // Never authorize viewing from cached embedded app.reports while A80 is loading,
  // failed, denied, withdrawn, or superseded.
  const releasedReport =
    canViewReports &&
    releasedReportQuery.isSuccess &&
    releasedReportQuery.data &&
    !releasedReportQuery.data.withdrawn &&
    releasedReportQuery.data.status === 'RELEASED'
      ? releasedReportQuery.data
      : undefined;

  const claimStatusLabel =
    app.citizenClaimStatus && Object.prototype.hasOwnProperty.call(dict.status, app.citizenClaimStatus)
      ? dict.status[app.citizenClaimStatus]
      : app.citizenClaimStatus
        ? dict.common.statusUnavailable
        : '—';

  const receiptMissing =
    receiptQuery.error instanceof ApiClientError && receiptQuery.error.shape.statusCode === 404;

  const handleBack = () => {
    const historyState = window.history.state as { idx?: number } | null;
    if (typeof historyState?.idx === 'number' && historyState.idx > 0) {
      navigate(-1);
    } else {
      navigate('/portal/applications');
    }
  };

  return (
    <Box>
      <Box sx={{ mb: 1.75 }}>
        <Button
          size="small"
          variant="outlined"
          startIcon={<ArrowBackOutlinedIcon sx={{ fontSize: 17 }} />}
          onClick={handleBack}
          sx={{
            px: 1.75,
            minHeight: 44,
            borderRadius: '10px',
            backgroundColor: '#FFFFFF',
            borderColor: '#D6E0E2',
            color: '#14222B',
            fontWeight: 600,
            '&:hover': { backgroundColor: '#F4F8FA', borderColor: '#B5C8CF' },
          }}
        >
          {dict.common.back}
        </Button>
      </Box>
      <PageHeader
        compact
        title={app.applicationCode}
        subtitle={dict.tracking.subtitle}
        actions={
          <Stack
            direction="row"
            spacing={1}
            useFlexGap
            sx={{ alignItems: 'center', flexWrap: 'wrap', width: { xs: '100%', sm: 'auto' } }}
          >
            <StatusChip status={app.status} />
            {canViewReceipt && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<ReceiptLongOutlinedIcon />}
                onClick={() => setReceiptOpen(true)}
                sx={{ minHeight: 44, borderRadius: '10px' }}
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
                sx={{ minHeight: 44, borderRadius: '10px' }}
              >
                {dict.tracking.respondEvidence}
              </Button>
            )}
            {Boolean(releasedReport) && (
              <Button
                variant="contained"
                size="small"
                startIcon={<VerifiedUserOutlinedIcon />}
                onClick={() => navigate('/portal/reports')}
                sx={{ minHeight: 44, borderRadius: '10px' }}
              >
                {dict.tracking.viewReport}
              </Button>
            )}
          </Stack>
        }
      />

      <CaseProgressStrip
        status={app.status}
        language={language}
        labels={{
          received: dict.status.BD_OFFICE_INTAKE,
          review: dict.status.SERBIA_OFFICE_PROCESSING,
          actionNeeded: dict.status.EVIDENCE_REQUESTED,
          ready: dict.status.REPORT_RELEASED,
          cancelled: dict.status.CANCELLED,
        }}
      />

      {canRespondEvidence && (
        <Alert
          severity="warning"
          sx={{ mb: 2.5, borderRadius: '14px' }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => navigate(`/portal/applications/${app.applicationId}/evidence`)}
              sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}
            >
              {dict.tracking.respondEvidence}
            </Button>
          }
        >
          {dict.dashboard.actionRequiredBanner}
        </Alert>
      )}

      {app.trackingOnly ? (
        <Card variant="outlined" sx={CARD_SX}>
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
              {dict.tracking.title}
            </Typography>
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
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Stack spacing={2.5}>
            <Card variant="outlined" sx={CARD_SX}>
              <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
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
                  {(() => {
                    const simProfile = simulationProfileQuery.data;
                    const readField = (
                      source: Readonly<Record<string, unknown>> | string | undefined,
                      keys: readonly string[]
                    ): string => {
                      if (!source) return '';
                      if (typeof source === 'string') return source.trim();
                      for (const key of keys) {
                        const val = source[key];
                        if (typeof val === 'string' && val.trim()) {
                          return val.trim();
                        }
                      }
                      return '';
                    };
                    const submittingCompanyName =
                      readField(simProfile?.submittingCompany, ['name', 'companyName', 'company_name']) ||
                      app.submittedByCompanyName ||
                      '';
                    const personalFullNameEn =
                      readField(simProfile?.personal, ['fullNameEn', 'full_name_en']) ||
                      app.formData.fm02.fm02_full_name_en;
                    const personalFullNameBn =
                      readField(simProfile?.personal, ['fullNameBn', 'full_name_bn']) ||
                      app.formData.fm02.fm02_full_name_bn;
                    const personalPassport =
                      readField(simProfile?.personal, ['passportNumber', 'passport_number']) ||
                      app.formData.fm03.fm03_passport_number;
                    const personalPhone =
                      readField(simProfile?.personal, ['phone', 'mobile']) ||
                      app.formData.fm04.fm04_mobile_number;
                    const safeEmail = sanitizeCitizenDisplayEmail(
                      readField(simProfile?.personal, ['email']) || app.formData.fm04.fm04_email,
                      session?.authMode === 'SIMULATION_PASSWORD'
                    );
                    return (
                      <>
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
                        {submittingCompanyName && (
                          <DetailField
                            label={dict.common.submittingCompany}
                            value={submittingCompanyName}
                          />
                        )}
                        {simProfile?.officeStage && (
                          <DetailField
                            label={dict.tracking.officeStageLabel}
                            value={simProfile.officeStage.replace(/_/g, ' ')}
                          />
                        )}
                        <DetailField
                          label={dict.wizard.fm02.fullNameEn}
                          value={personalFullNameEn}
                        />
                        <DetailField
                          label={dict.wizard.fm02.fullNameBn}
                          value={personalFullNameBn}
                        />
                        <DetailField
                          label={dict.wizard.fm02.nidNumber}
                          value={app.formData.fm02.fm02_nid_number}
                        />
                        <DetailField
                          label={dict.wizard.fm03.passportNumber}
                          value={personalPassport}
                        />
                        <DetailField
                          label={dict.wizard.fm04.mobile}
                          value={personalPhone}
                        />
                        {safeEmail ? (
                          <DetailField label={dict.wizard.fm04.email} value={safeEmail} />
                        ) : null}
                      </>
                    );
                  })()}
                </Grid>

                <Divider sx={{ my: 2.5 }} />

                <Grid container spacing={1.75}>
                  {(() => {
                    const emp = simulationProfileQuery.data?.declaredEmployer;
                    const empName =
                      typeof emp === 'string'
                        ? emp.trim()
                        : emp && typeof emp.name === 'string'
                          ? emp.name.trim()
                          : emp && typeof emp.employerName === 'string'
                            ? emp.employerName.trim()
                            : '';
                    const empRole =
                      emp && typeof emp === 'object' && typeof emp.roleTitle === 'string'
                        ? emp.roleTitle.trim()
                        : emp && typeof emp === 'object' && typeof emp.jobTitleSerbia === 'string'
                          ? emp.jobTitleSerbia.trim()
                          : '';
                    return (
                      <>
                        <DetailField
                          label={dict.wizard.fm05.employerName}
                          value={empName || app.formData.fm05.fm05_serbia_employer_name}
                        />
                        <DetailField
                          label={dict.wizard.fm05.jobTitleSerbia}
                          value={empRole || app.formData.fm05.fm05_job_title_serbia}
                        />
                      </>
                    );
                  })()}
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

            <Card variant="outlined" sx={CARD_SX}>
              <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
                  {dict.tracking.documentsHeading}
                </Typography>
                {simulationProfileQuery.data &&
                simulationProfileQuery.data.documents.length > 0 &&
                simulationProfileQuery.data.documents.every((d) => d.simulatedReference) &&
                session?.authMode === 'SIMULATION_PASSWORD' ? (
                  <Stack spacing={1.25}>
                    <Alert severity="info" sx={{ borderRadius: '12px' }}>
                      {dict.tracking.simulatedDocumentsNotice}
                    </Alert>
                    {simulationProfileQuery.data.documents.map((doc) => (
                      <Box
                        key={`${doc.fileId}-${doc.version}`}
                        sx={{
                          p: 1.5,
                          borderRadius: '12px',
                          border: '1px solid #E4E9ED',
                          backgroundColor: '#FAFDFD',
                        }}
                      >
                        <Stack
                          direction={{ xs: 'column', sm: 'row' }}
                          spacing={1}
                          sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
                        >
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700, wordBreak: 'break-word' }}>
                              {doc.reference}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {doc.fieldId} · v{toLocaleDigits(doc.version, language)}
                            </Typography>
                          </Box>
                          <Typography
                            variant="caption"
                            sx={{
                              px: 1,
                              py: 0.3,
                              borderRadius: '8px',
                              backgroundColor: '#EAF3F4',
                              color: '#184A5E',
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {doc.result}
                          </Typography>
                        </Stack>
                      </Box>
                    ))}
                  </Stack>
                ) : (
                  <DocumentUploader
                    slots={refQuery.data.documentSlots}
                    documents={app.documents}
                    readOnly
                    onAuthorizePreview={(docId) =>
                      citizenApi.getAuthorizedDocumentPreview(accessToken, app.applicationId, docId)
                    }
                  />
                )}
              </CardContent>
            </Card>
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, lg: 5 }}>
          <Card variant="outlined" sx={CARD_SX}>
            <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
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
                  value={formatReceiptAmount(receiptQuery.data, language)}
                />
                <DetailField
                  label={dict.payment.paidAt}
                  value={formatDateTime(receiptQuery.data.issuedAt, language, true)}
                />
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                    {dict.common.status}
                  </Typography>
                  {(receiptQuery.data.status ?? app.paymentStatus) ? (
                    <StatusChip status={(receiptQuery.data.status ?? app.paymentStatus)!} />
                  ) : (
                    <Typography variant="body1" color="text.secondary">—</Typography>
                  )}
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
