import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Container,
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
import { createIdempotencyKey } from '../../utilities/format';

export function ActivateClaimPage() {
  const { dict } = useLocalization();
  const { setAuthenticatedSession } = useAuth();
  const navigate = useNavigate();

  const [claimCode, setClaimCode] = useState('');
  const [passportNumber, setPassportNumber] = useState('');
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const apiMisconfigured =
    !appConfig.useDevSandbox && appConfig.configurationStatus !== 'CONFIGURED_REMOTE';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (apiMisconfigured) {
      setErrorMessage(
        appConfig.configurationStatus === 'INVALID_API_URL'
          ? dict.auth.apiConfigInvalidBody
          : dict.auth.apiConfigMissingBody
      );
      return;
    }
    if (!claimCode.trim() || !passportNumber.trim() || !otpCode.trim()) {
      setErrorMessage(dict.validation.required);
      return;
    }

    setSubmitting(true);
    try {
      const result = await citizenApi.claimAndActivateCitizen(
        { claimCode, passportNumber, email, otpCode },
        createIdempotencyKey('claim')
      );
      setAuthenticatedSession(result.session);
      if (result.claimedApplicationId) {
        navigate(`/portal/applications/${result.claimedApplicationId}`, { replace: true });
      } else {
        navigate('/portal/individual', { replace: true });
      }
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
            {dict.auth.activateTitle}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {dict.auth.activateSubtitle}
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

          {appConfig.useDevSandbox && (
            <Alert severity="info" sx={{ mb: 2.5 }}>
              {dict.auth.devClaimHint}
            </Alert>
          )}

          {errorMessage && (
            <Alert severity="error" sx={{ mb: 2.5 }}>
              {errorMessage}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit} noValidate>
            <Stack spacing={2.25}>
              <TextField
                id="claim-code"
                label={dict.auth.claimCodeLabel}
                placeholder="CLM-2026-9910"
                required
                value={claimCode}
                onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
              />
              <TextField
                id="claim-passport"
                label={dict.auth.passportLabel}
                placeholder="E07219482"
                required
                value={passportNumber}
                onChange={(e) => setPassportNumber(e.target.value.toUpperCase())}
              />
              <TextField
                id="claim-email"
                label={dict.auth.emailLabel}
                type="email"
                placeholder="nabila.rahman@example.test"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <TextField
                id="claim-otp"
                label={dict.auth.otpLabel}
                required
                value={otpCode}
                slotProps={{ htmlInput: { maxLength: 6, inputMode: 'numeric' } }}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={submitting || apiMisconfigured}
              >
                {dict.auth.activateBtn}
              </Button>
              <MuiLink component={RouterLink} to="/auth/login" variant="body2" underline="hover">
                {dict.common.back} · {dict.nav.signIn}
              </MuiLink>
            </Stack>
          </Box>
        </CardContent>
      </Card>
    </Container>
  );
}
