import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  MenuItem,
  Stack,
  TextField,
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
  const [saved, setSaved] = useState(false);

  const updateMutation = useMutation({
    mutationFn: () =>
      citizenApi.updateProfile(accessToken, {
        fullNameEn,
        fullNameBn,
        phone,
        preferredLanguage,
        representativeTitle: user?.accountType === 'COMPANY' ? representativeTitle : undefined,
      }),
    onSuccess: (updatedUser) => {
      updateSessionUser(updatedUser);
      setLanguage(updatedUser.preferredLanguage);
      setErrorMsg(null);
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
    if (fullNameEn.trim().length < 3) {
      setErrorMsg(dict.validation.requiredMin3);
      return;
    }
    if (!isValidBdPhone(phone)) {
      setErrorMsg(dict.validation.phoneFormat);
      return;
    }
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
              <CardContent sx={{ p: 3 }}>
                <Typography variant="h6" sx={{ mb: 2 }}>
                  {dict.profile.accountInfoHeading}
                </Typography>
                <Stack spacing={1.5}>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      {dict.auth.accountTypeLabel}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {user.accountType === 'COMPANY'
                        ? dict.common.accountTypeCompany
                        : dict.common.accountTypeIndividual}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" color="text.secondary">
                      {dict.auth.emailLabel}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {user.email}
                    </Typography>
                  </Box>
                </Stack>
              </CardContent>
            </Card>

            {user.accountType === 'COMPANY' && (
              <Card variant="outlined">
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="h6" sx={{ mb: 2 }}>
                    {dict.profile.companyScopeHeading}
                  </Typography>
                  <Stack spacing={1.5}>
                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        {dict.auth.companyNameLabel}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {user.companyName}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        {dict.auth.companyRegLabel}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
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
            <CardContent sx={{ p: 3 }}>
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
                <Stack spacing={2.25}>
                  <TextField
                    id="profile-name-en"
                    label={dict.auth.fullNameEnLabel}
                    required
                    value={fullNameEn}
                    onChange={(e) => setFullNameEn(e.target.value)}
                  />
                  <TextField
                    id="profile-name-bn"
                    label={dict.auth.fullNameBnLabel}
                    value={fullNameBn}
                    onChange={(e) => setFullNameBn(e.target.value)}
                  />
                  <TextField
                    id="profile-phone"
                    label={dict.auth.phoneLabel}
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  {user.accountType === 'COMPANY' && (
                    <TextField
                      id="profile-rep-title"
                      label={dict.auth.repTitleLabel}
                      value={representativeTitle}
                      onChange={(e) => setRepresentativeTitle(e.target.value)}
                    />
                  )}
                  <TextField
                    select
                    id="profile-language"
                    label={dict.profile.preferredLanguage}
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
                  >
                    <MenuItem value="en">English</MenuItem>
                    <MenuItem value="bn">বাংলা</MenuItem>
                    <MenuItem value="sr">Српски</MenuItem>
                  </TextField>

                  <Box>
                    <Button type="submit" variant="contained" disabled={updateMutation.isPending}>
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
