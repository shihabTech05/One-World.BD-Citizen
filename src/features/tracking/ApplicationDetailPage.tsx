import React, { useMemo } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import { PaymentOutlined as PaymentOutlinedIcon } from '@mui/icons-material';
import { ReceiptLongOutlined as ReceiptLongOutlinedIcon } from '@mui/icons-material';
import { UploadFileOutlined as UploadFileOutlinedIcon } from '@mui/icons-material';
import { VerifiedUserOutlined as VerifiedUserOutlinedIcon } from '@mui/icons-material';
import { EditNoteOutlined as EditNoteOutlinedIcon } from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { formatUserFacingApiError } from '../../api/contracts/runtimeValidators';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { StatusChip } from '../../design-system/components/StatusChip';
import { LifecycleTimeline } from '../../design-system/components/LifecycleTimeline';
import { DocumentUploader } from '../../design-system/components/DocumentUploader';
import { formatCurrencyEur, formatDateTime, toLocaleDigits } from '../../utilities/format';
import { selectLocalizedText } from '../../utilities/localizeRecord';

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

export function ApplicationDetailPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const appQuery = useQuery({
    queryKey: citizenQueryKeys.applicationDetail(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getApplicationDetail(accessToken, applicationId!, signal),
    enabled: Boolean(accessToken && applicationId),
  });

  const requestsQuery = useQuery({
    queryKey: citizenQueryKeys.caseRequests(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.listCaseRequests(accessToken, applicationId!, signal),
    enabled: Boolean(accessToken && applicationId),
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

  const dashboardHome =
    user?.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual';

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
  const embeddedReleased = app.reports.find((r) => r.status === 'RELEASED');
  const releasedReport =
    releasedReportQuery.data !== undefined
      ? releasedReportQuery.data &&
        !releasedReportQuery.data.withdrawn &&
        releasedReportQuery.data.status === 'RELEASED'
        ? releasedReportQuery.data
        : undefined
      : embeddedReleased;

  return (
    <Box>
      <PageHeader
        title={app.applicationCode}
        subtitle={`${dict.tracking.subtitle} · ${dict.common.revisionLabel} ${toLocaleDigits(app.revision, language)}`}
        breadcrumbs={[
          { label: dict.nav.portal, to: dashboardHome },
          { label: dict.nav.applications, to: '/portal/applications' },
          { label: app.applicationCode },
        ]}
        actions={
          <Stack direction="row" spacing={1.25} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
            <StatusChip status={app.status} />
            {app.allowedActions.includes('EDIT_DRAFT') && (
              <Button
                variant="contained"
                size="small"
                startIcon={<EditNoteOutlinedIcon />}
                onClick={() => navigate(`/portal/applications/${app.applicationId}/edit`)}
              >
                {dict.tracking.resumeDraft}
              </Button>
            )}
            {app.allowedActions.includes('INITIATE_PAYMENT') && (
              <Button
                variant="contained"
                size="small"
                startIcon={<PaymentOutlinedIcon />}
                onClick={() => navigate(`/portal/applications/${app.applicationId}/payment`)}
              >
                {dict.tracking.goToPayment}
              </Button>
            )}
            {app.allowedActions.includes('VIEW_RECEIPT') && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<ReceiptLongOutlinedIcon />}
                onClick={() => navigate(`/portal/applications/${app.applicationId}/payment`)}
              >
                {dict.tracking.viewReceipt}
              </Button>
            )}
            {app.allowedActions.includes('CORRECT_REOPENED') && (
              <Button
                variant="contained"
                color="warning"
                size="small"
                startIcon={<EditNoteOutlinedIcon />}
                onClick={() => navigate(`/portal/applications/${app.applicationId}/edit`)}
              >
                {dict.tracking.correctReopened}
              </Button>
            )}
            {app.allowedActions.includes('RESPOND_EVIDENCE') && (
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
            {releasedReport && (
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

      {app.status === 'REOPENED_FOR_CORRECTION' && (
        <Alert
          severity="warning"
          sx={{ mb: 3 }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => navigate(`/portal/applications/${app.applicationId}/edit`)}
            >
              {dict.tracking.correctReopened}
            </Button>
          }
        >
          {(() => {
            const resolvedRequests =
              requestsQuery.data && requestsQuery.data.length > 0
                ? requestsQuery.data
                : app.evidenceRequests;
            const reopenPrompt = resolvedRequests.find(
              (req) => req.status === 'OPEN' && req.allowReopenedCorrection
            );
            return reopenPrompt
              ? selectLocalizedText(language, {
                  en: reopenPrompt.reasonEn,
                  bn: reopenPrompt.reasonBn,
                  sr: reopenPrompt.reasonSr,
                })
              : dict.wizard.reopenedBannerBody;
          })()}
        </Alert>
      )}

      {app.status === 'EVIDENCE_REQUESTED' && (
        <Alert
          severity="error"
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

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Stack spacing={3}>
            <Card variant="outlined">
              <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', mb: 2 }}>
                  <Typography variant="h6">{dict.tracking.lockedSnapshot}</Typography>
                  {app.paymentStatus ? <StatusChip status={app.paymentStatus} /> : <Typography variant="body2" color="text.secondary">—</Typography>}
                </Stack>
                <Grid container spacing={1.75}>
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
                  <DetailField
                    label={dict.company.claimStatusCol}
                    value={app.citizenClaimStatus ? dict.status[app.citizenClaimStatus] : '—'}
                  />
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
    </Box>
  );
}
