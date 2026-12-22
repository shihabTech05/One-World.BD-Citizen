import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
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
  DownloadOutlined as DownloadOutlinedIcon,
  ReceiptLongOutlined as ReceiptLongOutlinedIcon,
  TimelineOutlined as TimelineOutlinedIcon,
  UploadFileOutlined as UploadFileOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appConfig } from '../../app/configuration/env';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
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
import { PageHeader, SuccessState } from '../../design-system/components/FeedbackStates';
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

export function ProfilePage() {
  const { user, session, accessToken, updateSessionUser, sessionGeneration } = useAuth();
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

  const receiptQuery = useQuery({
    queryKey: ['citizen', queryScope, 'receipt', selectedReceiptApp?.applicationId],
    queryFn: ({ signal }) =>
      citizenApi.getPaymentReceipt(accessToken, selectedReceiptApp!.applicationId, signal, { locale: language }),
    enabled: Boolean(selectedReceiptApp && accessToken),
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

  const dashboardHome = '/portal/individual';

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

  const linkedApplications = applicationsQuery.data ?? [];
  const receiptMissing =
    receiptQuery.error instanceof ApiClientError && receiptQuery.error.shape.statusCode === 404;

  return (
    <Box>
      <PageHeader
        title={dict.profile.title}
        subtitle={dict.profile.subtitle}
        breadcrumbs={[
          { label: dict.nav.portal, to: dashboardHome },
          { label: dict.nav.profile },
        ]}
        actions={
          <Button variant="outlined" size="small" onClick={() => navigate(dashboardHome)}>
            {dict.profile.openDashboardAction}
          </Button>
        }
      />

      {session?.authMode === 'SIMULATION_CODE' && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <Typography variant="subtitle2" sx={{ mb: 0.25 }}>
            {dict.profile.simulationModeBadge}
          </Typography>
          <Typography variant="body2">{dict.auth.simulationIsolationBanner}</Typography>
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 5 }}>
          <Stack spacing={3}>
            <Card variant="outlined">
              <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                <Typography variant="h6" sx={{ mb: 2 }}>
                  {dict.profile.accountInfoHeading}
                </Typography>
                <Stack spacing={1.75}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      {dict.profile.clientIdLabel}
                    </Typography>
                    <Typography
                      variant="body1"
                      data-testid="profile-client-id"
                      sx={{
                        fontWeight: 700,
                        fontFamily: DESIGN_TOKENS.typography.monoFont,
                        wordBreak: 'break-word',
                      }}
                    >
                      {user.clientReference || user.userId}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      {dict.auth.fullNameEnLabel}
                    </Typography>
                    <Typography variant="body1" sx={{ fontWeight: 600 }}>
                      {selectDisplayName(language, user.fullNameEn, user.fullNameBn)}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      {dict.auth.accountTypeLabel}
                    </Typography>
                    <Typography variant="body1" sx={{ fontWeight: 600 }}>
                      {user.accountType === 'COMPANY'
                        ? dict.common.accountTypeCompany
                        : dict.common.accountTypeIndividual}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      {dict.auth.emailLabel}
                    </Typography>
                    <Typography variant="body1" sx={{ fontWeight: 600, wordBreak: 'break-word' }}>
                      {user.email}
                    </Typography>
                  </Box>
                  {user.phone && (
                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        {dict.auth.phoneLabel}
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 600 }}>
                        {user.phone}
                      </Typography>
                    </Box>
                  )}
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      {dict.profile.verificationStatusLabel}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, color: DESIGN_TOKENS.colors.statusSuccess }}>
                      {dict.profile.verifiedScopeActive}
                    </Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>

            {user.accountType === 'COMPANY' && (
              <Card variant="outlined">
                <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                  <Typography variant="h6" sx={{ mb: 2 }}>
                    {dict.profile.companyScopeHeading}
                  </Typography>
                  <Stack spacing={1.75}>
                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        {dict.auth.companyNameLabel}
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 600 }}>
                        {user.companyName}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        {dict.auth.companyRegLabel}
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 600 }}>
                        {user.companyRegNumber}
                      </Typography>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
            )}
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, md: 7 }}>
          <Stack spacing={3}>
            <Card variant="outlined">
              <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
                <Typography variant="h6" sx={{ mb: 0.5 }}>
                  {dict.profile.linkedCasesHeading}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                  {dict.profile.linkedCasesSubtitle}
                </Typography>

                {applicationsQuery.isLoading ? (
                  <Stack sx={{ alignItems: 'center', py: 3 }}>
                    <CircularProgress size={26} />
                  </Stack>
                ) : applicationsQuery.error ? (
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
                ) : linkedApplications.length === 0 ? (
                  <Alert severity="info">{dict.profile.noLinkedCases}</Alert>
                ) : (
                  <Stack spacing={2}>
                    {linkedApplications.map((app) => {
                      const canViewReceipt =
                        app.allowedActions.includes('VIEW_RECEIPT') && app.paymentStatus === 'PAID';
                      const canRespondEvidence =
                        app.allowedActions.includes('RESPOND_EVIDENCE') &&
                        app.evidenceRequests.some((req) => req.status === 'OPEN');
                      const hasReleasedReport =
                        app.status === 'REPORT_RELEASED' ||
                        app.allowedActions.includes('VIEW_REPORT') ||
                        app.reports.some((rep) => rep.status === 'RELEASED');
                      const employerName = app.formData.fm05.fm05_serbia_employer_name?.trim();

                      return (
                        <Box
                          key={app.applicationId}
                          data-testid={`profile-case-${app.applicationCode}`}
                          sx={{
                            p: 2,
                            borderRadius: `${DESIGN_TOKENS.radius.md}px`,
                            border: '1px solid',
                            borderColor: DESIGN_TOKENS.colors.border,
                            backgroundColor: DESIGN_TOKENS.colors.surfaceSubtle,
                          }}
                        >
                          <Stack
                            direction={{ xs: 'column', sm: 'row' }}
                            spacing={1}
                            sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, mb: 1 }}
                          >
                            <Typography
                              variant="subtitle1"
                              sx={{ fontWeight: 700, fontFamily: DESIGN_TOKENS.typography.monoFont }}
                            >
                              {app.applicationCode}
                            </Typography>
                            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                              <StatusChip status={app.status} />
                              {app.paymentStatus && <StatusChip status={app.paymentStatus} />}
                            </Stack>
                          </Stack>

                          <Stack spacing={0.5} sx={{ mb: 1.75 }}>
                            <Typography variant="body2" color="text.secondary">
                              {dict.common.destination}: {dict.common.serbiaRs}
                              {employerName ? ` · ${employerName}` : ''}
                            </Typography>
                            {app.updatedAt && (
                              <Typography variant="caption" color="text.secondary">
                                {dict.common.updated}: {formatDateTime(app.updatedAt, language, true)}
                              </Typography>
                            )}
                          </Stack>

                          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                            <Button
                              variant="outlined"
                              size="small"
                              startIcon={<TimelineOutlinedIcon />}
                              onClick={() => navigate(`/portal/applications/${app.applicationId}`)}
                            >
                              {dict.profile.trackApplicationAction}
                            </Button>
                            {canViewReceipt && (
                              <Button
                                variant="outlined"
                                size="small"
                                startIcon={<ReceiptLongOutlinedIcon />}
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
                                startIcon={<UploadFileOutlinedIcon />}
                                onClick={() => navigate(`/portal/applications/${app.applicationId}/evidence`)}
                              >
                                {dict.profile.respondEvidenceAction}
                              </Button>
                            )}
                            {hasReleasedReport && (
                              <Button
                                variant="contained"
                                size="small"
                                startIcon={<VerifiedUserOutlinedIcon />}
                                onClick={() => navigate('/portal/reports')}
                              >
                                {dict.profile.viewReportAction}
                              </Button>
                            )}
                          </Stack>
                        </Box>
                      );
                    })}
                  </Stack>
                )}
              </CardContent>
            </Card>

            <Card variant="outlined">
            <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
              <Typography variant="h6" sx={{ mb: 2.5 }}>
                {dict.profile.editableHeading}
              </Typography>

              {saved && (
                <Box sx={{ mb: 2.5 }}>
                  <SuccessState
                    title={dict.profile.savedSuccess}
                    description={dict.profile.subtitle}
                  />
                </Box>
              )}

              {errorMsg && (
                <Alert severity="error" sx={{ mb: 2.5 }}>
                  {errorMsg}
                </Alert>
              )}

              {connected && <Alert severity="info" sx={{ mb: 2 }}>{dict.profile.hostedPreferenceNotice}</Alert>}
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
                <Stack spacing={2.5}>
                  <Grid container spacing={2.5}>
                    <Grid size={{ xs: 12, md: 6 }}>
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
                    <Grid size={{ xs: 12, md: 6 }}>
                      <CitizenTextField
                        id="profile-name-bn"
                        disabled={connected || updateMutation.isPending}
                        label={dict.auth.fullNameBnLabel}
                        value={fullNameBn}
                        onValueChange={setFullNameBn}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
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
                    <Grid size={{ xs: 12, md: 6 }}>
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

                  <Box>
                    <Button
                      type="submit"
                      variant="contained"
                      size="large"
                      disabled={
                        updateMutation.isPending ||
                        (connected &&
                          (!preferenceQuery.data || preferenceQuery.isFetching || preferenceQuery.isError))
                      }
                    >
                      {dict.profile.saveBtn}
                    </Button>
                  </Box>
                </Stack>
              </Box>
            </CardContent>
          </Card>
          </Stack>
        </Grid>
      </Grid>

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
