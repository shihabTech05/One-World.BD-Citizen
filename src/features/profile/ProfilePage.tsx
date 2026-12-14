import React, { useEffect, useState } from 'react';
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
import { useMutation } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import type { LanguageCode } from '../../api/contracts/types';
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
  const { user, accessToken, updateSessionUser } = useAuth();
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

  const updateMutation = useMutation({
    mutationFn: () =>
      citizenApi.updateProfile(accessToken, {
        fullNameEn: fullNameEn.trim(),
        fullNameBn: fullNameBn.trim(),
        phone: phone.trim(),
        preferredLanguage,
        representativeTitle: user?.accountType === 'COMPANY' ? representativeTitle.trim() : undefined,
      }),
    onSuccess: (updatedUser) => {
      updateSessionUser(updatedUser);
      setLanguage(updatedUser.preferredLanguage);
      setErrorMsg(null);
      setFieldErrors({});
      setSaved(true);
    },
    onError: (err) => {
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
    setSaved(false);
    setErrorMsg(null);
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
    updateMutation.mutate();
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

              <Box component="form" onSubmit={handleSubmit} noValidate>
                <Stack spacing={2.5}>
                  <Grid container spacing={2.5}>
                    <Grid size={{ xs: 12, md: 6 }}>
                      <CitizenTextField
                        id="profile-name-en"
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
                        label={dict.auth.fullNameBnLabel}
                        value={fullNameBn}
                        onValueChange={setFullNameBn}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                      <CitizenPhoneField
                        id="profile-phone"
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
                        onValueChange={setPreferredLanguage}
                      />
                    </Grid>
                    {user.accountType === 'COMPANY' && (
                      <Grid size={{ xs: 12 }}>
                        <CitizenTextField
                          id="profile-rep-title"
                          label={dict.auth.repTitleLabel}
                          value={representativeTitle}
                          onValueChange={setRepresentativeTitle}
                        />
                      </Grid>
                    )}
                  </Grid>

                  <Box>
                    <Button type="submit" variant="contained" size="large" disabled={updateMutation.isPending}>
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
