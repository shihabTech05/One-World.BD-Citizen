import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  InputAdornment,
  Stack,
  Typography,
} from '@mui/material';
import {
  Block as BlockIcon,
  CheckCircleOutlined as CheckCircleOutlineIcon,
  ChevronRight as ChevronRightIcon,
  DownloadOutlined as DownloadOutlinedIcon,
  EditOutlined as EditOutlinedIcon,
  ErrorOutlined as ErrorOutlineIcon,
  LanguageOutlined as LanguageOutlinedIcon,
  LogoutOutlined as LogoutOutlinedIcon,
  MailOutlineOutlined as MailOutlineOutlinedIcon,
  PhoneOutlined as PhoneOutlinedIcon,
  ReceiptLongOutlined as ReceiptLongOutlinedIcon,
  Schedule as ScheduleIcon,
  SearchOutlined as SearchOutlinedIcon,
  TaskAltOutlined as TaskAltOutlinedIcon,
  TimelineOutlined as TimelineOutlinedIcon,
  UploadFileOutlined as UploadFileOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
  VolunteerActivismOutlined as VolunteerActivismOutlinedIcon,
} from '@mui/icons-material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appConfig } from '../../app/configuration/env';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { hasAccountPermission } from '../../app/configuration/sessionRules';
import { createIdempotencyKey, formatDateTime, toLocaleDigits } from '../../utilities/format';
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
import { SuccessState } from '../../design-system/components/FeedbackStates';
import {
  CitizenPhoneField,
  CitizenSelectField,
  CitizenTextField,
} from '../../design-system/components/FormControls';
import {
  canDownloadSimulatedReceipt,
  downloadAuthorizedSimulatedReceipt,
} from '../../design-system/components/PaymentReceiptComponents';
import { StatusChip } from '../../design-system/components/StatusChip';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { selectDisplayName } from '../../utilities/localizeRecord';
import { isValidBdPhone } from '../../utilities/validation';

type CaseBucketFilter = 'ALL' | 'ACTION' | 'ACTIVE' | 'READY';

