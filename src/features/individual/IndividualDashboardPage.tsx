import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  ButtonBase,
  Divider,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import {
  ArrowForward as ArrowForwardIcon,
  Block as BlockIcon,
  CheckCircleOutlined as CheckCircleOutlineIcon,
  ChevronRight as ChevronRightIcon,
  DescriptionOutlined as DescriptionOutlinedIcon,
  ErrorOutlined as ErrorOutlineIcon,
  NotificationsNoneOutlined as NotificationsNoneOutlinedIcon,
  Schedule as ScheduleIcon,
  TaskAltOutlined as TaskAltOutlinedIcon,
  UploadFileOutlined as UploadFileOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
  VolunteerActivismOutlined as VolunteerActivismOutlinedIcon,
} from '@mui/icons-material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { formatUserFacingApiError } from '../../api/contracts/runtimeValidators';
import type { CitizenApplication } from '../../api/contracts/types';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useAuth } from '../../app/providers/AuthProvider';
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from '../../design-system/components/FeedbackStates';
import { StatusChip } from '../../design-system/components/StatusChip';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { formatDateTime, toLocaleDigits } from '../../utilities/format';
import { selectDisplayName } from '../../utilities/localizeRecord';

type DashboardFilter = 'ALL' | 'ACTION' | 'ACTIVE' | 'READY';

function canRespondToEvidence(row: CitizenApplication): boolean {
  return (
    row.allowedActions.includes('RESPOND_EVIDENCE') &&
    row.evidenceRequests.some((r) => r.status === 'OPEN')
  );
}

function isReportReady(row: CitizenApplication): boolean {
  return row.status === 'REPORT_RELEASED' || row.allowedActions.includes('VIEW_REPORT');
}

function getCaseVisual(status: string) {
  if (status === 'REPORT_RELEASED') {
    return {
      icon: <CheckCircleOutlineIcon sx={{ fontSize: 19 }} />,
      color: '#1A6B4A',
      bg: '#E2F3EB',
    };
  }
  if (status === 'EVIDENCE_REQUESTED') {
    return {
      icon: <ErrorOutlineIcon sx={{ fontSize: 19 }} />,
      color: '#B42318',
      bg: '#FBE8E7',
    };
  }
  if (status === 'CANCELLED') {
    return {
      icon: <BlockIcon sx={{ fontSize: 19 }} />,
      color: DESIGN_TOKENS.colors.statusNeutral,
      bg: '#EEF2F4',
    };
  }
  return {
    icon: <ScheduleIcon sx={{ fontSize: 19 }} />,
    color: '#1E5B75',
    bg: '#E5F1F6',
  };
}

