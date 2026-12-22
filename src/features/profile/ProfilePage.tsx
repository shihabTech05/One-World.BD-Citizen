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
  Stack,
  Typography,
} from '@mui/material';
import {
  CheckCircleOutlined as CheckCircleOutlineIcon,
  ChevronRight as ChevronRightIcon,
  DownloadOutlined as DownloadOutlinedIcon,
  EditOutlined as EditOutlinedIcon,
  ErrorOutlined as ErrorOutlineIcon,
  LogoutOutlined as LogoutOutlinedIcon,
  ReceiptLongOutlined as ReceiptLongOutlinedIcon,
  Schedule as ScheduleIcon,
  TimelineOutlined as TimelineOutlinedIcon,
  UploadFileOutlined as UploadFileOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
  VolunteerActivismOutlined as VolunteerActivismOutlinedIcon,
  Block as BlockIcon,
} from '@mui/icons-material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appConfig } from '../../app/configuration/env';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { hasAccountPermission } from '../../app/configuration/sessionRules';
import { createIdempotencyKey, formatDateTime } from '../../utilities/format';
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

  useEffect(() => {
    setSelectedReceiptApp(null);
    setReceiptDownloaded(false);
    setEditing(false);
  }, [user?.userId, sessionGeneration]);

  const selectedCanViewReceipt = Boolean(
    selectedReceiptApp?.allowedActions.includes('VIEW_RECEIPT') &&
      selectedReceiptApp.paymentStatus === 'PAID'
  );

  const receiptQuery = useQuery({
    queryKey: citizenQueryKeys.paymentReceipt(queryScope, selectedReceiptApp?.applicationId),
    queryFn: ({ signal }) =>
      citizenApi.getPaymentReceipt(accessToken, selectedReceiptApp!.applicationId, signal, { locale: language }),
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

  return (
    <Box>
      <Stack spacing={3}>
        {/* Calm Identity Hero Card */}
        <Box
          sx={{
            p: { xs: 2.25, sm: 3 },
            borderRadius: '20px',
            backgroundColor: '#FFFFFF',
            border: '1px solid #E4E9ED',
          }}
        >
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2}
            sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
          >
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', minWidth: 0 }}>
              <Avatar
                sx={{
                  width: { xs: 52, sm: 60 },
                  height: { xs: 52, sm: 60 },
                  fontSize: '1.15rem',
                  fontWeight: 700,
                  backgroundColor: '#EBF3F7',
                  color: DESIGN_TOKENS.colors.brandPrimaryDark,
                  flexShrink: 0,
                }}
              >
                {getInitials(displayName)}
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="h1"
                  sx={{
                    fontSize: { xs: '1.35rem', sm: '1.625rem' },
                    fontWeight: 600,
                    color: DESIGN_TOKENS.colors.inkPrimary,
                    lineHeight: 1.2,
                  }}
                >
                  {displayName}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 0.4, fontSize: '0.875rem', wordBreak: 'break-word' }}
                >
                  <Box
                    component="span"
                    data-testid="profile-client-id"
                    sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, fontWeight: 600, color: DESIGN_TOKENS.colors.inkPrimary }}
                  >
                    {user.clientReference || user.userId}
                  </Box>
                  {' · '}
                  <Box component="span" sx={{ color: DESIGN_TOKENS.colors.statusSuccess, fontWeight: 600 }}>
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

            <Button
              variant="outlined"
              size="small"
              startIcon={<EditOutlinedIcon sx={{ fontSize: 18 }} />}
              onClick={() => setEditing((prev) => !prev)}
              sx={{
                borderRadius: '10px',
                flexShrink: 0,
                width: { xs: '100%', sm: 'auto' },
              }}
            >
              {editing ? dict.common.close : dict.common.edit}
            </Button>
          </Stack>

          {/* Quiet contact summary strip */}
          <Divider sx={{ my: 2.25, borderColor: '#EEF2F5' }} />
          <Grid container spacing={2}>
            {user.phone && (
              <Grid size={{ xs: 12, sm: 4 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
                  {dict.auth.phoneLabel}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {user.phone}
                </Typography>
              </Grid>
            )}
            <Grid size={{ xs: 12, sm: 5 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>
                {dict.auth.emailLabel}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
                {user.email}
              </Typography>
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                {dict.profile.preferredLanguage}
              </Typography>
              <Stack direction="row" spacing={0.5} sx={{ p: 0.4, borderRadius: '10px', backgroundColor: '#F3F6F8', display: 'inline-flex' }}>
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
                      px: 1.25,
                      py: 0.5,
                      borderRadius: '7px',
                      fontSize: '0.75rem',
                      fontWeight: language === opt.code ? 700 : 500,
                      backgroundColor: language === opt.code ? '#FFFFFF' : 'transparent',
                      color: language === opt.code ? DESIGN_TOKENS.colors.brandPrimaryDark : DESIGN_TOKENS.colors.inkSecondary,
                      boxShadow: language === opt.code ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                    }}
                  >
                    {opt.label}
                  </ButtonBase>
                ))}
              </Stack>
            </Grid>
          </Grid>

          {user.accountType === 'COMPANY' && (
            <>
              <Divider sx={{ my: 2.25, borderColor: '#EEF2F5' }} />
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

          {/* Expandable Edit Form — keeps default screen clutter-free */}
          <Collapse in={editing} unmountOnExit={false}>
            <Box sx={{ pt: 2.5, mt: 2.5, borderTop: '1px solid #EEF2F5' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 2 }}>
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

        {/* Clean Linked Cases List — zero nested boxes, zero pill sandwiches */}
        <Box>
          <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', mb: 1.5, px: 0.5 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600, color: DESIGN_TOKENS.colors.inkPrimary }}>
              {dict.profile.linkedCasesHeading}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {linkedApplications.length}
            </Typography>
          </Stack>

          <Box
            sx={{
              backgroundColor: '#FFFFFF',
              borderRadius: '20px',
              border: '1px solid #E4E9ED',
              overflow: 'hidden',
            }}
          >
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
            ) : linkedApplications.length === 0 ? (
              <Box sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  {dict.profile.noLinkedCases}
                </Typography>
              </Box>
            ) : (
              <Stack divider={<Divider sx={{ borderColor: '#EEF2F5' }} />}>
                {linkedApplications.map((app) => {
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
                      sx={{ p: { xs: 2, sm: 2.5 } }}
                    >
                      <Stack
                        direction={{ xs: 'column', md: 'row' }}
                        spacing={1.75}
                        sx={{
                          alignItems: { xs: 'stretch', md: 'center' },
                          justifyContent: 'space-between',
                        }}
                      >
                        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                          <Box
                            sx={{
                              width: 42,
                              height: 42,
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
                              variant="subtitle1"
                              sx={{
                                fontWeight: 700,
                                fontFamily: DESIGN_TOKENS.typography.monoFont,
                                fontSize: '0.95rem',
                                color: DESIGN_TOKENS.colors.inkPrimary,
                              }}
                            >
                              {app.applicationCode}
                            </Typography>
                            <Stack
                              direction="row"
                              spacing={0.75}
                              useFlexGap
                              sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.25 }}
                            >
                              <StatusChip status={app.status} />
                              {app.paymentStatus && (
                                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.8125rem' }}>
                                  · {dict.status[app.paymentStatus] ?? app.paymentStatus}
                                </Typography>
                              )}
                              {employerName && (
                                <Typography
                                  variant="caption"
                                  color="text.secondary"
                                  sx={{
                                    fontSize: '0.8125rem',
                                    flexBasis: { xs: '100%', sm: 'auto' },
                                    '& .desktop-dot': { display: { xs: 'none', sm: 'inline' } },
                                  }}
                                >
                                  <Box component="span" className="desktop-dot">· </Box>
                                  {employerName}
                                </Typography>
                              )}
                            </Stack>
                          </Box>
                        </Stack>

                        <Stack
                          direction="row"
                          spacing={1}
                          useFlexGap
                          sx={{
                            flexWrap: 'wrap',
                            flexShrink: 0,
                            '& > button': {
                              borderRadius: '10px',
                              minHeight: 44,
                              flex: { xs: '1 1 auto', md: '0 0 auto' },
                            },
                          }}
                        >
                          <Button
                            variant="outlined"
                            size="small"
                            startIcon={<TimelineOutlinedIcon sx={{ fontSize: 17 }} />}
                            onClick={() => navigate(`/portal/applications/${app.applicationId}`)}
                          >
                            {dict.profile.trackApplicationAction}
                          </Button>
                          {canViewReceipt && (
                            <Button
                              variant="outlined"
                              size="small"
                              startIcon={<ReceiptLongOutlinedIcon sx={{ fontSize: 17 }} />}
                              onClick={() => {
                                setReceiptDownloaded(false);
                                setSelectedReceiptApp(app);
                              }}
                            >
                              {dict.profile.viewReceiptAction}
                            </Button>
                          )}
                          {canRespondEvidence && (
                            <Button
                              variant="contained"
                              color="error"
                              size="small"
                              startIcon={<UploadFileOutlinedIcon sx={{ fontSize: 17 }} />}
                              onClick={() => navigate(`/portal/applications/${app.applicationId}/evidence`)}
                            >
                              {dict.profile.respondEvidenceAction}
                            </Button>
                          )}
                          {hasReleasedReport && (
                            <Button
                              variant="contained"
                              size="small"
                              startIcon={<VerifiedUserOutlinedIcon sx={{ fontSize: 17 }} />}
                              onClick={() => navigate('/portal/reports')}
                            >
                              {dict.profile.viewReportAction}
                            </Button>
                          )}
                        </Stack>
                      </Stack>
                    </Box>
                  );
                })}
              </Stack>
            )}
          </Box>
        </Box>

        {/* Mobile Help & Sign Out actions (since mobile hides the sidebar) */}
        <Box
          sx={{
            display: { xs: 'block', lg: 'none' },
            backgroundColor: '#FFFFFF',
            borderRadius: '20px',
            border: '1px solid #E4E9ED',
            overflow: 'hidden',
          }}
        >
          <Stack divider={<Divider sx={{ borderColor: '#EEF2F5' }} />}>
            <ButtonBase
              component={RouterLink}
              to="/wellbeing"
              sx={{
                width: '100%',
                px: 2.25,
                py: 1.75,
                minHeight: 56,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <VolunteerActivismOutlinedIcon sx={{ color: DESIGN_TOKENS.colors.brandSecondary, fontSize: 22 }} />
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
                py: 1.75,
                minHeight: 56,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-start',
                gap: 1.5,
                color: DESIGN_TOKENS.colors.statusError,
              }}
            >
              <LogoutOutlinedIcon sx={{ fontSize: 22 }} />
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
