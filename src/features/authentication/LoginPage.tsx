import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Divider,
  Link as MuiLink,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { ApiClientError } from '../../api/client/httpClient';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { appConfig } from '../../app/configuration/env';
import {
  isValidLoginIdentifier,
  resolvePostAuthDestination,
} from '../../app/configuration/sessionRules';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';

export function LoginPage() {
  const { dict } = useLocalization();
  const {
    setAuthenticatedSession,
    sessionInvalidationReason,
    clearSessionInvalidationNotice,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [verificationRequiredError, setVerificationRequiredError] = useState(false);

  const apiMisconfigured =
    !appConfig.useDevSandbox && appConfig.configurationStatus !== 'CONFIGURED_REMOTE';

  const searchReason = new URLSearchParams(location.search).get('reason')?.toUpperCase();
  const activeInvalidationReason =
    sessionInvalidationReason ??
    (searchReason === 'EXPIRED' || searchReason === 'REVOKED' ? searchReason : null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setVerificationRequiredError(false);
    clearSessionInvalidationNotice();

    if (apiMisconfigured) {
      setErrorMessage(
        appConfig.configurationStatus === 'INVALID_API_URL'
          ? dict.auth.apiConfigInvalidBody
          : dict.auth.apiConfigMissingBody
      );
      return;
    }

    if (!isValidLoginIdentifier(identifier)) {
      setErrorMessage(dict.validation.loginIdentifier);
      return;
    }
    if (password.trim().length < 6) {
      setErrorMessage(dict.validation.passwordMin);
      return;
    }

    setSubmitting(true);
    try {
      const session = await citizenApi.login({
        identifier: identifier.trim(),
        ...(identifier.includes('@') ? { email: identifier.trim() } : {}),
        password,
      });
      setAuthenticatedSession(session);
      const requestedFrom = (location.state as { from?: string } | null)?.from;
      navigate(resolvePostAuthDestination(session.user, requestedFrom), { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError && err.shape.code === 'CONTACT_VERIFICATION_REQUIRED') {
        setVerificationRequiredError(true);
        setErrorMessage(dict.auth.verificationRequiredNotice);
      } else {
        setErrorMessage(err instanceof Error ? err.message : dict.common.somethingWentWrong);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 5, md: 8 } }}>
      <Card variant="outlined">
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Typography variant="h4" component="h1" sx={{ fontSize: '1.65rem', mb: 1 }}>
            {dict.auth.loginTitle}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {dict.auth.loginSubtitle}
          </Typography>

          {apiMisconfigured && (
            <Alert severity="error" sx={{ mb: 2.5 }}>
              <Typography variant="subtitle2">{dict.auth.apiConfigErrorTitle}</Typography>
              <Typography variant="body2">
                {appConfig.configurationStatus === 'INVALID_API_URL'
                  ? dict.auth.apiConfigInvalidBody
                  : dict.auth.apiConfigMissingBody}
              </Typography>
            </Alert>
          )}

          {activeInvalidationReason && !errorMessage && (
            <Alert severity="warning" sx={{ mb: 2.5 }}>
              {activeInvalidationReason === 'REVOKED'
                ? dict.auth.sessionRevokedNotice
                : dict.auth.sessionExpiredNotice}
            </Alert>
          )}

          {errorMessage && (
            <Alert severity="error" sx={{ mb: 2.5 }}>
              <Box>{errorMessage}</Box>
              {verificationRequiredError && (
                <Box sx={{ mt: 1 }}>
                  <MuiLink component={RouterLink} to="/auth/activate" underline="hover" sx={{ fontWeight: 600 }}>
                    {dict.auth.claimLink}
                  </MuiLink>
                </Box>
              )}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit} noValidate>
            <Stack spacing={2.25}>
              <TextField
                id="login-email"
                label={dict.auth.loginIdentifierLabel}
                helperText={dict.auth.loginIdentifierHelper}
                type="text"
                autoComplete="username"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
              />
              <TextField
                id="login-password"
                label={dict.auth.passwordLabel}
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Button
                type="submit"
                variant="contained"
                size="large"
                fullWidth
                disabled={submitting || apiMisconfigured}
              >
                {submitting ? dict.common.loading : dict.auth.signInBtn}
              </Button>
            </Stack>
          </Box>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', mt: 2.5 }}>
            <MuiLink component={RouterLink} to="/auth/recovery" variant="body2" underline="hover">
              {dict.auth.forgotPasswordLink}
            </MuiLink>
            <MuiLink component={RouterLink} to="/auth/activate" variant="body2" underline="hover">
              {dict.auth.claimLink}
            </MuiLink>
          </Stack>

          <Divider sx={{ my: 3 }} />

          <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
            {dict.auth.noAccount}{' '}
            <MuiLink component={RouterLink} to="/auth/register" underline="hover" sx={{ fontWeight: 600 }}>
              {dict.auth.createAccountLink}
            </MuiLink>
          </Typography>

          {/* Explicitly isolated development-only synthetic test account helper (never rendered in production) */}
          {appConfig.useDevSandbox && (
            <Box
              sx={{
                mt: 3.5,
                p: 2.25,
                borderRadius: 2,
                backgroundColor: '#F8FAFC',
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                {dict.auth.devAccountsHeading}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                {dict.auth.devAccountsHint}
              </Typography>
              <Stack spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  fullWidth
                  onClick={() => {
                    setIdentifier('ariful.islam@example.test');
                    setPassword('dev-synthetic-pass');
                    setErrorMessage(null);
                    setVerificationRequiredError(false);
                  }}
                >
                  {dict.auth.useIndividualDev}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  fullWidth
                  onClick={() => {
                    setIdentifier('OWBD-CIT-10421');
                    setPassword('dev-synthetic-pass');
                    setErrorMessage(null);
                    setVerificationRequiredError(false);
                  }}
                >
                  {dict.auth.useIndividualRefDev}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  fullWidth
                  onClick={() => {
                    setIdentifier('rep@dhakatalent.example.test');
                    setPassword('dev-synthetic-pass');
                    setErrorMessage(null);
                    setVerificationRequiredError(false);
                  }}
                >
                  {dict.auth.useCompanyDev}
                </Button>
              </Stack>
            </Box>
          )}
        </CardContent>
      </Card>
    </Container>
  );
}
