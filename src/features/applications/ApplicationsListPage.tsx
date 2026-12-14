import React, { useMemo } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import { AddCircleOutlined as AddCircleOutlineIcon } from '@mui/icons-material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { DataTable, type DataTableColumn } from '../../design-system/components/DataTable';
import { StatusChip } from '../../design-system/components/StatusChip';
import { formatUserFacingApiError } from '../../api/contracts/runtimeValidators';
import type { CitizenApplication } from '../../api/contracts/types';
import { formatDateTime } from '../../utilities/format';
import { selectDisplayName } from '../../utilities/localizeRecord';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

export function ApplicationsListPage() {
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const appsQuery = useQuery({
    queryKey: citizenQueryKeys.applications(queryScope),
    queryFn: ({ signal }) => citizenApi.listApplications(accessToken, signal),
    enabled: Boolean(accessToken),
  });

  const isCompany = user?.accountType === 'COMPANY';

  const columns: DataTableColumn<CitizenApplication>[] = [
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
      id: 'applicant',
      label: dict.common.applicant,
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {selectDisplayName(
            language,
            row.formData.fm02.fm02_full_name_en,
            row.formData.fm02.fm02_full_name_bn
          )}
        </Typography>
      ),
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
          {row.status === 'REOPENED_FOR_CORRECTION' && (
            <Button
              size="small"
              variant="contained"
              color="warning"
              onClick={() => navigate(`/portal/applications/${row.applicationId}/edit`)}
            >
              {dict.tracking.correctReopened}
            </Button>
          )}
          {row.status === 'EVIDENCE_REQUESTED' && (
            <Button
              size="small"
              variant="contained"
              color="error"
              onClick={() => navigate(`/portal/applications/${row.applicationId}/evidence`)}
            >
              {dict.tracking.respondEvidence}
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
  ];

  return (
    <Box>
      <PageHeader
        title={dict.nav.applications}
        subtitle={
          isCompany ? dict.dashboard.companySubtitle : dict.dashboard.individualSubtitle
        }
        breadcrumbs={[
          { label: dict.nav.portal, to: isCompany ? '/portal/company' : '/portal/individual' },
          { label: dict.nav.applications },
        ]}
        actions={
          <Button
            component={RouterLink}
            to={isCompany ? '/portal/company/roster' : '/portal/applications/new'}
            variant="contained"
            startIcon={<AddCircleOutlineIcon />}
          >
            {isCompany ? dict.dashboard.manageRoster : dict.dashboard.startNewApp}
          </Button>
        }
      />

      {appsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : appsQuery.error ? (
        <ErrorState
          message={formatUserFacingApiError(appsQuery.error, dict)}
          onRetry={() => appsQuery.refetch()}
        />
      ) : (
        <DataTable
          rows={appsQuery.data ?? []}
          columns={columns}
          rowKey={(row) => row.applicationId}
          searchPlaceholder={dict.common.search}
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
            { value: 'REOPENED_FOR_CORRECTION', label: dict.status.REOPENED_FOR_CORRECTION },
            { value: 'EVIDENCE_REQUESTED', label: dict.status.EVIDENCE_REQUESTED },
            { value: 'SERBIA_OFFICE_PROCESSING', label: dict.status.SERBIA_OFFICE_PROCESSING },
            { value: 'REPORT_RELEASED', label: dict.status.REPORT_RELEASED },
            { value: 'CANCELLED', label: dict.status.CANCELLED },
          ]}
          emptyTitle={dict.dashboard.emptyAppsTitle}
          emptyDescription={dict.dashboard.emptyAppsDesc}
          emptyAction={
            <Button
              component={RouterLink}
              to={isCompany ? '/portal/company/roster' : '/portal/applications/new'}
              variant="contained"
              startIcon={<AddCircleOutlineIcon />}
            >
              {isCompany ? dict.dashboard.manageRoster : dict.dashboard.startNewApp}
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
              <Typography variant="body2">
                {selectDisplayName(
                  language,
                  row.formData.fm02.fm02_full_name_en,
                  row.formData.fm02.fm02_full_name_bn
                )}
              </Typography>
              <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                {row.paymentStatus ? <StatusChip status={row.paymentStatus} /> : <Typography variant="body2" color="text.secondary">—</Typography>}
                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                  {row.status === 'DRAFT' && (
                    <Button
                      size="small"
                      variant="contained"
                      onClick={() => navigate(`/portal/applications/${row.applicationId}/edit`)}
                    >
                      {dict.tracking.resumeDraft}
                    </Button>
                  )}
                  {row.status === 'REOPENED_FOR_CORRECTION' && (
                    <Button
                      size="small"
                      variant="contained"
                      color="warning"
                      onClick={() => navigate(`/portal/applications/${row.applicationId}/edit`)}
                    >
                      {dict.tracking.correctReopened}
                    </Button>
                  )}
                  {row.status === 'EVIDENCE_REQUESTED' && (
                    <Button
                      size="small"
                      variant="contained"
                      color="error"
                      onClick={() => navigate(`/portal/applications/${row.applicationId}/evidence`)}
                    >
                      {dict.tracking.respondEvidence}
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
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => navigate(`/portal/applications/${row.applicationId}`)}
                  >
                    {dict.common.view}
                  </Button>
                </Stack>
              </Stack>
            </Stack>
          )}
        />
      )}
    </Box>
  );
}
