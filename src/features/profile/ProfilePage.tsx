import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appConfig } from '../../app/configuration/env';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { createIdempotencyKey } from '../../utilities/format';
import { ApiClientError } from '../../api/client/httpClient';
import { citizenApi } from '../../api/endpoints/citizenApi';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import type { AuthUserProfile, HostedAccountPreferences, LanguageCode } from '../../api/contracts/types';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { PageHeader, SuccessState } from '../../design-system/components/FeedbackStates';
import {
  CitizenPhoneField,
  CitizenSelectField,
  CitizenTextField,
} from '../../design-system/components/FormControls';
import { isValidBdPhone } from '../../utilities/validation';

export function ProfilePage() {
  const { user, accessToken, updateSessionUser, sessionGeneration } = useAuth();
  const connected = !appConfig.useDevSandbox;
  const queryClient = useQueryClient();
  const preferenceKey = citizenQueryKeys.profilePreferences(buildQueryScope(user, sessionGeneration));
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

  const dashboardHome =
    user.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual';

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
      <PageHeader
        title={dict.profile.title}
        subtitle={dict.profile.subtitle}
        breadcrumbs={[
          { label: dict.nav.portal, to: dashboardHome },
          { label: dict.nav.profile },
        ]}
      />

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
        </Grid>
      </Grid>
    </Box>
  );
}
