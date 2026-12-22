import React, { useMemo } from 'react';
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
  CheckCircleOutlined as CheckCircleOutlineIcon,
  ChevronRight as ChevronRightIcon,
  DescriptionOutlined as DescriptionOutlinedIcon,
  ErrorOutlined as ErrorOutlineIcon,
  NotificationsNoneOutlined as NotificationsNoneOutlinedIcon,
  Schedule as ScheduleIcon,
  UploadFileOutlined as UploadFileOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
  VolunteerActivismOutlined as VolunteerActivismOutlinedIcon,
  Block as BlockIcon,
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
  MetricCard,
} from '../../design-system/components/FeedbackStates';
import { StatusChip } from '../../design-system/components/StatusChip';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { formatDateTime, toLocaleDigits } from '../../utilities/format';
import { selectDisplayName } from '../../utilities/localizeRecord';

function canRespondToEvidence(row: CitizenApplication): boolean {
  return (
    row.allowedActions.includes('RESPOND_EVIDENCE') &&
    row.evidenceRequests.some((r) => r.status === 'OPEN')
  );
}

function getCaseVisual(status: string) {
  if (status === 'REPORT_RELEASED') {
    return { icon: <CheckCircleOutlineIcon sx={{ fontSize: 20 }} />, color: DESIGN_TOKENS.colors.statusSuccess, bg: '#EAF5F0' };
  }
  if (status === 'EVIDENCE_REQUESTED') {
    return { icon: <ErrorOutlineIcon sx={{ fontSize: 20 }} />, color: DESIGN_TOKENS.colors.statusError, bg: '#FAEDED' };
  }
  if (status === 'CANCELLED') {
    return { icon: <BlockIcon sx={{ fontSize: 20 }} />, color: DESIGN_TOKENS.colors.statusNeutral, bg: '#F0F3F5' };
  }
  return { icon: <ScheduleIcon sx={{ fontSize: 20 }} />, color: DESIGN_TOKENS.colors.brandPrimary, bg: '#EBF3F7' };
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
  const evidenceTarget = applications.find((a) => canRespondToEvidence(a));

  const firstName = user
    ? selectDisplayName(language, user.fullNameEn, user.fullNameBn).split(/\s+/)[0]
    : '';

  const quickActions = [
    {
      label: dict.nav.applications,
      to: '/portal/applications',
      icon: <DescriptionOutlinedIcon sx={{ fontSize: 20 }} />,
      color: DESIGN_TOKENS.colors.brandPrimary,
      bg: '#EBF3F7',
    },
    {
      label: dict.nav.reports,
      to: '/portal/reports',
      icon: <VerifiedUserOutlinedIcon sx={{ fontSize: 20 }} />,
      color: DESIGN_TOKENS.colors.statusSuccess,
      bg: '#EAF5F0',
    },
    {
      label: dict.nav.notifications,
      to: '/portal/notifications',
      icon: <NotificationsNoneOutlinedIcon sx={{ fontSize: 20 }} />,
      color: DESIGN_TOKENS.colors.statusWarning,
      bg: '#FAF3E8',
    },
    {
      label: dict.nav.wellbeing,
      to: '/wellbeing',
      icon: <VolunteerActivismOutlinedIcon sx={{ fontSize: 20 }} />,
      color: DESIGN_TOKENS.colors.brandSecondary,
      bg: '#EAF3F2',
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
        <Grid container spacing={{ xs: 2.5, lg: 3.5 }} sx={{ alignItems: 'flex-start' }}>
          {/* Center calm focus pane */}
          <Grid size={{ xs: 12, lg: 8 }}>
            <Stack spacing={3}>
              {/* Greeting header */}
              <Box>
                <Typography
                  variant="h1"
                  sx={{
                    fontSize: { xs: '1.625rem', sm: '2rem' },
                    fontWeight: 600,
                    letterSpacing: '-0.02em',
                    color: DESIGN_TOKENS.colors.inkPrimary,
                    lineHeight: 1.2,
                  }}
                >
                  {firstName || dict.dashboard.individualTitle}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.75, fontSize: '0.9375rem' }}
                >
                  {toLocaleDigits(applications.length, language)} {dict.dashboard.metricTotal}
                  {summary && summary.evidenceRequiredCount > 0 && (
                    <>
                      {' · '}
                      {toLocaleDigits(summary.evidenceRequiredCount, language)} {dict.dashboard.metricEvidence}
                    </>
                  )}
                  {summary && summary.releasedReportCount > 0 && (
                    <>
                      {' · '}
                      {toLocaleDigits(summary.releasedReportCount, language)} {dict.dashboard.metricReports}
                    </>
                  )}
                </Typography>
              </Box>

              {/* Single priority action banner when a document is needed */}
              {evidenceTarget && (
                <Box
                  sx={{
                    p: { xs: 2, sm: 2.5 },
                    borderRadius: '18px',
                    backgroundColor: '#FFF7F6',
                    border: '1px solid #F0D2D0',
                  }}
                >
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={2}
                    sx={{
                      alignItems: { xs: 'stretch', sm: 'center' },
                      justifyContent: 'space-between',
                    }}
                  >
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                      <Box
                        sx={{
                          width: 42,
                          height: 42,
                          borderRadius: '12px',
                          backgroundColor: '#FBE5E3',
                          color: DESIGN_TOKENS.colors.statusError,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <UploadFileOutlinedIcon sx={{ fontSize: 22 }} />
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
                      sx={{ borderRadius: '12px', whiteSpace: 'nowrap', flexShrink: 0 }}
                    >
                      {dict.tracking.respondEvidence}
                    </Button>
                  </Stack>
                </Box>
              )}

              {/* Mobile 2x2 KPI summary strip */}
              {summary && (
                <Grid container spacing={1.5} sx={{ display: { xs: 'flex', lg: 'none' } }}>
                  <Grid size={{ xs: 6 }}>
                    <MetricCard
                      label={dict.dashboard.metricTotal}
                      value={applications.length}
                      icon={<DescriptionOutlinedIcon sx={{ fontSize: 18 }} />}
                    />
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <MetricCard
                      label={dict.dashboard.metricActive}
                      value={summary.activeCount}
                      emphasis="primary"
                      icon={<ScheduleIcon sx={{ fontSize: 18 }} />}
                    />
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <MetricCard
                      label={dict.dashboard.metricEvidence}
                      value={summary.evidenceRequiredCount}
                      emphasis={summary.evidenceRequiredCount > 0 ? 'warning' : 'default'}
                      icon={<UploadFileOutlinedIcon sx={{ fontSize: 18 }} />}
                    />
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <MetricCard
                      label={dict.dashboard.metricReports}
                      value={summary.releasedReportCount}
                      emphasis="success"
                      icon={<VerifiedUserOutlinedIcon sx={{ fontSize: 18 }} />}
                    />
                  </Grid>
                </Grid>
              )}

              {/* Clean flat cases list */}
              <Box>
                <Stack
                  direction="row"
                  sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5, px: 0.5 }}
                >
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, color: DESIGN_TOKENS.colors.inkPrimary }}>
                    {dict.dashboard.recentApplications}
                  </Typography>
                  {applications.length > 0 && (
                    <Button
                      component={RouterLink}
                      to="/portal/applications"
                      size="small"
                      endIcon={<ArrowForwardIcon sx={{ fontSize: 16 }} />}
                      sx={{ minHeight: 36, fontWeight: 600 }}
                    >
                      {dict.common.all}
                    </Button>
                  )}
                </Stack>

                {applications.length === 0 ? (
                  <EmptyState
                    title={dict.dashboard.emptyAppsTitle}
                    description={dict.dashboard.emptyAppsDesc}
                  />
                ) : (
                  <Box
                    sx={{
                      backgroundColor: '#FFFFFF',
                      borderRadius: '18px',
                      border: '1px solid #E4E9ED',
                      overflow: 'hidden',
                    }}
                  >
                    <Stack divider={<Divider sx={{ borderColor: '#EEF2F5' }} />}>
                      {applications.map((row) => {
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
                              py: { xs: 1.75, sm: 2 },
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 1.5,
                              transition: 'background-color 140ms ease',
                              '&:hover': { backgroundColor: '#F7FAFB' },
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
                              <Box sx={{ minWidth: 0, flex: 1 }}>
                                <Typography
                                  variant="subtitle2"
                                  noWrap
                                  sx={{
                                    fontWeight: 700,
                                    fontFamily: DESIGN_TOKENS.typography.monoFont,
                                    fontSize: '0.9375rem',
                                    color: DESIGN_TOKENS.colors.inkPrimary,
                                  }}
                                >
                                  {row.applicationCode}
                                </Typography>
                                <Stack
                                  direction="row"
                                  spacing={0.75}
                                  useFlexGap
                                  sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.35 }}
                                >
                                  <StatusChip status={row.status} />
                                  {(employer || ts) && (
                                    <Typography
                                      variant="caption"
                                      color="text.secondary"
                                      noWrap
                                      sx={{
                                        fontSize: '0.8125rem',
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
                              <Typography
                                variant="caption"
                                sx={{
                                  display: { xs: 'none', sm: 'inline-block' },
                                  fontWeight: 700,
                                  color: DESIGN_TOKENS.colors.statusError,
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {dict.tracking.respondEvidence}
                              </Typography>
                            ) : null}
                            <ChevronRightIcon sx={{ color: '#94A3AD', flexShrink: 0 }} />
                          </ButtonBase>
                        );
                      })}
                    </Stack>
                  </Box>
                )}
              </Box>

              {/* Mobile quick actions 2x2 grid */}
              <Grid container spacing={1.25} sx={{ display: { xs: 'flex', lg: 'none' } }}>
                {quickActions.map((item) => (
                  <Grid key={item.to} size={{ xs: 6 }}>
                    <ButtonBase
                      component={RouterLink}
                      to={item.to}
                      sx={{
                        width: '100%',
                        p: 2,
                        borderRadius: '16px',
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E4E9ED',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-start',
                        gap: 1.25,
                        minHeight: 56,
                        transition: 'background-color 140ms ease',
                        '&:active': { backgroundColor: '#F3F6F8' },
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
                          flexShrink: 0,
                        }}
                      >
                        {item.icon}
                      </Box>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 600, color: DESIGN_TOKENS.colors.inkPrimary }}>
                        {item.label}
                      </Typography>
                    </ButtonBase>
                  </Grid>
                ))}
              </Grid>
            </Stack>
          </Grid>

          {/* Right desktop action & summary rail (inspired by NotebookLM Studio grid) */}
          <Grid size={{ xs: 12, lg: 4 }} sx={{ display: { xs: 'none', lg: 'block' } }}>
            <Stack spacing={2.5} sx={{ position: 'sticky', top: 96 }}>
              {summary && (
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 6 }}>
                    <MetricCard
                      label={dict.dashboard.metricTotal}
                      value={applications.length}
                      icon={<DescriptionOutlinedIcon sx={{ fontSize: 18 }} />}
                    />
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <MetricCard
                      label={dict.dashboard.metricActive}
                      value={summary.activeCount}
                      emphasis="primary"
                      icon={<ScheduleIcon sx={{ fontSize: 18 }} />}
                    />
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <MetricCard
                      label={dict.dashboard.metricEvidence}
                      value={summary.evidenceRequiredCount}
                      emphasis={summary.evidenceRequiredCount > 0 ? 'warning' : 'default'}
                      icon={<UploadFileOutlinedIcon sx={{ fontSize: 18 }} />}
                    />
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <MetricCard
                      label={dict.dashboard.metricReports}
                      value={summary.releasedReportCount}
                      emphasis="success"
                      icon={<VerifiedUserOutlinedIcon sx={{ fontSize: 18 }} />}
                    />
                  </Grid>
                </Grid>
              )}

              <Box
                sx={{
                  p: 2,
                  borderRadius: '18px',
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E4E9ED',
                }}
              >
                <Typography
                  variant="subtitle2"
                  sx={{ fontWeight: 600, color: DESIGN_TOKENS.colors.inkSecondary, mb: 1.5, px: 0.5 }}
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
                          p: 1.5,
                          borderRadius: '14px',
                          backgroundColor: '#F7F9FB',
                          border: '1px solid #E9EEF2',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          gap: 1,
                          minHeight: 78,
                          transition: 'background-color 140ms ease, border-color 140ms ease',
                          '&:hover': {
                            backgroundColor: '#EEF3F7',
                            borderColor: '#D4DFE6',
                          },
                        }}
                      >
                        <Box
                          sx={{
                            width: 32,
                            height: 32,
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
                        <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: '0.8125rem', color: DESIGN_TOKENS.colors.inkPrimary }}>
                          {item.label}
                        </Typography>
                      </ButtonBase>
                    </Grid>
                  ))}
                </Grid>
              </Box>
            </Stack>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}
