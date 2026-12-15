import React, { useMemo } from 'react';
import { Alert, Box, Button, Grid, Stack, Typography } from '@mui/material';
import { GroupsOutlined as GroupsOutlinedIcon } from '@mui/icons-material';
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
import { selectDisplayName } from '../../utilities/localizeRecord';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

export function CompanyDashboardPage() {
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
        <Typography variant="body2" sx={{ fontWeight: 700, fontFamily: DESIGN_TOKENS.typography.monoFont, whiteSpace: 'nowrap' }}>
          {row.applicationCode}
        </Typography>
      ),
    },
    {
      id: 'citizen',
      label: dict.common.applicant,
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {selectDisplayName(
              language,
              row.formData.fm02.fm02_full_name_en,
              row.formData.fm02.fm02_full_name_bn
            )}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, whiteSpace: 'nowrap' }}>
            {row.formData.fm03.fm03_passport_number || '—'}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'claim',
      label: dict.company.claimStatusCol,
      render: (row) => {row.citizenClaimStatus ? <StatusChip status={row.citizenClaimStatus} /> : <Typography variant="body2" color="text.secondary">—</Typography>},
    },
    {
      id: 'status',
      label: dict.common.status,
      render: (row) => <StatusChip status={row.status} />,
    },
    {
      id: 'payment',
      label: dict.common.payment,
      render: (row) => {row.paymentStatus ? <StatusChip status={row.paymentStatus} /> : <Typography variant="body2" color="text.secondary">—</Typography>},
    },
    {
      id: 'updated',
      label: dict.common.updated,
      render: (row) => (
        <Typography variant="body2" color="text.secondary" className="tabular-nums" sx={{ whiteSpace: 'nowrap' }}>
          {row.updatedAt ? formatDateTime(row.updatedAt, language) : '—'}
        </Typography>
      ),
    },
    {
      id: 'actions',
      label: dict.common.actions,
      align: 'right',
      render: (row) => (
        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
          {row.status === 'DRAFT' && (
            <Button
              size="small"
              variant="contained"
              onClick={() => navigate(`/portal/applications/${row.applicationId}/edit`)}
            >
              {dict.tracking.resumeDraft}
            </Button>
          )}
          {row.status === 'SUBMITTED_PENDING_PAYMENT' && (
            <Button
              size="small"
              variant="contained"
              onClick={() => navigate(`/portal/applications/${row.applicationId}/payment`)}
            >
              {dict.tracking.goToPayment}
            </Button>
          )}
          {row.status === 'REOPENED_FOR_CORRECTION' && (
            <Button
              size="small"
              color="warning"
              variant="contained"
              onClick={() => navigate(`/portal/applications/${row.applicationId}/edit`)}
            >
              {dict.tracking.correctReopened}
            </Button>
          )}
          {row.status === 'EVIDENCE_REQUESTED' && (
            <Button
              size="small"
              color="error"
              variant="contained"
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
            {dict.common.view}
          </Button>
        </Stack>
      ),
    },
    ],
    [dict, language, navigate]
  );

  return (
    <Box>
      <PageHeader
        title={`${dict.dashboard.companyTitle}${user?.companyName ? ` · ${user.companyName}` : ''}`}
        subtitle={dict.dashboard.companySubtitle}
        breadcrumbs={[{ label: dict.nav.portal }, { label: dict.nav.dashboard }]}
        actions={
          <Button
            component={RouterLink}
            to="/portal/company/roster"
            variant="contained"
            startIcon={<GroupsOutlinedIcon />}
          >
            {dict.dashboard.manageRoster}
          </Button>
        }
      />

      <Alert severity="info" sx={{ mb: 3 }}>
        {dict.dashboard.isolationNotice}
      </Alert>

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
          {summary && (
            <Grid container spacing={2.25}>
              <Grid size={{ xs: 6, md: 3 }}>
                <MetricCard
                  label={dict.dashboard.metricRoster}
                  value={summary.rosterCitizenCount ?? '—'}
                  emphasis="primary"
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <MetricCard
                  label={dict.dashboard.metricClaimed}
                  value={summary.claimedCitizenCount ?? '—'}
                  emphasis="success"
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <MetricCard label={dict.dashboard.metricActive} value={summary.activeCount} />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <MetricCard label={dict.dashboard.metricDrafts} value={summary.draftCount} />
              </Grid>
            </Grid>
          )}

          <Box>
            <SectionHeader title={dict.dashboard.companyApplications} />
            <DataTable
              rows={applications}
              columns={columns}
              rowKey={(row) => row.applicationId}
              searchPlaceholder={`${dict.common.search} (${dict.common.applicant}, ${dict.common.applicationId})`}
              searchAccessor={(row) =>
                `${row.applicationCode} ${row.formData.fm02.fm02_full_name_en} ${row.formData.fm03.fm03_passport_number}`
              }
              filterLabel={dict.common.status}
              filterAccessor={(row) => row.status}
              filterOptions={[
                { value: 'DRAFT', label: dict.status.DRAFT },
                { value: 'SUBMITTED_PENDING_PAYMENT', label: dict.status.SUBMITTED_PENDING_PAYMENT },
                { value: 'PAID_PENDING_ACTIVATION', label: dict.status.PAID_PENDING_ACTIVATION },
                { value: 'BD_OFFICE_INTAKE', label: dict.status.BD_OFFICE_INTAKE },
                { value: 'EVIDENCE_REQUESTED', label: dict.status.EVIDENCE_REQUESTED },
                { value: 'REOPENED_FOR_CORRECTION', label: dict.status.REOPENED_FOR_CORRECTION },
                { value: 'SERBIA_OFFICE_PROCESSING', label: dict.status.SERBIA_OFFICE_PROCESSING },
                { value: 'REPORT_RELEASED', label: dict.status.REPORT_RELEASED },
              ]}
              emptyTitle={dict.dashboard.emptyAppsTitle}
              emptyDescription={dict.dashboard.emptyAppsDesc}
              emptyAction={
                <Button component={RouterLink} to="/portal/company/roster" variant="contained">
                  {dict.dashboard.manageRoster}
                </Button>
              }
              renderMobileCard={(row) => (
                <Stack spacing={1.25}>
                  <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    <Typography variant="subtitle2" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, wordBreak: 'break-word' }}>
                      {row.applicationCode}
                    </Typography>
                    <StatusChip status={row.status} />
                  </Stack>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {selectDisplayName(
                      language,
                      row.formData.fm02.fm02_full_name_en,
                      row.formData.fm02.fm02_full_name_bn
                    )}
                  </Typography>
                  <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    {row.citizenClaimStatus ? <StatusChip status={row.citizenClaimStatus} /> : <Typography variant="body2" color="text.secondary">—</Typography>}
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => navigate(`/portal/applications/${row.applicationId}`)}
                    >
                      {dict.common.view}
                    </Button>
                  </Stack>
                </Stack>
              )}
            />
          </Box>
        </Stack>
      )}
    </Box>
  );
}
