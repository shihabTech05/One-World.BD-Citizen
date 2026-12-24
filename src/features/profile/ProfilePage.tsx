import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  IconButton,
  InputAdornment,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  Block as BlockIcon,
  CheckCircleOutlined as CheckCircleOutlineIcon,
  ChevronRight as ChevronRightIcon,
  DownloadOutlined as DownloadOutlinedIcon,
  ErrorOutlined as ErrorOutlineIcon,
  ReceiptLongOutlined as ReceiptLongOutlinedIcon,
  Schedule as ScheduleIcon,
  SearchOutlined as SearchOutlinedIcon,
  TaskAltOutlined as TaskAltOutlinedIcon,
  UploadFileOutlined as UploadFileOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
} from '@mui/icons-material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appConfig } from '../../app/configuration/env';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { hasAccountPermission } from '../../app/configuration/sessionRules';
import {
  createIdempotencyKey,
  formatCurrencyAmount,
  formatDateTime,
  toLocaleDigits,
} from '../../utilities/format';
import { ApiClientError } from '../../api/client/httpClient';
import { citizenApi } from '../../api/endpoints/citizenApi';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import type {
  AuthUserProfile,
  CitizenApplication,
  HostedAccountPreferences,
  LanguageCode,
  PaymentReceipt,
} from '../../api/contracts/types';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { CitizenTextField } from '../../design-system/components/FormControls';
import {
  canDownloadSimulatedReceipt,
  downloadAuthorizedSimulatedReceipt,
} from '../../design-system/components/PaymentReceiptComponents';
import { StatusChip } from '../../design-system/components/StatusChip';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { selectDisplayName } from '../../utilities/localizeRecord';

type CaseBucketFilter = 'ALL' | 'ACTION' | 'ACTIVE' | 'READY';

const INK_PRIMARY = DESIGN_TOKENS.colors.inkPrimary;
const INK_SECONDARY = '#526470';

function formatReceiptAmount(receipt: PaymentReceipt, language: LanguageCode): string {
  return formatCurrencyAmount(receipt.total, receipt.currency, language);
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
  if (status === 'REOPENED_FOR_CORRECTION' || status === 'SUBMITTED_PENDING_PAYMENT') {
    return {
      icon: <ScheduleIcon sx={{ fontSize: 19 }} />,
      color: DESIGN_TOKENS.colors.statusWarning,
      bg: '#FDF6EA',
    };
  }
  if (status === 'CANCELLED' || status === 'DRAFT') {
    return {
      icon: <BlockIcon sx={{ fontSize: 19 }} />,
      color: DESIGN_TOKENS.colors.statusNeutral,
      bg: '#EEF2F4',
    };
  }
  if (
    status === 'PAID_PENDING_ACTIVATION' ||
    status === 'PAID_PENDING_REVIEW' ||
    status === 'BD_OFFICE_INTAKE' ||
    status === 'SERBIA_OFFICE_PROCESSING' ||
    status === 'READY_FOR_TRANSFER' ||
    status === 'TRANSFERRED'
  ) {
    return {
      icon: <ScheduleIcon sx={{ fontSize: 19 }} />,
      color: '#1E5B75',
      bg: '#E5F1F6',
    };
  }
  return {
    icon: <ScheduleIcon sx={{ fontSize: 19 }} />,
    color: DESIGN_TOKENS.colors.statusNeutral,
    bg: '#EEF2F4',
  };
}

function isActionNeeded(app: CitizenApplication): boolean {
  return (
    app.status === 'EVIDENCE_REQUESTED' ||
    (app.allowedActions.includes('RESPOND_EVIDENCE') &&
      app.evidenceRequests.some((req) => req.status === 'OPEN'))
  );
}

function isReportReady(app: CitizenApplication): boolean {
  return app.status === 'REPORT_RELEASED' || app.allowedActions.includes('VIEW_REPORT');
}