export function IndividualDashboardPage() {
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<DashboardFilter>('ALL');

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
  const evidenceTarget = applications.find((a) => canRespondToEvidence(a));

  const firstName = user
    ? selectDisplayName(language, user.fullNameEn, user.fullNameBn).split(/\s+/)[0]
    : '';

  const filteredApplications = useMemo(() => {
    return applications.filter((row) => {
      if (filter === 'ACTION') return row.status === 'EVIDENCE_REQUESTED' || canRespondToEvidence(row);
      if (filter === 'READY') return isReportReady(row);
      if (filter === 'ACTIVE') return !isReportReady(row) && row.status !== 'CANCELLED';
      return true;
    });
  }, [applications, filter]);

  const kpiCards: Array<{
    key: DashboardFilter;
    label: string;
    value: number;
    icon: React.ReactNode;
    activeBg: string;
    defaultBg: string;
    activeBorder: string;
    iconBg: string;
    iconColor: string;
    valueColor: string;
  }> = [
    {
      key: 'ACTION',
      label: dict.dashboard.metricEvidence,
      value: summary?.evidenceRequiredCount ?? 0,
      icon: <UploadFileOutlinedIcon sx={{ fontSize: 19 }} aria-hidden="true" />,
      activeBg: '#FCF6EA',
      defaultBg: (summary?.evidenceRequiredCount ?? 0) > 0 ? '#FDF9F2' : '#FFFFFF',
      activeBorder: '#B97A22',
      iconBg: '#F6E5C6',
      iconColor: '#9A5B13',
      valueColor: '#9A5B13',
    },
    {
      key: 'ACTIVE',
      label: dict.dashboard.metricActive,
      value: summary?.activeCount ?? 0,
      icon: <ScheduleIcon sx={{ fontSize: 19 }} aria-hidden="true" />,
      activeBg: '#EEF6FA',
      defaultBg: '#FFFFFF',
      activeBorder: '#1E5B75',
      iconBg: '#DCEBF3',
      iconColor: '#1E5B75',
      valueColor: '#184A5E',
    },
    {
      key: 'READY',
      label: dict.dashboard.metricReports,
      value: summary?.releasedReportCount ?? 0,
      icon: <TaskAltOutlinedIcon sx={{ fontSize: 19 }} aria-hidden="true" />,
      activeBg: '#EDF7F2',
      defaultBg: '#FFFFFF',
      activeBorder: '#1A6B4A',
      iconBg: '#D4EDE0',
      iconColor: '#1A6B4A',
      valueColor: '#1A6B4A',
    },
  ];

  const quickActions = [
    {
      label: dict.nav.applications,
      to: '/portal/applications',
      icon: <DescriptionOutlinedIcon sx={{ fontSize: 19 }} />,
      color: '#1E5B75',
      bg: '#E3F0F8',
      surface: '#F7FBFD',
      border: '#DCE9F2',
    },
    {
      label: dict.nav.reports,
      to: '/portal/reports',
      icon: <VerifiedUserOutlinedIcon sx={{ fontSize: 19 }} />,
      color: '#1A6B4A',
      bg: '#E2F3EB',
      surface: '#F6FBF8',
      border: '#D8EBE0',
    },
    {
      label: dict.nav.notifications,
      to: '/portal/notifications',
      icon: <NotificationsNoneOutlinedIcon sx={{ fontSize: 19 }} />,
      color: '#9A5B13',
      bg: '#FAECD8',
      surface: '#FDFBF6',
      border: '#EFE3CE',
    },
    {
      label: dict.nav.wellbeing,
      to: '/wellbeing',
      icon: <VolunteerActivismOutlinedIcon sx={{ fontSize: 19 }} />,
      color: '#2A6F68',
      bg: '#E2F2F0',
      surface: '#F6FBFA',
      border: '#D6EAE8',
    },
  ];

  return (
    <Box>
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
        <Stack spacing={2.5}>
          {/* Clean Open Workspace Header */}
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{ alignItems: { xs: 'flex-start', sm: 'flex-end' }, justifyContent: 'space-between' }}
          >
            <Box>
              <Typography
                variant="caption"
                sx={{ display: 'block', color: '#5B707C', fontWeight: 600, fontSize: '0.78rem', mb: 0.4 }}
              >
                {dict.nav.portal} &nbsp;›&nbsp; {dict.nav.dashboard}
              </Typography>
              <Typography
                variant="h1"
                sx={{
                  fontSize: { xs: '1.5rem', sm: '1.8rem' },
                  fontWeight: 700,
                  letterSpacing: '-0.025em',
                  color: DESIGN_TOKENS.colors.inkPrimary,
                  lineHeight: 1.18,
                }}
              >
                {firstName || dict.dashboard.individualTitle}
              </Typography>
            </Box>
            <Button
              component={RouterLink}
              to="/portal/applications"
              variant="outlined"
              size="small"
              endIcon={<ArrowForwardIcon sx={{ fontSize: 16 }} />}
              sx={{
                borderRadius: '11px',
                backgroundColor: '#FFFFFF',
                borderColor: '#D6E0E2',
                color: DESIGN_TOKENS.colors.inkPrimary,
                fontWeight: 600,
                minHeight: 40,
                px: 1.75,
                '&:hover': { backgroundColor: '#F6FAFA', borderColor: '#B8C9CE' },
              }}
            >
              {dict.nav.applications}
            </Button>
          </Stack>

          {/* Interactive Color-Tinted KPI Bento Cards */}
          {summary && (
            <Grid container spacing={1.75}>
              {kpiCards.map((card) => {
                const active = filter === card.key;
                return (
                  <Grid key={card.key} size={{ xs: 4, sm: 4 }}>
                    <ButtonBase
                      onClick={() => setFilter((prev) => (prev === card.key ? 'ALL' : card.key))}
                      aria-pressed={active}
                      sx={{
                        width: '100%',
                        textAlign: 'left',
                        p: { xs: 1.5, sm: 2.25 },
                        borderRadius: '16px',
                        backgroundColor: active ? card.activeBg : card.defaultBg,
                        border: active ? `1.5px solid ${card.activeBorder}` : '1px solid #DCE5E6',
                        boxShadow: active
                          ? '0 8px 20px -14px rgba(15, 35, 42, 0.22)'
                          : '0 4px 14px -12px rgba(15, 35, 42, 0.08)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'stretch',
                        justifyContent: 'space-between',
                        gap: { xs: 1, sm: 1.5 },
                        transition: 'all 160ms ease',
                        '&:hover': {
                          borderColor: card.activeBorder,
                          transform: 'translateY(-1px)',
                        },
                      }}
                    >
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: 'flex-start', justifyContent: 'space-between', minHeight: { xs: 30, sm: 'auto' } }}
                      >
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: 600,
                            fontSize: { xs: '0.74rem', sm: '0.86rem' },
                            lineHeight: 1.25,
                            color: '#465A66',
                          }}
                        >
                          {card.label}
                        </Typography>
                        <Box
                          sx={{
                            width: 34,
                            height: 34,
                            borderRadius: '10px',
                            backgroundColor: card.iconBg,
                            color: card.iconColor,
                            display: { xs: 'none', sm: 'flex' },
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {card.icon}
                        </Box>
                      </Stack>
                      <Typography
                        className="tabular-nums"
                        sx={{
                          fontSize: { xs: '1.5rem', sm: '2rem' },
                          fontWeight: 700,
                          lineHeight: 1,
                          color: card.valueColor,
                        }}
                      >
                        {toLocaleDigits(card.value, language)}
                      </Typography>
                    </ButtonBase>
                  </Grid>
                );
              })}
            </Grid>
          )}

          {/* Priority Action Banner when a document is needed */}
          {evidenceTarget && (
            <Box
              sx={{
                p: { xs: 2, sm: 2.25 },
                borderRadius: '16px',
                backgroundColor: '#FFF7F6',
                border: '1px solid #F0CFCC',
              }}
            >
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                sx={{ alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between' }}
              >
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                  <Box
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: '11px',
                      backgroundColor: '#FBE5E3',
                      color: DESIGN_TOKENS.colors.statusError,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <UploadFileOutlinedIcon sx={{ fontSize: 21 }} />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: DESIGN_TOKENS.colors.inkPrimary }}>
                      {dict.dashboard.actionRequiredBanner}
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, fontSize: '0.8125rem' }}
                    >
                      {evidenceTarget.applicationCode}
                    </Typography>
                  </Box>
                </Stack>
                <Button
                  variant="contained"
                  color="error"
                  endIcon={<ArrowForwardIcon />}
                  onClick={() => navigate(`/portal/applications/${evidenceTarget.applicationId}/evidence`)}
                  sx={{ borderRadius: '10px', whiteSpace: 'nowrap', flexShrink: 0 }}
                >
                  {dict.tracking.respondEvidence}
                </Button>
              </Stack>
            </Box>
          )}

          {/* Main Cases Card + Color-Coded Quick Shortcuts */}
          <Grid container spacing={2.25} sx={{ alignItems: 'flex-start' }}>
            <Grid size={{ xs: 12, lg: 8 }}>
              <Box
                sx={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '18px',
                  border: '1px solid #DCE5E6',
                  boxShadow: '0 4px 16px -14px rgba(15, 35, 42, 0.08)',
                  overflow: 'hidden',
                }}
              >
                <Stack
                  direction="row"
                  sx={{
                    px: { xs: 2, sm: 2.5 },
                    py: 1.75,
                    borderBottom: '1px solid #ECF1F2',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700, color: DESIGN_TOKENS.colors.inkPrimary }}>
                      {dict.dashboard.recentApplications}
                    </Typography>
                    {filter !== 'ALL' && (
                      <Button
                        size="small"
                        variant="text"
                        onClick={() => setFilter('ALL')}
                        sx={{ minHeight: 28, px: 1, fontSize: '0.78rem', fontWeight: 600 }}
                      >
                        {dict.common.clearFilters}
                      </Button>
                    )}
                  </Stack>
                  {applications.length > 0 && (
                    <Button
                      component={RouterLink}
                      to="/portal/applications"
                      size="small"
                      endIcon={<ArrowForwardIcon sx={{ fontSize: 15 }} />}
                      sx={{ minHeight: 34, fontWeight: 600 }}
                    >
                      {dict.common.all}
                    </Button>
                  )}
                </Stack>

                {filteredApplications.length === 0 ? (
                  <Box sx={{ p: 2 }}>
                    <EmptyState
                      title={dict.dashboard.emptyAppsTitle}
                      description={dict.dashboard.emptyAppsDesc}
                    />
                  </Box>
                ) : (
                  <Stack divider={<Divider sx={{ borderColor: '#ECF1F2' }} />}>
                    {filteredApplications.map((row) => {
                      const visual = getCaseVisual(row.status);
                      const respondAllowed = canRespondToEvidence(row);
                      const employer = row.formData.fm05.fm05_serbia_employer_name?.trim();
                      const ts = row.updatedAt || row.submittedAt || row.createdAt;
                      return (
                        <ButtonBase
                          key={row.applicationId}
                          onClick={() => navigate(`/portal/applications/${row.applicationId}`)}
                          sx={{
                            width: '100%',
                            textAlign: 'left',
                            px: { xs: 2, sm: 2.5 },
                            py: 1.75,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1.5,
                            transition: 'background-color 140ms ease',
                            '&:hover': { backgroundColor: '#FAFDFD' },
                          }}
                        >
                          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
                            <Box
                              sx={{
                                width: 38,
                                height: 38,
                                borderRadius: '11px',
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
                            <Box sx={{ minWidth: 0, flex: 1 }}>
                              <Typography
                                variant="subtitle2"
                                noWrap
                                sx={{
                                  fontWeight: 700,
                                  fontFamily: DESIGN_TOKENS.typography.monoFont,
                                  fontSize: '0.9rem',
                                  color: DESIGN_TOKENS.colors.inkPrimary,
                                }}
                              >
                                {row.applicationCode}
                              </Typography>
                              <Stack
                                direction="row"
                                spacing={0.75}
                                useFlexGap
                                sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.3 }}
                              >
                                <StatusChip status={row.status} />
                                {(employer || ts) && (
                                  <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    noWrap
                                    sx={{
                                      fontSize: '0.8rem',
                                      flexBasis: { xs: '100%', sm: 'auto' },
                                      '& .desktop-dot': { display: { xs: 'none', sm: 'inline' } },
                                    }}
                                  >
                                    <Box component="span" className="desktop-dot">· </Box>
                                    {employer || formatDateTime(ts!, language)}
                                  </Typography>
                                )}
                              </Stack>
                            </Box>
                          </Stack>

                          {respondAllowed ? (
                            <Box
                              component="span"
                              sx={{
                                display: { xs: 'none', sm: 'inline-flex' },
                                px: 1.25,
                                py: 0.45,
                                borderRadius: '9px',
                                backgroundColor: '#FBE8E7',
                                color: '#B42318',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {dict.tracking.respondEvidence}
                            </Box>
                          ) : null}
                          <ChevronRightIcon sx={{ color: '#94A3AD', flexShrink: 0 }} />
                        </ButtonBase>
                      );
                    })}
                  </Stack>
                )}
              </Box>
            </Grid>

            {/* Color-Coded Bento Quick Actions */}
            <Grid size={{ xs: 12, lg: 4 }}>
              <Box
                sx={{
                  p: 2,
                  borderRadius: '18px',
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #DCE5E6',
                  boxShadow: '0 4px 16px -14px rgba(15, 35, 42, 0.08)',
                }}
              >
                <Typography
                  variant="subtitle2"
                  sx={{ fontWeight: 700, color: '#465A66', mb: 1.5, px: 0.5 }}
                >
                  {dict.common.actions}
                </Typography>
                <Grid container spacing={1.25}>
                  {quickActions.map((item) => (
                    <Grid key={item.to} size={{ xs: 6 }}>
                      <ButtonBase
                        component={RouterLink}
                        to={item.to}
                        sx={{
                          width: '100%',
                          p: 1.65,
                          borderRadius: '14px',
                          backgroundColor: item.surface,
                          border: `1px solid ${item.border}`,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: 1.15,
                          minHeight: 84,
                          transition: 'transform 150ms ease, box-shadow 150ms ease',
                          '&:hover': {
                            transform: 'translateY(-1px)',
                            boxShadow: '0 8px 18px -14px rgba(15, 35, 42, 0.2)',
                          },
                        }}
                      >
                        <Box
                          sx={{
                            width: 34,
                            height: 34,
                            borderRadius: '10px',
                            backgroundColor: item.bg,
                            color: item.color,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {item.icon}
                        </Box>
                        <Typography
                          variant="body2"
                          noWrap
                          sx={{ fontWeight: 600, fontSize: '0.825rem', color: DESIGN_TOKENS.colors.inkPrimary }}
                        >
                          {item.label}
                        </Typography>
                      </ButtonBase>
                    </Grid>
                  ))}
                </Grid>
              </Box>
            </Grid>
          </Grid>
        </Stack>
      )}
    </Box>
  );
}
