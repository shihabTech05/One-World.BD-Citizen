import React, { useMemo } from 'react';
import { Alert, Box, Button, Grid, Stack, Typography } from '@mui/material';
import { ArrowForward as ArrowForwardIcon } from '@mui/icons-material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import {
  ErrorState,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  SectionHeader,
} from '../../design-system/components/FeedbackStates';
import { DataTable, type DataTableColumn } from '../../design-system/components/DataTable';
import { StatusChip } from '../../design-system/components/StatusChip';
import { formatUserFacingApiError } from '../../api/contracts/runtimeValidators';
import type { CitizenApplication } from '../../api/contracts/types';
import { formatDateTime } from '../../utilities/format';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

function canRespondToEvidence(row: CitizenApplication): boolean {
  return (
    row.allowedActions.includes('RESPOND_EVIDENCE') &&
    row.evidenceRequests.some((r) => r.status === 'OPEN')
  );
}

export function IndividualDashboardPage() {
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const summaryQuery = useQuery({
    queryKey: citizenQueryKeys.dashboardSummary(queryScope),
    queryFn: ({ signal }) => citizenApi.getDashboardSummary(accessToken, signal),
    enabled: Boolean(accessToken),
  });

  const appsQuery = useQuery({
    queryKey: citizenQueryKeys.applications(queryScope),
    queryFn: ({ signal }) => citizenApi.listApplications(accessToken, signal),
    enabled: Boolean(accessToken),
  });

  const isLoading = summaryQuery.isLoading || appsQuery.isLoading;
  const error = summaryQuery.error || appsQuery.error;
  const summary = summaryQuery.data;
  const applications = appsQuery.data ?? [];

  const columns = useMemo<DataTableColumn<CitizenApplication>[]>(
    () => [
      {
        id: 'code',
        label: dict.common.applicationId,
        render: (row) => (
          <Typography
            variant="body2"
            sx={{ fontWeight: 700, fontFamily: DESIGN_TOKENS.typography.monoFont, whiteSpace: 'nowrap' }}
          >
            {row.applicationCode}
          </Typography>
        ),
      },
      {
        id: 'service',
        label: dict.common.service,
        render: (row) => (
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {dict.common.serbiaRs}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {row.formData.fm05.fm05_job_title_serbia || '—'}
            </Typography>
          </Box>
        ),
      },
      {
        id: 'status',
        label: dict.common.status,
        render: (row) => <StatusChip status={row.status} />,
      },
      {
        id: 'submitted',
        label: dict.common.submittedDate,
        render: (row) => {
          const timestamp = row.submittedAt || row.createdAt;
          return (
            <Typography variant="body2" color="text.secondary" className="tabular-nums" sx={{ whiteSpace: 'nowrap' }}>
              {timestamp ? formatDateTime(timestamp, language) : '—'}
            </Typography>
          );
        },
      },
      {
        id: 'actions',
        label: dict.common.actions,
        align: 'right',
        render: (row) => {
          const respondAllowed = canRespondToEvidence(row);
          return (
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
              {respondAllowed && (
                <Button
                  size="small"
                  color="error"
                  variant="contained"
                  sx={{ whiteSpace: 'nowrap' }}
                  onClick={() => navigate(`/portal/applications/${row.applicationId}/evidence`)}
                >
                  {dict.tracking.respondEvidence}
                </Button>
              )}
              <Button
                size="small"
                variant="outlined"
                sx={{ whiteSpace: 'nowrap' }}
                onClick={() => navigate(`/portal/applications/${row.applicationId}`)}
              >
                {dict.common.details}
              </Button>
            </Stack>
          );
        },
      },
    ],
    [dict, language, navigate]
  );

  const evidenceTarget = applications.find((a) => canRespondToEvidence(a));

  return (
    <Box>
      <PageHeader
        title={dict.dashboard.individualTitle}
        subtitle={dict.dashboard.individualSubtitle}
        breadcrumbs={[{ label: dict.nav.portal }, { label: dict.nav.dashboard }]}
        actions={
          <Button
            component={RouterLink}
            to="/portal/applications"
            variant="contained"
            endIcon={<ArrowForwardIcon />}
          >
            {dict.nav.applications}
          </Button>
        }
      />

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState
          message={formatUserFacingApiError(error, dict)}
          onRetry={() => {
            summaryQuery.refetch();
            appsQuery.refetch();
          }}
        />
      ) : (
        <Stack spacing={3.5}>
          {evidenceTarget && (
            <Alert
              severity="warning"
              sx={{
                flexDirection: { xs: 'column', md: 'row' },
                alignItems: { xs: 'flex-start', md: 'center' },
                '& .MuiAlert-action': {
                  pl: { xs: 0, md: 2 },
                  pt: { xs: 1, md: 0 },
                  ml: { xs: 0, md: 'auto' },
                  mr: 0,
                },
              }}
              action={
                <Button
                  size="small"
                  color="inherit"
                  sx={{ whiteSpace: 'normal', textAlign: 'left' }}
                  endIcon={<ArrowForwardIcon />}
                  onClick={() =>
                    navigate(`/portal/applications/${evidenceTarget.applicationId}/evidence`)
                  }
                >
                  {dict.tracking.respondEvidence}
                </Button>
              }
            >
              {dict.dashboard.actionRequiredBanner}
            </Alert>
          )}

          {summary && (
            <Grid container spacing={2.25}>
              <Grid size={{ xs: 6, md: 3 }}>
                <MetricCard
                  label={dict.dashboard.metricTotal}
                  value={applications.length}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <MetricCard
                  label={dict.dashboard.metricActive}
                  value={summary.activeCount}
                  emphasis="primary"
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <MetricCard
                  label={dict.dashboard.metricEvidence}
                  value={summary.evidenceRequiredCount}
                  emphasis={summary.evidenceRequiredCount > 0 ? 'warning' : 'default'}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <MetricCard
                  label={dict.dashboard.metricReports}
                  value={summary.releasedReportCount}
                  emphasis="success"
                />
              </Grid>
            </Grid>
          )}

          <Box>
            <SectionHeader title={dict.dashboard.recentApplications} />
            <DataTable
              rows={applications}
              columns={columns}
              rowKey={(row) => row.applicationId}
              searchPlaceholder={`${dict.common.search} (${dict.common.applicationId}...)`}
              searchAccessor={(row) =>
                `${row.applicationCode} ${row.formData.fm05.fm05_job_title_serbia}`
              }
              filterLabel={dict.common.status}
              filterAccessor={(row) => row.status}
              filterOptions={[
                { value: 'BD_OFFICE_INTAKE', label: dict.status.BD_OFFICE_INTAKE },
                { value: 'EVIDENCE_REQUESTED', label: dict.status.EVIDENCE_REQUESTED },
                { value: 'SERBIA_OFFICE_PROCESSING', label: dict.status.SERBIA_OFFICE_PROCESSING },
                { value: 'REPORT_RELEASED', label: dict.status.REPORT_RELEASED },
                { value: 'CANCELLED', label: dict.status.CANCELLED },
              ]}
              emptyTitle={dict.dashboard.emptyAppsTitle}
              emptyDescription={dict.dashboard.emptyAppsDesc}
              noMatchesTitle={dict.common.noMatchesTitle}
              noMatchesDescription={dict.common.noMatchesDescription}
              renderMobileCard={(row) => {
                const respondAllowed = canRespondToEvidence(row);
                return (
                  <Stack spacing={1.25}>
                    <Stack
                      direction="row"
                      spacing={1}
                      useFlexGap
                      sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
                    >
                      <Typography
                        variant="subtitle2"
                        sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, wordBreak: 'break-word' }}
                      >
                        {row.applicationCode}
                      </Typography>
                      <StatusChip status={row.status} />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      {dict.common.serbiaRs}
                    </Typography>
                    <Stack
                      direction="row"
                      spacing={1}
                      useFlexGap
                      sx={{ alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}
                    >
                      {respondAllowed && (
                        <Button
                          size="small"
                          variant="contained"
                          color="error"
                          onClick={() => navigate(`/portal/applications/${row.applicationId}/evidence`)}
                        >
                          {dict.tracking.respondEvidence}
                        </Button>
                      )}
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => navigate(`/portal/applications/${row.applicationId}`)}
                      >
                        {dict.common.details}
                      </Button>
                    </Stack>
                  </Stack>
                );
              }}
            />
          </Box>
        </Stack>
      )}
    </Box>
  );
}
