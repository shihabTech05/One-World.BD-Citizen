import React, { useMemo, useState } from 'react';
import { Box, Button, ButtonBase, Collapse, Stack, Typography } from '@mui/material';
import {
  CalendarMonthOutlined as CalendarMonthOutlinedIcon,
  CheckCircleOutlined as CheckCircleOutlineIcon,
  ChevronRight as ChevronRightIcon,
  ErrorOutlined as ErrorOutlineIcon,
  Schedule as ScheduleIcon,
  Block as BlockIcon,
} from '@mui/icons-material';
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
import {
  compareApplicationsBySubmittedDesc,
  getApplicationSubmittedTimestamp as getSubmittedTimestamp,
} from './applicationOrdering';

const ALLOWED_PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;

const CLIENT_VISIBLE_STATUS_OPTIONS = [
  'DRAFT',
  'SUBMITTED_PENDING_PAYMENT',
  'PAID_PENDING_ACTIVATION',
  'PAID_PENDING_REVIEW',
  'BD_OFFICE_INTAKE',
  'EVIDENCE_REQUESTED',
  'REOPENED_FOR_CORRECTION',
  'SERBIA_OFFICE_PROCESSING',
  'READY_FOR_TRANSFER',
  'TRANSFERRED',
  'REPORT_RELEASED',
  'CANCELLED',
] as const;

function getCaseVisual(status: string) {
  if (status === 'REPORT_RELEASED') {
    return { icon: <CheckCircleOutlineIcon sx={{ fontSize: 20 }} />, color: DESIGN_TOKENS.colors.statusSuccess, bg: '#EAF5F0' };
  }
  if (status === 'EVIDENCE_REQUESTED') {
    return { icon: <ErrorOutlineIcon sx={{ fontSize: 20 }} />, color: DESIGN_TOKENS.colors.statusError, bg: '#FAEDED' };
  }
  if (status === 'REOPENED_FOR_CORRECTION' || status === 'SUBMITTED_PENDING_PAYMENT') {
    return { icon: <ScheduleIcon sx={{ fontSize: 20 }} />, color: DESIGN_TOKENS.colors.statusWarning, bg: '#FDF6EA' };
  }
  if (status === 'CANCELLED' || status === 'DRAFT') {
    return { icon: <BlockIcon sx={{ fontSize: 20 }} />, color: DESIGN_TOKENS.colors.statusNeutral, bg: '#F0F3F5' };
  }
  if (
    status === 'PAID_PENDING_ACTIVATION' ||
    status === 'PAID_PENDING_REVIEW' ||
    status === 'BD_OFFICE_INTAKE' ||
    status === 'SERBIA_OFFICE_PROCESSING' ||
    status === 'READY_FOR_TRANSFER' ||
    status === 'TRANSFERRED'
  ) {
    return { icon: <ScheduleIcon sx={{ fontSize: 20 }} />, color: DESIGN_TOKENS.colors.brandPrimary, bg: '#EBF3F7' };
  }
  return { icon: <ScheduleIcon sx={{ fontSize: 20 }} />, color: DESIGN_TOKENS.colors.statusNeutral, bg: '#F0F3F5' };
}

export function ApplicationsListPage() {
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showDates, setShowDates] = useState(Boolean(searchParams.get('from') || searchParams.get('to')));

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const appsQuery = useQuery({
    queryKey: [...citizenQueryKeys.applications(queryScope), language],
    queryFn: ({ signal }) => citizenApi.listApplications(accessToken, signal, { locale: language }),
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
          <Typography variant="body2" color="text.secondary">
            {row.formData.fm05.fm05_serbia_employer_name?.trim() || dict.common.serbiaRs}
          </Typography>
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
        label: dict.common.actions,
        align: 'right',
        render: (row) => (
          <Button
            size="small"
            variant="text"
            endIcon={<ChevronRightIcon sx={{ fontSize: 18 }} />}
            sx={{ whiteSpace: 'nowrap', fontWeight: 600, minHeight: 44 }}
            onClick={() => navigate(`/portal/applications/${row.applicationId}`)}
          >
            {dict.tracking.viewApplication}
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
        compact
        title={dict.nav.applications}
        actions={
          <Button
            size="small"
            variant={showDates || hasDateFilter ? 'contained' : 'outlined'}
            startIcon={<CalendarMonthOutlinedIcon sx={{ fontSize: 18 }} />}
            onClick={() => setShowDates((prev) => !prev)}
            sx={{ borderRadius: '10px' }}
          >
            {dict.common.filter}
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
          rows={sortedAndDateFilteredRows}
          columns={columns}
          rowKey={(row) => row.applicationId}
          searchPlaceholder={`${dict.common.search}...`}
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
            <Collapse in={showDates} sx={{ width: { xs: '100%', md: 'auto' } }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ pt: { xs: 0.5, md: 0 } }}>
                <CitizenTextField
                  id="apps-filter-from"
                  label={dict.common.dateFrom}
                  type="date"
                  fullWidth={false}
                  value={dateFrom}
                  onValueChange={(next) => updateParams({ from: next, page: '0' })}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ minWidth: { sm: 160 } }}
                />
                <CitizenTextField
                  id="apps-filter-to"
                  label={dict.common.dateTo}
                  type="date"
                  fullWidth={false}
                  value={dateTo}
                  onValueChange={(next) => updateParams({ to: next, page: '0' })}
                  slotProps={{ inputLabel: { shrink: true } }}
                  sx={{ minWidth: { sm: 160 } }}
                />
              </Stack>
            </Collapse>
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
          renderMobileCard={(row) => {
            const visual = getCaseVisual(row.status);
            const employer = row.formData.fm05.fm05_serbia_employer_name?.trim();
            return (
              <ButtonBase
                onClick={() => navigate(`/portal/applications/${row.applicationId}`)}
                sx={{
                  width: '100%',
                  textAlign: 'left',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                  minHeight: 44,
                  py: 0.5,
                }}
              >
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
                  <Box
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: '12px',
                      backgroundColor: visual.bg,
                      color: visual.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {visual.icon}
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography
                      variant="subtitle2"
                      noWrap
                      sx={{ fontWeight: 700, fontFamily: DESIGN_TOKENS.typography.monoFont, fontSize: '0.9375rem' }}
                    >
                      {row.applicationCode}
                    </Typography>
                    <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.25 }}>
                      <StatusChip status={row.status} />
                      {employer && (
                        <Typography variant="caption" color="text.secondary" noWrap>
                          · {employer}
                        </Typography>
                      )}
                    </Stack>
                  </Box>
                </Stack>
                <ChevronRightIcon sx={{ color: '#94A3AD', flexShrink: 0 }} />
              </ButtonBase>
            );
          }}
        />
      )}
    </Box>
  );
}