function formatReceiptAmount(receipt: PaymentReceipt): string {
  const numeric = Number(receipt.total);
  if (!Number.isFinite(numeric)) return '—';
  return `${numeric.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${receipt.currency}`;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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
  const { user, session, accessToken, updateSessionUser, sessionGeneration, signOut } = useAuth();
  const navigate = useNavigate();
  const connected = !appConfig.useDevSandbox;
  const queryClient = useQueryClient();
  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );
  const preferenceKey = citizenQueryKeys.profilePreferences(queryScope);
  const preferenceQuery = useQuery({
    queryKey: preferenceKey,
    queryFn: ({ signal }) => citizenApi.readProfilePreferences(accessToken, signal),
    enabled: connected && Boolean(accessToken && user),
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
  const [editing, setEditing] = useState(false);
  const [bucketFilter, setBucketFilter] = useState<CaseBucketFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setSelectedReceiptApp(null);
    setReceiptDownloaded(false);
    setEditing(false);
    setBucketFilter('ALL');
    setSearchQuery('');
  }, [user?.userId, sessionGeneration]);

  const selectedCanViewReceipt = Boolean(
    selectedReceiptApp?.allowedActions.includes('VIEW_RECEIPT') &&
      selectedReceiptApp.paymentStatus === 'PAID'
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

  const [fullNameEn, setFullNameEn] = useState(user?.fullNameEn ?? '');
  const [fullNameBn, setFullNameBn] = useState(user?.fullNameBn ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(
    user?.preferredLanguage ?? language
  );
  const [representativeTitle, setRepresentativeTitle] = useState(user?.representativeTitle ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullNameEn(user.fullNameEn);
    setFullNameBn(user.fullNameBn);
    setPhone(user.phone);
    setPreferredLanguage(user.preferredLanguage);
    setRepresentativeTitle(user.representativeTitle ?? '');
  }, [user]);

  useEffect(() => {
    if (connected && preferenceQuery.data) {
      setPreferredLanguage(preferenceQuery.data.preferredLanguage === 'BN' ? 'bn' : 'en');
    }
  }, [connected, preferenceQuery.data]);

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
      setFieldErrors({});
      setSaved(true);
    },
    onError: (err, variables) => {
      if (activeGeneration.current !== variables.generation) return;
      if (connected && err instanceof ApiClientError && err.shape.code === 'CONFLICT_REVISION') {
        pendingIntent.current = null;
        void queryClient.invalidateQueries({ queryKey: preferenceKey });
      }
      setSaved(false);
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

  const handleSignOut = async () => {
    const result = await signOut();
    navigate(result.serverRevoked ? '/auth/login' : '/auth/login?logout=partial', {
      replace: true,
      state: null,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (updateMutation.isPending) return;
    setSaved(false);
    setErrorMsg(null);
    if (connected) {
      if (preferredLanguage === 'sr') {
        setErrorMsg(dict.profile.hostedSerbianNotice);
        return;
      }
      const before = preferenceQuery.data;
      if (!before || preferenceQuery.isError || preferenceQuery.isFetching) return;
      const previous = pendingIntent.current;
      // Retain the exact request key/revision when a response is lost; do not silently retry a changed intent.
      if (
        !previous ||
        previous.generation !== sessionGeneration ||
        previous.language !== preferredLanguage ||
        previous.before.accountId !== before.accountId
      ) {
        pendingIntent.current = {
          before,
          requestKey: createIdempotencyKey('profile-preference'),
          language: preferredLanguage,
          generation: sessionGeneration,
        };
      }
      const intent = pendingIntent.current;
      if (!intent) return;
      updateMutation.mutate({
        token: accessToken,
        generation: sessionGeneration,
        payload: { preferredLanguage },
        hosted: { user, before: intent.before, requestKey: intent.requestKey },
      });
      return;
    }
    const nextErrors: Record<string, string> = {};
    if (fullNameEn.trim().length < 3) {
      nextErrors.fullNameEn = dict.validation.requiredMin3;
    }
    if (!isValidBdPhone(phone)) {
      nextErrors.phone = dict.validation.phoneFormat;
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setErrorMsg(Object.values(nextErrors)[0]);
      return;
    }
    setFieldErrors({});
    updateMutation.mutate({
      token: accessToken,
      generation: sessionGeneration,
      payload: {
        fullNameEn: fullNameEn.trim(),
        fullNameBn: fullNameBn.trim(),
        phone: phone.trim(),
        preferredLanguage,
        representativeTitle: user.accountType === 'COMPANY' ? representativeTitle.trim() : undefined,
      },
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
      valueColor: '#9A5B13',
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
      valueColor: '#184A5E',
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
      valueColor: '#1A6B4A',
    },
  ];

  return (
    <Box>
      <Stack spacing={2.25}>
        {/* Open Workspace Header (directly on calm tinted canvas, inspired by reference) */}
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          sx={{ alignItems: { xs: 'flex-start', sm: 'flex-end' }, justifyContent: 'space-between' }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                color: '#5B707C',
                fontWeight: 600,
                fontSize: '0.78rem',
                mb: 0.4,
              }}
            >
              {dict.nav.portal} &nbsp;›&nbsp; {dict.nav.profile}
            </Typography>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
              <Avatar
                sx={{
                  display: { xs: 'flex', lg: 'none' },
                  width: 44,
                  height: 44,
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  backgroundColor: '#1E5B75',
                  color: '#FFFFFF',
                  flexShrink: 0,
                }}
              >
                {getInitials(displayName)}
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h1"
                  sx={{
                    fontSize: { xs: '1.45rem', sm: '1.75rem' },
                    fontWeight: 700,
                    letterSpacing: '-0.025em',
                    color: DESIGN_TOKENS.colors.inkPrimary,
                    lineHeight: 1.18,
                  }}
                >
                  {displayName}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.35, fontSize: '0.85rem', wordBreak: 'break-word' }}
                >
                  <Box
                    component="span"
                    data-testid="profile-client-id"
                    sx={{
                      fontFamily: DESIGN_TOKENS.typography.monoFont,
                      fontWeight: 700,
                      color: DESIGN_TOKENS.colors.inkPrimary,
                    }}
                  >
                    {user.clientReference || user.userId}
                  </Box>
                  {' · '}
                  <Box component="span" sx={{ color: '#1A6B4A', fontWeight: 600 }}>
                    {dict.profile.verifiedScopeActive}
                  </Box>
                  {session?.authMode === 'SIMULATION_CODE' && (
                    <>
                      {' · '}
                      <Box component="span">{dict.profile.simulationModeBadge}</Box>
                    </>
                  )}
                </Typography>
              </Box>
            </Stack>
          </Box>

          <Stack direction="row" spacing={1} sx={{ flexShrink: 0, width: { xs: '100%', sm: 'auto' } }}>
            <Button
              variant="outlined"
              size="small"
              startIcon={<EditOutlinedIcon sx={{ fontSize: 17 }} />}
              onClick={() => setEditing((prev) => !prev)}
              sx={{
                borderRadius: '11px',
                backgroundColor: '#FFFFFF',
                borderColor: '#D6E0E2',
                color: DESIGN_TOKENS.colors.inkPrimary,
                fontWeight: 600,
                minHeight: 40,
                px: 1.75,
                flex: { xs: 1, sm: '0 0 auto' },
                '&:hover': { backgroundColor: '#F6FAFA', borderColor: '#B8C9CE' },
              }}
            >
              {editing ? dict.common.close : dict.common.edit}
            </Button>
          </Stack>
        </Stack>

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
                        width: { xs: 28, sm: 34 },
                        height: { xs: 28, sm: 34 },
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
                    {toLocaleDigits(card.count, language)}
                  </Typography>
                </ButtonBase>
              </Grid>
            );
          })}
        </Grid>

        {/* Compact Contact & Preferences Floating Card + Expandable Edit Form */}
        <Box
          sx={{
            p: { xs: 2, sm: 2.25 },
            borderRadius: '16px',
            backgroundColor: '#FFFFFF',
            border: '1px solid #DCE5E6',
            boxShadow: '0 4px 16px -14px rgba(15, 35, 42, 0.08)',
          }}
        >
          <Grid container spacing={2} sx={{ alignItems: 'center' }}>
            {user.phone && (
              <Grid size={{ xs: 12, sm: 4 }}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                  <Box
                    sx={{
                      width: 34,
                      height: 34,
                      borderRadius: '10px',
                      backgroundColor: '#E8F3F7',
                      color: '#1E5B75',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <PhoneOutlinedIcon sx={{ fontSize: 17 }} aria-hidden="true" />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }}>
                      {dict.auth.phoneLabel}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.86rem' }}>
                      {user.phone}
                    </Typography>
                  </Box>
                </Stack>
              </Grid>
            )}
            <Grid size={{ xs: 12, sm: 5 }}>
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                <Box
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: '10px',
                    backgroundColor: '#E7F4EE',
                    color: '#1A6B4A',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <MailOutlineOutlinedIcon sx={{ fontSize: 17 }} aria-hidden="true" />
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.2 }}>
                    {dict.auth.emailLabel}
                  </Typography>
                  <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: '0.86rem' }}>
                    {user.email}
                  </Typography>
                </Box>
              </Stack>
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: { xs: 'flex-start', sm: 'flex-end' } }}>
                <LanguageOutlinedIcon sx={{ fontSize: 17, color: '#647985', display: { xs: 'none', sm: 'block' } }} aria-hidden="true" />
                <Stack
                  direction="row"
                  spacing={0.4}
                  sx={{ p: 0.35, borderRadius: '10px', backgroundColor: '#EEF3F4', display: 'inline-flex' }}
                >
                  {([
                    { code: 'en', label: 'EN' },
                    { code: 'bn', label: 'বাংলা' },
                    { code: 'sr', label: 'СР' },
                  ] as const).map((opt) => (
                    <ButtonBase
                      key={opt.code}
                      onClick={() => {
                        setLanguage(opt.code);
                        setPreferredLanguage(opt.code);
                      }}
                      sx={{
                        px: 1.15,
                        py: 0.45,
                        borderRadius: '7px',
                        fontSize: '0.73rem',
                        fontWeight: language === opt.code ? 700 : 500,
                        backgroundColor: language === opt.code ? '#FFFFFF' : 'transparent',
                        color: language === opt.code ? '#184A5E' : '#586D79',
                        boxShadow: language === opt.code ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                      }}
                    >
                      {opt.label}
                    </ButtonBase>
                  ))}
                </Stack>
              </Stack>
            </Grid>
          </Grid>

          {user.accountType === 'COMPANY' && (
            <>
              <Divider sx={{ my: 2, borderColor: '#ECF1F2' }} />
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
                    {dict.auth.companyNameLabel}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {user.companyName}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
                    {dict.auth.companyRegLabel}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {user.companyRegNumber}
                  </Typography>
                </Grid>
              </Grid>
            </>
          )}

          {/* Expandable Edit Form */}
          <Collapse in={editing} unmountOnExit={false}>
            <Box sx={{ pt: 2.25, mt: 2.25, borderTop: '1px solid #ECF1F2' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2, fontSize: '0.95rem' }}>
                {dict.profile.editableHeading}
              </Typography>

              {saved && (
                <Box sx={{ mb: 2 }}>
                  <SuccessState title={dict.profile.savedSuccess} description={dict.profile.subtitle} />
                </Box>
              )}
              {errorMsg && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {errorMsg}
                </Alert>
              )}
              {connected && (
                <Alert severity="info" sx={{ mb: 2 }}>
                  {dict.profile.hostedPreferenceNotice}
                </Alert>
              )}
              {connected && preferenceQuery.isError && (
                <Alert
                  severity="error"
                  sx={{ mb: 2 }}
                  action={
                    <Button color="inherit" size="small" onClick={() => void preferenceQuery.refetch()}>
                      {dict.common.retry}
                    </Button>
                  }
                >
                  {formatUserFacingApiError(preferenceQuery.error, dict)}
                </Alert>
              )}

              <Box component="form" onSubmit={handleSubmit} noValidate>
                <Stack spacing={2}>
                  <Grid container spacing={2}>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <CitizenTextField
                        id="profile-name-en"
                        disabled={connected || updateMutation.isPending}
                        label={dict.auth.fullNameEnLabel}
                        required
                        value={fullNameEn}
                        errorText={fieldErrors.fullNameEn}
                        onValueChange={(val) => {
                          setFullNameEn(val);
                          setFieldErrors((prev) => ({ ...prev, fullNameEn: '' }));
                        }}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <CitizenTextField
                        id="profile-name-bn"
                        disabled={connected || updateMutation.isPending}
                        label={dict.auth.fullNameBnLabel}
                        value={fullNameBn}
                        onValueChange={setFullNameBn}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <CitizenPhoneField
                        id="profile-phone"
                        disabled={connected || updateMutation.isPending}
                        label={dict.auth.phoneLabel}
                        required
                        value={phone}
                        errorText={fieldErrors.phone}
                        onValueChange={(val) => {
                          setPhone(val);
                          setFieldErrors((prev) => ({ ...prev, phone: '' }));
                        }}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <CitizenSelectField<LanguageCode>
                        id="profile-language"
                        label={dict.profile.preferredLanguage}
                        value={preferredLanguage}
                        options={[
                          { value: 'en', label: 'English' },
                          { value: 'bn', label: 'বাংলা' },
                          { value: 'sr', label: 'Српски' },
                        ]}
                        disabled={
                          updateMutation.isPending ||
                          (connected &&
                            (!preferenceQuery.data || preferenceQuery.isFetching || preferenceQuery.isError))
                        }
                        onValueChange={setPreferredLanguage}
                      />
                    </Grid>
                    {user.accountType === 'COMPANY' && (
                      <Grid size={{ xs: 12 }}>
                        <CitizenTextField
                          id="profile-rep-title"
                          disabled={connected || updateMutation.isPending}
                          label={dict.auth.repTitleLabel}
                          value={representativeTitle}
                          onValueChange={setRepresentativeTitle}
                        />
                      </Grid>
                    )}
                  </Grid>
                  <Stack direction="row" spacing={1.25}>
                    <Button
                      type="submit"
                      variant="contained"
                      disabled={
                        updateMutation.isPending ||
                        (connected &&
                          (!preferenceQuery.data || preferenceQuery.isFetching || preferenceQuery.isError))
                      }
                      sx={{ borderRadius: '10px' }}
                    >
                      {dict.profile.saveBtn}
                    </Button>
                    <Button
                      type="button"
                      variant="text"
                      onClick={() => setEditing(false)}
                      sx={{ borderRadius: '10px' }}
                    >
                      {dict.common.cancel}
                    </Button>
                  </Stack>
                </Stack>
              </Box>
            </Box>
          </Collapse>
        </Box>

        {/* Structured Cases Workspace Card (inspired by reference table card) */}
        <Box
          sx={{
            backgroundColor: '#FFFFFF',
            borderRadius: '18px',
            border: '1px solid #DCE5E6',
            boxShadow: '0 4px 16px -14px rgba(15, 35, 42, 0.08)',
            overflow: 'hidden',
          }}
        >
          {/* Card Toolbar */}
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
              <Typography variant="subtitle1" sx={{ fontWeight: 700, color: DESIGN_TOKENS.colors.inkPrimary }}>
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
                  sx={{ minHeight: 30, px: 1, fontSize: '0.78rem', fontWeight: 600 }}
                >
                  {dict.common.clearFilters}
                </Button>
              )}
            </Stack>

            {linkedApplications.length > 1 && (
              <Box sx={{ width: { xs: '100%', sm: 250 } }}>
                <CitizenTextField
                  id="profile-cases-search"
                  label=""
                  aria-label={dict.common.search}
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  placeholder={`${dict.common.search}...`}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchOutlinedIcon sx={{ fontSize: 18, color: '#748894' }} />
                        </InputAdornment>
                      ),
                    },
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      borderRadius: '10px',
                      backgroundColor: '#F7FAFA',
                      fontSize: '0.85rem',
                    },
                  }}
                />
              </Box>
            )}
          </Stack>

          {/* Desktop Column Headers — exact fixed column template shared with rows */}
          {filteredApplications.length > 0 && (
            <Box
              sx={{
                display: { xs: 'none', md: 'grid' },
                gridTemplateColumns: '196px minmax(160px, 1fr) 92px 148px 312px',
                gap: 2,
                px: 2.5,
                py: 1.2,
                backgroundColor: '#F8FAFA',
                borderBottom: '1px solid #ECF1F2',
              }}
            >
              <Typography variant="caption" sx={{ fontWeight: 700, color: '#617682', fontSize: '0.73rem' }}>
                {dict.common.applicationId}
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 700, color: '#617682', fontSize: '0.73rem' }}>
                {dict.common.service}
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 700, color: '#617682', fontSize: '0.73rem' }}>
                {dict.common.payment}
              </Typography>
              <Typography variant="caption" sx={{ fontWeight: 700, color: '#617682', fontSize: '0.73rem' }}>
                {dict.common.status}
              </Typography>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, color: '#617682', fontSize: '0.73rem', textAlign: 'right' }}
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
              <Typography variant="body2" color="text.secondary">
                {linkedApplications.length === 0
                  ? dict.profile.noLinkedCases
                  : dict.common.noMatchesDescription}
              </Typography>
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

                return (
                  <Box
                    key={app.applicationId}
                    data-testid={`profile-case-${app.applicationCode}`}
                    sx={{
                      px: { xs: 2, sm: 2.5 },
                      py: { xs: 2, md: 1.85 },
                      transition: 'background-color 140ms ease',
                      '&:hover': { backgroundColor: '#FAFDFD' },
                    }}
                  >
                    <Box
                      sx={{
                        display: { xs: 'flex', md: 'grid' },
                        flexDirection: 'column',
                        gridTemplateColumns: '196px minmax(160px, 1fr) 92px 148px 312px',
                        gap: { xs: 1.5, md: 2 },
                        alignItems: { xs: 'stretch', md: 'center' },
                      }}
                    >
                      {/* Col 1: Reference & Status Icon */}
                      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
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
                        <Box sx={{ minWidth: 0 }}>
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
                            {app.applicationCode}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            noWrap
                            sx={{ display: { xs: 'block', md: 'none' }, fontSize: '0.78rem' }}
                          >
                            {employerName || dict.common.serbiaRs}
                          </Typography>
                        </Box>
                      </Stack>

                      {/* Col 2: Employer (Desktop) */}
                      <Box sx={{ display: { xs: 'none', md: 'block' }, minWidth: 0 }}>
                        <Typography
                          variant="body2"
                          noWrap
                          sx={{ fontWeight: 600, fontSize: '0.86rem', color: DESIGN_TOKENS.colors.inkPrimary }}
                        >
                          {employerName || dict.common.serbiaRs}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.76rem' }}>
                          {dict.common.serbiaRs}
                        </Typography>
                      </Box>

                      {/* Col 3: Payment status */}
                      <Box sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center' }}>
                        <Box
                          component="span"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.6,
                            px: 1.1,
                            py: 0.35,
                            borderRadius: '999px',
                            backgroundColor: app.paymentStatus === 'PAID' ? '#E9F6EF' : '#F3F6F8',
                            color: app.paymentStatus === 'PAID' ? '#1A6B4A' : '#586D79',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                          }}
                        >
                          <Box
                            component="span"
                            sx={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              backgroundColor: 'currentColor',
                            }}
                          />
                          {app.paymentStatus ? (dict.status[app.paymentStatus] ?? app.paymentStatus) : '—'}
                        </Box>
                      </Box>

                      {/* Col 4: Status Chip (Mobile combines payment + status inline) */}
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                        <StatusChip status={app.status} />
                        {app.paymentStatus && (
                          <Typography
                            variant="caption"
                            sx={{
                              display: { xs: 'inline-flex', md: 'none' },
                              color: '#1A6B4A',
                              fontWeight: 600,
                              fontSize: '0.78rem',
                            }}
                          >
                            · {dict.status[app.paymentStatus] ?? app.paymentStatus}
                          </Typography>
                        )}
                      </Stack>

                      {/* Col 5: Actions */}
                      <Stack
                        direction="row"
                        spacing={0.85}
                        useFlexGap
                        sx={{
                          justifyContent: { xs: 'flex-start', md: 'flex-end' },
                          flexWrap: 'wrap',
                          '& > button': {
                            borderRadius: '10px',
                            minHeight: 38,
                            flex: { xs: '1 1 auto', md: '0 0 auto' },
                          },
                        }}
                      >
                        <Button
                          variant="outlined"
                          size="small"
                          startIcon={<TimelineOutlinedIcon sx={{ fontSize: 16 }} />}
                          onClick={() => navigate(`/portal/applications/${app.applicationId}`)}
                          sx={{ borderColor: '#D6E0E2', color: DESIGN_TOKENS.colors.inkPrimary }}
                        >
                          {dict.profile.trackApplicationAction}
                        </Button>
                        {canViewReceipt && (
                          <Button
                            variant="outlined"
                            size="small"
                            startIcon={<ReceiptLongOutlinedIcon sx={{ fontSize: 16 }} />}
                            onClick={() => {
                              setReceiptDownloaded(false);
                              setSelectedReceiptApp(app);
                            }}
                            sx={{ borderColor: '#D6E0E2', color: DESIGN_TOKENS.colors.inkPrimary }}
                          >
                            {dict.profile.viewReceiptAction}
                          </Button>
                        )}
                        {canRespondEvidence && (
                          <Button
                            variant="contained"
                            color="error"
                            size="small"
                            startIcon={<UploadFileOutlinedIcon sx={{ fontSize: 16 }} />}
                            onClick={() => navigate(`/portal/applications/${app.applicationId}/evidence`)}
                          >
                            {dict.profile.respondEvidenceAction}
                          </Button>
                        )}
                        {hasReleasedReport && (
                          <Button
                            variant="contained"
                            size="small"
                            startIcon={<VerifiedUserOutlinedIcon sx={{ fontSize: 16 }} />}
                            onClick={() => navigate('/portal/reports')}
                            sx={{ backgroundColor: '#1E5B75', '&:hover': { backgroundColor: '#16465B' } }}
                          >
                            {dict.profile.viewReportAction}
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

        {/* Mobile Help & Sign Out actions */}
        <Box
          sx={{
            display: { xs: 'block', lg: 'none' },
            backgroundColor: '#FFFFFF',
            borderRadius: '16px',
            border: '1px solid #DCE5E6',
            overflow: 'hidden',
          }}
        >
          <Stack divider={<Divider sx={{ borderColor: '#ECF1F2' }} />}>
            <ButtonBase
              component={RouterLink}
              to="/wellbeing"
              sx={{
                width: '100%',
                px: 2.25,
                py: 1.6,
                minHeight: 52,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <VolunteerActivismOutlinedIcon sx={{ color: '#2A7A68', fontSize: 21 }} />
                <Typography variant="body1" sx={{ fontWeight: 600, color: DESIGN_TOKENS.colors.inkPrimary }}>
                  {dict.nav.wellbeing}
                </Typography>
              </Stack>
              <ChevronRightIcon sx={{ color: '#94A3AD' }} />
            </ButtonBase>
            <ButtonBase
              onClick={handleSignOut}
              sx={{
                width: '100%',
                px: 2.25,
                py: 1.6,
                minHeight: 52,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-start',
                gap: 1.5,
                color: DESIGN_TOKENS.colors.statusError,
              }}
            >
              <LogoutOutlinedIcon sx={{ fontSize: 21 }} />
              <Typography variant="body1" sx={{ fontWeight: 600 }}>
                {dict.nav.signOut}
              </Typography>
            </ButtonBase>
          </Stack>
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
                    {formatReceiptAmount(receiptQuery.data)}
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
                  <StatusChip status="PAID" />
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