export function ProfilePage() {
  const { user, accessToken, updateSessionUser, sessionGeneration } = useAuth();
  const navigate = useNavigate();
  const connected = !appConfig.useDevSandbox;
  const queryClient = useQueryClient();
  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );
  const preferenceKey = citizenQueryKeys.profilePreferences(queryScope);
  const canReadPreferences = !user?.allowedActions || user.allowedActions.includes('A85');
  const preferenceQuery = useQuery({
    queryKey: preferenceKey,
    queryFn: ({ signal }) => citizenApi.readProfilePreferences(accessToken, signal),
    enabled: connected && Boolean(accessToken && user && canReadPreferences),
    refetchOnWindowFocus: false,
  });
  const activeGeneration = useRef(sessionGeneration);
  activeGeneration.current = sessionGeneration;
  const pendingIntent = useRef<{
    before: HostedAccountPreferences;
    requestKey: string;
    language: LanguageCode;
    generation: number;
  } | null>(null);
  const { dict, language, setLanguage } = useLocalization();

  const applicationsQuery = useQuery({
    queryKey: [...citizenQueryKeys.applications(queryScope), language],
    queryFn: ({ signal }) => citizenApi.listApplications(accessToken, signal, { locale: language }),
    enabled: Boolean(accessToken && user),
    refetchOnWindowFocus: false,
  });

  const [selectedReceiptApp, setSelectedReceiptApp] = useState<CitizenApplication | null>(null);
  const [receiptDownloaded, setReceiptDownloaded] = useState(false);
  const [bucketFilter, setBucketFilter] = useState<CaseBucketFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedReceiptApp(null);
    setReceiptDownloaded(false);
    setBucketFilter('ALL');
    setSearchQuery('');
    setErrorMsg(null);
  }, [user?.userId, sessionGeneration]);

  const selectedCanViewReceipt = Boolean(
    selectedReceiptApp?.allowedActions.includes('VIEW_RECEIPT') &&
      (!selectedReceiptApp.paymentStatus || selectedReceiptApp.paymentStatus === 'PAID')
  );

  const receiptQuery = useQuery({
    queryKey: citizenQueryKeys.paymentReceipt(queryScope, selectedReceiptApp?.applicationId),
    queryFn: ({ signal }) =>
      citizenApi.getPaymentReceipt(accessToken, selectedReceiptApp!.applicationId, signal, {
        locale: language,
      }),
    enabled: Boolean(selectedReceiptApp && selectedCanViewReceipt && accessToken),
    retry: false,
  });

  const updateMutation = useMutation({
    mutationFn: ({
      token,
      payload,
      hosted,
    }: {
      token: string | null;
      generation: number;
      payload: Parameters<typeof citizenApi.updateProfile>[1];
      hosted?: { user: AuthUserProfile; before: HostedAccountPreferences; requestKey: string };
    }) => citizenApi.updateProfile(token, payload, hosted),
    onSuccess: (updatedUser, variables) => {
      if (activeGeneration.current !== variables.generation) return;
      pendingIntent.current = null;
      if (connected) void queryClient.invalidateQueries({ queryKey: preferenceKey });
      updateSessionUser(updatedUser);
      setLanguage(updatedUser.preferredLanguage);
      setErrorMsg(null);
    },
    onError: (err, variables) => {
      if (activeGeneration.current !== variables.generation) return;
      if (connected && err instanceof ApiClientError && err.shape.code === 'CONFLICT_REVISION') {
        pendingIntent.current = null;
        void queryClient.invalidateQueries({ queryKey: preferenceKey });
      }
      reportClientDiagnostic('ProfilePage.updateProfile', err);
      setErrorMsg(formatUserFacingApiError(err, dict));
    },
  });

  if (!user) return null;

  const displayName = selectDisplayName(language, user.fullNameEn, user.fullNameBn);
  const linkedApplications = applicationsQuery.data ?? [];
  const receiptMissing =
    receiptQuery.error instanceof ApiClientError && receiptQuery.error.shape.statusCode === 404;

  const actionCount = linkedApplications.filter(isActionNeeded).length;
  const readyCount = linkedApplications.filter(isReportReady).length;
  const activeCount = linkedApplications.filter(
    (app) => !isActionNeeded(app) && !isReportReady(app) && app.status !== 'CANCELLED'
  ).length;

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return linkedApplications.filter((app) => {
      if (bucketFilter === 'ACTION' && !isActionNeeded(app)) return false;
      if (bucketFilter === 'READY' && !isReportReady(app)) return false;
      if (
        bucketFilter === 'ACTIVE' &&
        (isActionNeeded(app) || isReportReady(app) || app.status === 'CANCELLED')
      ) {
        return false;
      }
      if (!q) return true;
      const employer = app.formData.fm05.fm05_serbia_employer_name?.toLowerCase() ?? '';
      return app.applicationCode.toLowerCase().includes(q) || employer.includes(q);
    });
  }, [linkedApplications, bucketFilter, searchQuery]);

  const toggleBucket = (next: CaseBucketFilter) => {
    setBucketFilter((prev) => (prev === next ? 'ALL' : next));
  };

  const handleLanguageChange = (nextLang: LanguageCode) => {
    setLanguage(nextLang);
    setErrorMsg(null);
    if (!connected || nextLang === 'sr' || updateMutation.isPending) return;
    const before = preferenceQuery.data;
    if (!before || preferenceQuery.isError || preferenceQuery.isFetching) return;
    const previous = pendingIntent.current;
    if (
      !previous ||
      previous.generation !== sessionGeneration ||
      previous.language !== nextLang ||
      previous.before.accountId !== before.accountId
    ) {
      pendingIntent.current = {
        before,
        requestKey: createIdempotencyKey('profile-preference'),
        language: nextLang,
        generation: sessionGeneration,
      };
    }
    const intent = pendingIntent.current;
    if (!intent) return;
    updateMutation.mutate({
      token: accessToken,
      generation: sessionGeneration,
      payload: { preferredLanguage: nextLang },
      hosted: { user, before: intent.before, requestKey: intent.requestKey },
    });
  };

  const kpiCards: Array<{
    key: CaseBucketFilter;
    label: string;
    count: number;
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
      count: actionCount,
      icon: <UploadFileOutlinedIcon sx={{ fontSize: 19 }} aria-hidden="true" />,
      activeBg: '#FCF6EA',
      defaultBg: actionCount > 0 ? '#FDF9F2' : '#FFFFFF',
      activeBorder: '#B97A22',
      iconBg: '#F6E5C6',
      iconColor: '#9A5B13',
      valueColor: INK_PRIMARY,
    },
    {
      key: 'ACTIVE',
      label: dict.dashboard.metricActive,
      count: activeCount,
      icon: <ScheduleIcon sx={{ fontSize: 19 }} aria-hidden="true" />,
      activeBg: '#EEF6FA',
      defaultBg: '#FFFFFF',
      activeBorder: '#1E5B75',
      iconBg: '#DCEBF3',
      iconColor: '#1E5B75',
      valueColor: INK_PRIMARY,
    },
    {
      key: 'READY',
      label: dict.dashboard.metricReports,
      count: readyCount,
      icon: <TaskAltOutlinedIcon sx={{ fontSize: 19 }} aria-hidden="true" />,
      activeBg: '#EDF7F2',
      defaultBg: '#FFFFFF',
      activeBorder: '#1A6B4A',
      iconBg: '#D4EDE0',
      iconColor: '#1A6B4A',
      valueColor: INK_PRIMARY,
    },
  ];

  return (
    <Box>
      <Stack spacing={2.25}>
        {/* Minimal Read-Only Identity Header — zero edit clutter, zero redundant cards */}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{ alignItems: { xs: 'flex-start', sm: 'flex-end' }, justifyContent: 'space-between' }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="h1"
              sx={{
                fontSize: { xs: '1.45rem', sm: '1.7rem' },
                fontWeight: 700,
                letterSpacing: '-0.025em',
                color: INK_PRIMARY,
                lineHeight: 1.2,
              }}
            >
              {displayName}
            </Typography>
            <Typography
              variant="body2"
              sx={{ mt: 0.4, fontSize: '0.875rem', color: INK_SECONDARY, wordBreak: 'break-word' }}
            >
              <Box
                component="span"
                data-testid="profile-client-id"
                sx={{
                  fontFamily: DESIGN_TOKENS.typography.monoFont,
                  fontWeight: 700,
                  color: INK_PRIMARY,
                }}
              >
                {user.clientReference || user.userId}
              </Box>
              {' · '}
              <Box component="span" sx={{ color: '#1A6B4A', fontWeight: 600 }}>
                {dict.profile.verifiedScopeActive}
              </Box>
              {user.accountType === 'COMPANY' && user.companyName && (
                <>
                  {' · '}
                  <Box component="span">{user.companyName}</Box>
                  {user.companyRegNumber && <Box component="span"> ({user.companyRegNumber})</Box>}
                </>
              )}
            </Typography>
          </Box>

          <Stack
            direction="row"
            spacing={0.4}
            sx={{
              display: { xs: 'none', md: 'inline-flex' },
              p: 0.35,
              borderRadius: '10px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #DCE5E6',
              flexShrink: 0,
            }}
          >
            {([
              { code: 'en', label: 'EN' },
              { code: 'bn', label: 'বাংলা' },
              { code: 'sr', label: 'СР' },
            ] as const).map((opt) => (
              <ButtonBase
                key={opt.code}
                aria-pressed={language === opt.code}
                onClick={() => handleLanguageChange(opt.code)}
                sx={{
                  px: 1.2,
                  py: 0.5,
                  minHeight: 36,
                  borderRadius: '7px',
                  fontSize: '0.75rem',
                  fontWeight: language === opt.code ? 700 : 500,
                  backgroundColor: language === opt.code ? '#EAF3F4' : 'transparent',
                  color: language === opt.code ? '#184A5E' : INK_SECONDARY,
                  '&:focus-visible': {
                    outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                    outlineOffset: 2,
                  },
                }}
              >
                {opt.label}
              </ButtonBase>
            ))}
          </Stack>
        </Stack>

        {errorMsg && <Alert severity="error">{errorMsg}</Alert>}

        {/* Interactive Color-Tinted KPI Bento Cards */}
        <Grid container spacing={1.75}>
          {kpiCards.map((card) => {
            const active = bucketFilter === card.key;
            return (
              <Grid key={card.key} size={{ xs: 4, sm: 4 }}>
                <ButtonBase
                  onClick={() => toggleBucket(card.key)}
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
                    '&:hover': { borderColor: card.activeBorder },
                    '&:focus-visible': {
                      outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                      outlineOffset: 2,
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
                        fontSize: { xs: '0.75rem', sm: '0.875rem' },
                        lineHeight: 1.25,
                        color: INK_SECONDARY,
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
                      fontSize: { xs: '1.5rem', sm: '1.9rem' },
                      fontWeight: 700,
                      lineHeight: 1,
                      color: card.valueColor,
                    }}
                  >
                    {toLocaleDigits(card.count, language)}
                  </Typography>
                </ButtonBase>
              </Grid>
            );
          })}
        </Grid>

        {/* Clean Single-Action Cases Table Card — clickable rows, max 1 primary button + 1 receipt icon */}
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
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{
              px: { xs: 2, sm: 2.5 },
              py: 1.75,
              borderBottom: '1px solid #ECF1F2',
              alignItems: { xs: 'stretch', sm: 'center' },
              justifyContent: 'space-between',
            }}
          >
            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, fontSize: '0.95rem', color: INK_PRIMARY }}>
                {dict.profile.linkedCasesHeading}
              </Typography>
              <Box
                component="span"
                className="tabular-nums"
                sx={{
                  px: 0.9,
                  py: 0.2,
                  borderRadius: '8px',
                  backgroundColor: '#EEF4F6',
                  color: '#1E5B75',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                }}
              >
                {toLocaleDigits(filteredApplications.length, language)}
              </Box>
              {(bucketFilter !== 'ALL' || searchQuery) && (
                <Button
                  size="small"
                  variant="text"
                  onClick={() => {
                    setBucketFilter('ALL');
                    setSearchQuery('');
                  }}
                  sx={{ minHeight: { xs: 44, sm: 34 }, px: 1, fontSize: '0.8rem', fontWeight: 600 }}
                >
                  {dict.common.clearFilters}
                </Button>
              )}
            </Stack>

            {linkedApplications.length > 1 && (
              <Box sx={{ width: { xs: '100%', sm: 240 } }}>
                <CitizenTextField
                  id="profile-cases-search"
                  label=""
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  placeholder={`${dict.common.search}...`}
                  slotProps={{
                    htmlInput: {
                      'aria-label': dict.common.search,
                    },
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchOutlinedIcon sx={{ fontSize: 18, color: INK_SECONDARY }} />
                        </InputAdornment>
                      ),
                    },
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '10px',
                      backgroundColor: '#F7FAFA',
                      fontSize: '0.875rem',
                    },
                  }}
                />
              </Box>
            )}
          </Stack>

          {/* Desktop Column Headers — spacious 5-column layout utilizing full desktop width */}
          {filteredApplications.length > 0 && (
            <Box
              sx={{
                display: { xs: 'none', md: 'grid' },
                gridTemplateColumns: '205px minmax(200px, 1.5fr) 150px 150px 185px',
                gap: 2,
                px: 2.5,
                py: 1.25,
                backgroundColor: '#F8FAFA',
                borderBottom: '1px solid #ECF1F2',
              }}
            >
              <Typography variant="caption" sx={{ fontWeight: 700, color: INK_SECONDARY, fontSize: '0.78rem' }}>
                {dict.common.applicationId}
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 700, color: INK_SECONDARY, fontSize: '0.78rem' }}>
                {dict.common.service}
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 700, color: INK_SECONDARY, fontSize: '0.78rem' }}>
                {dict.common.updated}
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 700, color: INK_SECONDARY, fontSize: '0.78rem' }}>
                {dict.common.status}
              </Typography>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, color: INK_SECONDARY, fontSize: '0.78rem', textAlign: 'right' }}
              >
                {dict.common.actions}
              </Typography>
            </Box>
          )}

          {applicationsQuery.isLoading ? (
            <Stack sx={{ alignItems: 'center', py: 4 }}>
              <CircularProgress size={26} />
            </Stack>
          ) : applicationsQuery.error ? (
            <Box sx={{ p: 2.5 }}>
              <Alert
                severity="error"
                action={
                  <Button color="inherit" size="small" onClick={() => void applicationsQuery.refetch()}>
                    {dict.common.retry}
                  </Button>
                }
              >
                {formatUserFacingApiError(applicationsQuery.error, dict)}
              </Alert>
            </Box>
          ) : filteredApplications.length === 0 ? (
            <Box sx={{ p: 3.5, textAlign: 'center' }}>
              <Typography variant="body2" sx={{ fontSize: '0.875rem', color: INK_SECONDARY }}>
                {linkedApplications.length === 0
                  ? dict.profile.noLinkedCases
                  : dict.common.noMatchesDescription}
              </Typography>
              {linkedApplications.length > 0 && (
                <Button
                  variant="outlined"
                  size="small"
                  onClick={() => {
                    setBucketFilter('ALL');
                    setSearchQuery('');
                  }}
                  sx={{ mt: 2 }}
                >
                  {dict.common.clearFilters}
                </Button>
              )}
            </Box>
          ) : (
            <Stack divider={<Divider sx={{ borderColor: '#ECF1F2' }} />}>
              {filteredApplications.map((app) => {
                const visual = getCaseVisual(app.status);
                const canViewReceipt =
                  app.allowedActions.includes('VIEW_RECEIPT') && app.paymentStatus === 'PAID';
                const canRespondEvidence =
                  app.allowedActions.includes('RESPOND_EVIDENCE') &&
                  app.evidenceRequests.some((req) => req.status === 'OPEN');
                const hasReleasedReport =
                  hasAccountPermission(user, 'VIEW_VERIFICATION_REPORTS') &&
                  (app.status === 'REPORT_RELEASED' ||
                    app.allowedActions.includes('VIEW_REPORT'));
                const employerName = app.formData.fm05.fm05_serbia_employer_name?.trim();
                const updatedTs = app.updatedAt || app.submittedAt || app.createdAt;

                return (
                  <Box
                    key={app.applicationId}
                    data-testid={`profile-case-${app.applicationCode}`}
                    sx={{
                      px: { xs: 2, sm: 2.5 },
                      py: { xs: 1.85, md: 1.65 },
                      transition: 'background-color 140ms ease',
                      '&:hover': { backgroundColor: '#F8FBFC' },
                    }}
                  >
                    <Box
                      sx={{
                        display: { xs: 'flex', md: 'grid' },
                        flexDirection: 'column',
                        gridTemplateColumns: '205px minmax(200px, 1.5fr) 150px 150px 185px',
                        gap: { xs: 1.15, md: 2 },
                        alignItems: { xs: 'stretch', md: 'center' },
                      }}
                    >
                      {/* Col 1: Semantic Case Link (Keyboard & Screen-Reader Accessible) */}
                      <ButtonBase
                        component={RouterLink}
                        to={`/portal/applications/${app.applicationId}`}
                        aria-label={`${app.applicationCode} — ${dict.common.open}`}
                        sx={{
                          width: '100%',
                          minHeight: 44,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1.25,
                          minWidth: 0,
                          textAlign: 'left',
                          borderRadius: '10px',
                          px: 0.5,
                          py: 0.25,
                          mx: -0.5,
                          '&:focus-visible': {
                            outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                            outlineOffset: 2,
                          },
                        }}
                      >
                        <Box
                          sx={{
                            width: 36,
                            height: 36,
                            borderRadius: '10px',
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
                              fontSize: '0.875rem',
                              color: INK_PRIMARY,
                            }}
                          >
                            {app.applicationCode}
                          </Typography>
                          <Typography
                            variant="caption"
                            noWrap
                            sx={{ display: { xs: 'block', md: 'none' }, fontSize: '0.8rem', color: INK_SECONDARY }}
                          >
                            {employerName || dict.common.serbiaRs}
                          </Typography>
                        </Box>
                        <ChevronRightIcon sx={{ display: { xs: 'block', md: 'none' }, color: '#94A3AD', flexShrink: 0 }} />
                      </ButtonBase>

                      {/* Col 2: Employer (Desktop) */}
                      <Box sx={{ display: { xs: 'none', md: 'block' }, minWidth: 0 }}>
                        <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: '0.875rem', color: INK_PRIMARY }}>
                          {employerName || dict.common.serbiaRs}
                        </Typography>
                        <Typography variant="caption" sx={{ fontSize: '0.8rem', color: INK_SECONDARY }}>
                          {dict.common.serbiaRs}
                        </Typography>
                      </Box>

                      {/* Col 3: Last Updated (Desktop) */}
                      <Box sx={{ display: { xs: 'none', md: 'block' } }}>
                        <Typography
                          variant="body2"
                          className="tabular-nums"
                          noWrap
                          sx={{ fontSize: '0.875rem', color: INK_SECONDARY }}
                        >
                          {updatedTs ? formatDateTime(updatedTs, language) : '—'}
                        </Typography>
                      </Box>

                      {/* Col 4: Status Chip */}
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                        <StatusChip status={app.status} />
                        {canRespondEvidence && (
                          <Button
                            variant="contained"
                            color="error"
                            size="small"
                            onClick={() => navigate(`/portal/applications/${app.applicationId}/evidence`)}
                            sx={{
                              display: { xs: 'inline-flex', md: 'none' },
                              borderRadius: '9px',
                              minHeight: 44,
                              px: 1.5,
                              fontSize: '0.8rem',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {dict.profile.respondEvidenceAction}
                          </Button>
                        )}
                      </Stack>

                      {/* Col 5: Single Clean Action + Subtle Borderless Receipt Icon (Desktop) */}
                      <Stack
                        direction="row"
                        spacing={0.5}
                        sx={{
                          display: { xs: 'none', md: 'flex' },
                          justifyContent: 'flex-end',
                          alignItems: 'center',
                        }}
                      >
                        {canViewReceipt && (
                          <Tooltip title={dict.profile.viewReceiptAction}>
                            <IconButton
                              size="small"
                              aria-label={dict.profile.viewReceiptAction}
                              onClick={() => {
                                setReceiptDownloaded(false);
                                setSelectedReceiptApp(app);
                              }}
                              sx={{
                                width: 44,
                                height: 44,
                                borderRadius: '9px',
                                color: INK_SECONDARY,
                                '&:hover': { backgroundColor: '#EDF3F6', color: INK_PRIMARY },
                              }}
                            >
                              <ReceiptLongOutlinedIcon sx={{ fontSize: 18 }} />
                            </IconButton>
                          </Tooltip>
                        )}

                        {canRespondEvidence ? (
                          <Button
                            variant="contained"
                            color="error"
                            size="small"
                            onClick={() => navigate(`/portal/applications/${app.applicationId}/evidence`)}
                            sx={{
                              borderRadius: '9px',
                              minHeight: 34,
                              px: 1.5,
                              fontSize: '0.8125rem',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {dict.profile.respondEvidenceAction}
                          </Button>
                        ) : hasReleasedReport ? (
                          <Button
                            variant="outlined"
                            size="small"
                            startIcon={<VerifiedUserOutlinedIcon sx={{ fontSize: 15 }} />}
                            onClick={() => navigate('/portal/reports')}
                            sx={{
                              borderRadius: '9px',
                              minHeight: 34,
                              px: 1.4,
                              fontSize: '0.8125rem',
                              whiteSpace: 'nowrap',
                              borderColor: '#C5DAE4',
                              color: '#1E5B75',
                              backgroundColor: '#F4F9FC',
                              '&:hover': { backgroundColor: '#E7F2F8', borderColor: '#1E5B75' },
                            }}
                          >
                            {dict.nav.reports}
                          </Button>
                        ) : (
                          <Button
                            variant="text"
                            size="small"
                            endIcon={<ChevronRightIcon sx={{ fontSize: 17 }} />}
                            onClick={() => navigate(`/portal/applications/${app.applicationId}`)}
                            sx={{
                              borderRadius: '9px',
                              minHeight: 34,
                              px: 1,
                              fontSize: '0.8125rem',
                              fontWeight: 600,
                              whiteSpace: 'nowrap',
                              color: INK_SECONDARY,
                              '&:hover': { color: INK_PRIMARY, backgroundColor: '#EDF3F6' },
                            }}
                          >
                            {dict.common.open}
                          </Button>
                        )}
                      </Stack>
                    </Box>
                  </Box>
                );
              })}
            </Stack>
          )}
        </Box>
      </Stack>

      <Dialog
        open={Boolean(selectedReceiptApp)}
        onClose={() => {
          setSelectedReceiptApp(null);
          setReceiptDownloaded(false);
        }}
        maxWidth="sm"
        fullWidth
        aria-labelledby="profile-receipt-dialog-title"
      >
        <DialogTitle id="profile-receipt-dialog-title">
          {dict.receipt.readOnlyTitle}
        </DialogTitle>
        <DialogContent dividers>
          {receiptQuery.isLoading ? (
            <Stack sx={{ alignItems: 'center', py: 3 }}>
              <CircularProgress size={28} />
            </Stack>
          ) : receiptMissing ? (
            <Alert severity="info">{dict.receipt.missingReceiptNotice}</Alert>
          ) : receiptQuery.error ? (
            <Alert severity="warning">{formatUserFacingApiError(receiptQuery.error, dict)}</Alert>
          ) : receiptQuery.data && selectedReceiptApp ? (
            <Stack spacing={2}>
              <Alert severity="info">{dict.receipt.simulationLabel}</Alert>
              {receiptDownloaded && (
                <Alert severity="success">{dict.receipt.downloadSuccess}</Alert>
              )}
              <Grid container spacing={1.75}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
                    {dict.payment.receiptNumber}
                  </Typography>
                  <Typography variant="body1" sx={{ fontWeight: 700, fontFamily: DESIGN_TOKENS.typography.monoFont }}>
                    {receiptQuery.data.receiptRef}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
                    {dict.receipt.transactionRef}
                  </Typography>
                  <Typography variant="body1" sx={{ fontWeight: 600, fontFamily: DESIGN_TOKENS.typography.monoFont }}>
                    {receiptQuery.data.transactionRef || receiptQuery.data.receiptRef}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
                    {dict.common.applicationId}
                  </Typography>
                  <Typography variant="body1" sx={{ fontWeight: 600, fontFamily: DESIGN_TOKENS.typography.monoFont }}>
                    {selectedReceiptApp.applicationCode}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
                    {dict.payment.totalAmount}
                  </Typography>
                  <Typography variant="body1" sx={{ fontWeight: 700 }}>
                    {formatReceiptAmount(receiptQuery.data, language)}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
                    {dict.payment.paidAt}
                  </Typography>
                  <Typography variant="body1" sx={{ fontWeight: 600 }}>
                    {formatDateTime(receiptQuery.data.issuedAt, language, true)}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                    {dict.receipt.receiptStatusLabel}
                  </Typography>
                  {(receiptQuery.data.status ?? selectedReceiptApp?.paymentStatus) ? (
                    <StatusChip status={(receiptQuery.data.status ?? selectedReceiptApp?.paymentStatus)!} />
                  ) : (
                    <Typography variant="body1" color="text.secondary">—</Typography>
                  )}
                </Grid>
                {user.clientReference && (
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
                      {dict.receipt.clientIdLabel}
                    </Typography>
                    <Typography variant="body1" sx={{ fontWeight: 600, fontFamily: DESIGN_TOKENS.typography.monoFont }}>
                      {user.clientReference}
                    </Typography>
                  </Grid>
                )}
              </Grid>
              <Divider />
              <Typography variant="caption" color="text.secondary">
                {dict.payment.simulationBanner}
              </Typography>
            </Stack>
          ) : (
            <Alert severity="info">{dict.receipt.missingReceiptNotice}</Alert>
          )}
        </DialogContent>
        <DialogActions>
          {receiptQuery.data &&
            selectedReceiptApp &&
            canDownloadSimulatedReceipt(receiptQuery.data, selectedReceiptApp) && (
              <Button
                variant="contained"
                startIcon={<DownloadOutlinedIcon />}
                onClick={() => {
                  const ok = downloadAuthorizedSimulatedReceipt(
                    receiptQuery.data!,
                    selectedReceiptApp,
                    user.clientReference,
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
              setSelectedReceiptApp(null);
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
