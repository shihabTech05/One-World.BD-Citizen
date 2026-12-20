import React, { useMemo } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { DataTable, type DataTableColumn } from '../../design-system/components/DataTable';
import { CitizenTextField } from '../../design-system/components/FormControls';
import { StatusChip } from '../../design-system/components/StatusChip';
import { formatUserFacingApiError } from '../../api/contracts/runtimeValidators';
import type { CitizenApplication } from '../../api/contracts/types';
import { formatDateTime } from '../../utilities/format';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

const ALLOWED_PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;

const CLIENT_VISIBLE_STATUS_OPTIONS = [
  'BD_OFFICE_INTAKE',
  'EVIDENCE_REQUESTED',
  'SERBIA_OFFICE_PROCESSING',
  'REPORT_RELEASED',
  'CANCELLED',
] as const;

function getSubmittedTimestamp(row: CitizenApplication): string | undefined {
  return row.submittedAt || row.createdAt || undefined;
}

function compareApplicationsBySubmittedDesc(a: CitizenApplication, b: CitizenApplication): number {
  const aIso = getSubmittedTimestamp(a);
  const bIso = getSubmittedTimestamp(b);
  const aMs = aIso ? Date.parse(aIso) : Number.NaN;
  const bMs = bIso ? Date.parse(bIso) : Number.NaN;
  const aValid = Number.isFinite(aMs);
  const bValid = Number.isFinite(bMs);

  // Submitted date descending, nulls last, applicationId descending tie-breaker.
  if (aValid && bValid && aMs !== bMs) return bMs - aMs;
  if (aValid && !bValid) return -1;
  if (!aValid && bValid) return 1;
  return b.applicationId.localeCompare(a.applicationId);
}

export function ApplicationsListPage() {
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const appsQuery = useQuery({
    queryKey: citizenQueryKeys.applications(queryScope),
    queryFn: ({ signal }) => citizenApi.listApplications(accessToken, signal),
    enabled: Boolean(accessToken),
  });

  const q = searchParams.get('q') ?? '';
  const statusFilter = searchParams.get('status') ?? 'ALL';
  const dateFrom = searchParams.get('from') ?? '';
  const dateTo = searchParams.get('to') ?? '';
  const rawPage = Number.parseInt(searchParams.get('page') ?? '0', 10);
  const page = Number.isFinite(rawPage) && rawPage >= 0 ? rawPage : 0;
  const rawLimit = Number.parseInt(searchParams.get('limit') ?? String(DEFAULT_PAGE_SIZE), 10);
  const rowsPerPage = ALLOWED_PAGE_SIZES.includes(rawLimit)
    ? Math.min(rawLimit, 50)
    : DEFAULT_PAGE_SIZE;

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === '' || (key === 'status' && value === 'ALL') || (key === 'page' && value === '0')) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    setSearchParams(next, { replace: true });
  };

  const sortedAndDateFilteredRows = useMemo(() => {
    const rows = [...(appsQuery.data ?? [])].sort(compareApplicationsBySubmittedDesc);
    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00.000Z`) : Number.NaN;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59.999Z`) : Number.NaN;

    if (!Number.isFinite(fromMs) && !Number.isFinite(toMs)) {
      return rows;
    }

    return rows.filter((row) => {
      const iso = getSubmittedTimestamp(row);
      const ms = iso ? Date.parse(iso) : Number.NaN;
      if (!Number.isFinite(ms)) return false;
      if (Number.isFinite(fromMs) && ms < fromMs) return false;
      if (Number.isFinite(toMs) && ms > toMs) return false;
      return true;
    });
  }, [appsQuery.data, dateFrom, dateTo]);

  const columns: DataTableColumn<CitizenApplication>[] = useMemo(
    () => [
      {
        id: 'reference',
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
        id: 'submitted',
        label: dict.common.submittedDate,
        render: (row) => {
          const ts = getSubmittedTimestamp(row);
          return (
            <Typography variant="body2" color="text.secondary" className="tabular-nums" sx={{ whiteSpace: 'nowrap' }}>
              {ts ? formatDateTime(ts, language) : '—'}
            </Typography>
          );
        },
      },
      {
        id: 'status',
        label: dict.common.status,
        render: (row) => <StatusChip status={row.status} />,
      },
      {
        id: 'details',
        label: dict.common.details,
        align: 'right',
        render: (row) => (
          <Button
            size="small"
            variant="outlined"
            sx={{ whiteSpace: 'nowrap' }}
            onClick={() => navigate(`/portal/applications/${row.applicationId}`)}
          >
            {dict.common.details}
          </Button>
        ),
      },
    ],
    [dict, language, navigate]
  );

  const hasDateFilter = Boolean(dateFrom || dateTo);

  return (
    <Box>
      <PageHeader
        title={dict.nav.applications}
        subtitle={dict.dashboard.individualSubtitle}
        breadcrumbs={[
          { label: dict.nav.portal, to: '/portal/individual' },
          { label: dict.nav.applications },
        ]}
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
          rows={sortedAndDateFilteredRows}
          columns={columns}
          rowKey={(row) => row.applicationId}
          searchPlaceholder={`${dict.common.search} (${dict.common.applicationId}...)`}
          searchAccessor={(row) => row.applicationCode}
          searchValue={q}
          searchDebounceMs={300}
          searchMode="prefix"
          onSearchChange={(nextQ) => updateParams({ q: nextQ, page: '0' })}
          filterLabel={dict.common.status}
          filterAccessor={(row) => row.status}
          filterValue={statusFilter}
          onFilterChange={(nextStatus) => updateParams({ status: nextStatus, page: '0' })}
          filterOptions={CLIENT_VISIBLE_STATUS_OPTIONS.map((code) => ({
            value: code,
            label: dict.status[code],
          }))}
          extraToolbarControls={
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <CitizenTextField
                id="apps-filter-from"
                label={dict.common.dateFrom}
                type="date"
                fullWidth={false}
                value={dateFrom}
                onValueChange={(next) => updateParams({ from: next, page: '0' })}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ minWidth: { sm: 165 } }}
              />
              <CitizenTextField
                id="apps-filter-to"
                label={dict.common.dateTo}
                type="date"
                fullWidth={false}
                value={dateTo}
                onValueChange={(next) => updateParams({ to: next, page: '0' })}
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ minWidth: { sm: 165 } }}
              />
            </Stack>
          }
          hasActiveExternalFilters={hasDateFilter}
          onClearAllFilters={() => updateParams({ q: null, status: null, from: null, to: null, page: null })}
          defaultRowsPerPage={DEFAULT_PAGE_SIZE}
          rowsPerPageOptions={ALLOWED_PAGE_SIZES}
          page={page}
          onPageChange={(nextPage) => updateParams({ page: String(nextPage) })}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(nextLimit) =>
            updateParams({ limit: String(Math.min(nextLimit, 50)), page: '0' })
          }
          emptyTitle={dict.dashboard.emptyAppsTitle}
          emptyDescription={dict.dashboard.emptyAppsDesc}
          noMatchesTitle={dict.common.noMatchesTitle}
          noMatchesDescription={dict.common.noMatchesDescription}
          renderMobileCard={(row) => (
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
              <Button
                size="small"
                variant="outlined"
                fullWidth
                onClick={() => navigate(`/portal/applications/${row.applicationId}`)}
              >
                {dict.common.details}
              </Button>
            </Stack>
          )}
        />
      )}
    </Box>
  );
}
