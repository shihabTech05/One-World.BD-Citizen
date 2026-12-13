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
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { appConfig } from '../../app/configuration/env';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { isValidEmail } from '../../utilities/validation';

export function LoginPage() {
  const { dict } = useLocalization();
  const { setAuthenticatedSession } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isValidEmail(email)) {
      setErrorMessage(dict.validation.emailFormat);
      return;
    }
    if (password.trim().length < 6) {
      setErrorMessage(dict.validation.passwordMin);
      return;
    }

    setSubmitting(true);
    try {
      const session = await citizenApi.login({ email, password });
      setAuthenticatedSession(session);
      navigate(
        session.user.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual',
        { replace: true }
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : dict.common.somethingWentWrong);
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

          {errorMessage && (
            <Alert severity="error" sx={{ mb: 2.5 }}>
              {errorMessage}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit} noValidate>
            <Stack spacing={2.25}>
              <TextField
                id="login-email"
                label={dict.auth.emailLabel}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
              <Button type="submit" variant="contained" size="large" fullWidth disabled={submitting}>
                {submitting ? dict.common.loading : dict.auth.signInBtn}
              </Button>
            </Stack>
          </Box>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: "space-between",  mt: 2.5 }}>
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
                    setEmail('ariful.islam@example.test');
                    setPassword('dev-synthetic-pass');
                    setErrorMessage(null);
                  }}
                >
                  {dict.auth.useIndividualDev}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  fullWidth
                  onClick={() => {
                    setEmail('rep@dhakatalent.example.test');
                    setPassword('dev-synthetic-pass');
                    setErrorMessage(null);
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
