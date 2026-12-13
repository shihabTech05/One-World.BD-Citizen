import React, { useEffect, useState } from 'react';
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
import { Link as RouterLink } from 'react-router-dom';
import { ApiClientError } from '../../api/client/httpClient';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { appConfig } from '../../app/configuration/env';
import { isValidLoginIdentifier } from '../../app/configuration/sessionRules';
import { SuccessState } from '../../design-system/components/FeedbackStates';
import { useLocalization } from '../../localization/i18n';
import { createIdempotencyKey } from '../../utilities/format';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function RecoveryPage() {
  const { dict } = useLocalization();
  const [step, setStep] = useState<'REQUEST' | 'CONFIRM' | 'COMPLETED'>('REQUEST');
  const [identifier, setIdentifier] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>();
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const apiMisconfigured =
    !appConfig.useDevSandbox && appConfig.configurationStatus !== 'CONFIGURED_REMOTE';

  useEffect(() => {
    if (step !== 'CONFIRM' || !expiresAt) return;
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };
    updateRemaining();
    const timer = window.setInterval(() => {
      updateRemaining();
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, expiresAt]);

  const requestChallenge = async (targetIdentifier: string) => {
    const res = await citizenApi.requestRecovery({ identifier: targetIdentifier });
    setRecoveryToken(res.recoveryToken);
    setExpiresAt(res.expiresAt);
    setResendCooldown(res.cooldownSeconds || 30);
    setDevOtpHint(appConfig.useDevSandbox ? res.devRecoveryOtpHint : undefined);
    setStep('CONFIRM');
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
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

    if (!isValidLoginIdentifier(identifier)) {
      setErrorMessage(dict.validation.loginIdentifier);
      return;
    }

    setSubmitting(true);
    try {
      await requestChallenge(identifier.trim());
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.shape.code === 'NOT_FOUND' ||
          err.shape.code === 'UNAUTHORIZED' ||
          err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED')
      ) {
        setErrorMessage(dict.auth.recoveryNeutralError);
      } else {
        setErrorMessage(err instanceof Error ? err.message : dict.common.somethingWentWrong);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendChallenge = async () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      await requestChallenge(identifier.trim());
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.shape.code === 'NOT_FOUND' ||
          err.shape.code === 'UNAUTHORIZED' ||
          err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED')
      ) {
        setErrorMessage(dict.auth.recoveryNeutralError);
      } else {
        setErrorMessage(err instanceof Error ? err.message : dict.common.somethingWentWrong);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (recoveryCode.trim().length !== 6) {
      setErrorMessage(dict.validation.recoveryCodeFormat);
      return;
    }
    if (newPassword.trim().length < 8) {
      setErrorMessage(dict.validation.passwordMin8);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage(dict.validation.passwordMismatch);
      return;
    }

    setSubmitting(true);
    try {
      await citizenApi.confirmRecovery(
        {
          identifier: identifier.trim(),
          recoveryToken,
          recoveryCode: recoveryCode.trim(),
          newPassword,
        },
        createIdempotencyKey('recovery-confirm')
      );
      setStep('COMPLETED');
    } catch (err) {
      if (
        err instanceof ApiClientError &&
        (err.shape.code === 'NOT_FOUND' ||
          err.shape.code === 'UNAUTHORIZED' ||
          err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED')
      ) {
        setErrorMessage(dict.auth.recoveryNeutralError);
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
            {dict.auth.recoveryTitle}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {dict.auth.recoveryIdentifierSubtitle}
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

          {step === 'COMPLETED' ? (
            <Stack spacing={2.5}>
              <SuccessState
                title={dict.auth.recoveryCompletedTitle}
                description={dict.auth.recoveryCompletedBody}
              />
              <Button component={RouterLink} to="/auth/login" variant="contained" size="large">
                {dict.nav.signIn}
              </Button>
            </Stack>
          ) : step === 'CONFIRM' ? (
            <Box component="form" onSubmit={handleConfirmSubmit} noValidate>
              <Stack spacing={2.25}>
                <Alert severity="info">
                  <Typography variant="body2">{dict.auth.recoveryNeutralNotice}</Typography>
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.75, fontWeight: 600 }}>
                    {dict.auth.recoveryExpiresIn}: {formatCountdown(secondsLeft)}
                  </Typography>
                </Alert>

                {appConfig.useDevSandbox && devOtpHint && (
                  <Alert severity="info">
                    Dev Sandbox Recovery Code: <strong>{devOtpHint}</strong>
                  </Alert>
                )}

                {errorMessage && <Alert severity="error">{errorMessage}</Alert>}

                <TextField
                  id="recovery-code"
                  label={dict.auth.recoveryCodeLabel}
                  required
                  value={recoveryCode}
                  slotProps={{ htmlInput: { maxLength: 6, inputMode: 'numeric' } }}
                  onChange={(e) => setRecoveryCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <TextField
                  id="recovery-new-password"
                  label={dict.auth.newPasswordLabel}
                  type="password"
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <TextField
                  id="recovery-confirm-password"
                  label={dict.auth.confirmPasswordLabel}
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />

                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  disabled={submitting || apiMisconfigured}
                >
                  {submitting ? dict.common.loading : dict.auth.recoveryConfirmBtn}
                </Button>

                <Button
                  type="button"
                  variant="outlined"
                  disabled={submitting || resendCooldown > 0 || apiMisconfigured}
                  onClick={handleResendChallenge}
                >
                  {resendCooldown > 0
                    ? `${dict.auth.resendOtpWait} ${resendCooldown}s`
                    : dict.auth.recoveryResendBtn}
                </Button>

                <Button
                  type="button"
                  variant="text"
                  onClick={() => {
                    setStep('REQUEST');
                    setErrorMessage(null);
                    setRecoveryCode('');
                  }}
                >
                  {dict.common.back}
                </Button>
              </Stack>
            </Box>
          ) : (
            <Box component="form" onSubmit={handleRequestSubmit} noValidate>
              <Stack spacing={2.25}>
                {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
                <TextField
                  id="recovery-email"
                  label={dict.auth.loginIdentifierLabel}
                  helperText={dict.auth.loginIdentifierHelper}
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                />
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  disabled={submitting || apiMisconfigured}
                >
                  {submitting ? dict.common.loading : dict.auth.recoveryBtn}
                </Button>
                <MuiLink component={RouterLink} to="/auth/login" variant="body2" underline="hover">
                  {dict.common.back} · {dict.nav.signIn}
                </MuiLink>
              </Stack>
            </Box>
          )}
        </CardContent>
      </Card>
    </Container>
  );
}
