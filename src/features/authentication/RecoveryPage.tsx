import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Link as MuiLink,
  Stack,
  Typography,
} from '@mui/material';
import {
  LockOutlined as LockOutlinedIcon,
  PersonOutlined as PersonOutlineIcon,
  PinOutlined as PinOutlinedIcon,
} from '@mui/icons-material';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { ApiClientError } from '../../api/client/httpClient';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { appConfig } from '../../app/configuration/env';
import { isValidLoginIdentifier } from '../../app/configuration/sessionRules';
import { AuthLayoutFrame } from '../../design-system/components/AuthLayoutFrame';
import { SuccessState } from '../../design-system/components/FeedbackStates';
import {
  CitizenNumericField,
  CitizenPasswordField,
  CitizenTextField,
} from '../../design-system/components/FormControls';
import { useLocalization } from '../../localization/i18n';
import { createIdempotencyKey } from '../../utilities/format';
import { AuthModalShell, type EmbeddedAuthProps } from './AuthModalShell';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function RecoveryPage({
  embeddedInModal = false,
  onBack,
  onClose,
  onSwitchMode,
}: EmbeddedAuthProps = {}) {
  const { dict } = useLocalization();
  const [searchParams] = useSearchParams();

  const urlErrorParam = (searchParams.get('error') ?? searchParams.get('status') ?? '').toLowerCase();
  const urlExpiredFlag = searchParams.get('expired') === '1' || urlErrorParam === 'expired';
  const urlInvalidFlag = urlErrorParam === 'invalid';
  const urlToken = searchParams.get('token')?.trim() ?? '';
  const urlIdentifier = searchParams.get('identifier')?.trim() ?? '';
  const urlExpiresAt = searchParams.get('expiresAt')?.trim() ?? '';
  const urlExpiresMs = urlExpiresAt ? Date.parse(urlExpiresAt) : Number.NaN;
  const urlTokenAlreadyExpired = Boolean(
    urlToken && !Number.isNaN(urlExpiresMs) && urlExpiresMs <= Date.now()
  );

  const initialStep: 'REQUEST' | 'CONFIRM' =
    urlToken && !urlExpiredFlag && !urlInvalidFlag && !urlTokenAlreadyExpired
      ? 'CONFIRM'
      : 'REQUEST';

  const [step, setStep] = useState<'REQUEST' | 'CONFIRM' | 'COMPLETED'>(initialStep);
  const [identifier, setIdentifier] = useState(urlIdentifier);
  const [recoveryToken, setRecoveryToken] = useState(initialStep === 'CONFIRM' ? urlToken : '');
  const [expiresAt, setExpiresAt] = useState(
    initialStep === 'CONFIRM'
      ? urlExpiresAt || new Date(Date.now() + 10 * 60 * 1000).toISOString()
      : ''
  );
  const [secondsLeft, setSecondsLeft] = useState(initialStep === 'CONFIRM' ? 600 : 0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>();
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    urlExpiredFlag || urlTokenAlreadyExpired
      ? dict.auth.recoveryLinkExpiredNotice
      : urlInvalidFlag
        ? dict.auth.recoveryNeutralError
        : null
  );

  const confirmIdempotencyRef = useRef<string | null>(null);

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

  const isChallengeExpired = step === 'CONFIRM' && Boolean(expiresAt) && secondsLeft <= 0;

  const requestChallenge = async (targetIdentifier: string) => {
    const res = await citizenApi.requestRecovery({ identifier: targetIdentifier });
    setRecoveryToken(res.recoveryToken);
    setExpiresAt(res.expiresAt);
    const initialRemaining = Math.max(0, Math.floor((Date.parse(res.expiresAt) - Date.now()) / 1000));
    setSecondsLeft(initialRemaining);
    setResendCooldown(res.cooldownSeconds || 30);
    setDevOtpHint(appConfig.useDevSandbox ? res.devRecoveryOtpHint : undefined);
    confirmIdempotencyRef.current = null;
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
      reportClientDiagnostic('RecoveryPage.handleRequestSubmit', err);
      if (
        err instanceof ApiClientError &&
        (err.shape.code === 'NOT_FOUND' ||
          err.shape.code === 'UNAUTHORIZED' ||
          err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED')
      ) {
        setErrorMessage(dict.auth.recoveryNeutralError);
      } else {
        setErrorMessage(formatUserFacingApiError(err, dict));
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
      reportClientDiagnostic('RecoveryPage.handleResendChallenge', err);
      if (
        err instanceof ApiClientError &&
        (err.shape.code === 'NOT_FOUND' ||
          err.shape.code === 'UNAUTHORIZED' ||
          err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED')
      ) {
        setErrorMessage(dict.auth.recoveryNeutralError);
      } else {
        setErrorMessage(formatUserFacingApiError(err, dict));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (isChallengeExpired) {
      setErrorMessage(dict.auth.recoveryExpiredWarning);
      return;
    }
    if (!isValidLoginIdentifier(identifier)) {
      setErrorMessage(dict.validation.loginIdentifier);
      return;
    }
    if (!/^\d{6}$/.test(recoveryCode.trim())) {
      setErrorMessage(dict.validation.recoveryCodeFormat);
      return;
    }
    if (newPassword.length < 8) {
      setErrorMessage(dict.validation.passwordMin8);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage(dict.validation.passwordMismatch);
      return;
    }

    if (!confirmIdempotencyRef.current) {
      confirmIdempotencyRef.current = createIdempotencyKey('recovery-confirm');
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
        confirmIdempotencyRef.current
      );
      confirmIdempotencyRef.current = null;
      setStep('COMPLETED');
    } catch (err) {
      reportClientDiagnostic('RecoveryPage.handleConfirmSubmit', err);
      if (
        err instanceof ApiClientError &&
        (err.shape.code === 'NOT_FOUND' ||
          err.shape.code === 'UNAUTHORIZED' ||
          err.shape.code === 'RECOVERY_INVALID_OR_EXPIRED')
      ) {
        setErrorMessage(dict.auth.recoveryNeutralError);
      } else {
        setErrorMessage(formatUserFacingApiError(err, dict));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const requestFormId = 'owbd-recovery-request-form';
  const confirmFormId = 'owbd-recovery-confirm-form';
  const labelPlacement = embeddedInModal ? 'top' : 'floating';

  const content = (
    <>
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
          {!embeddedInModal && (
            <Button component={RouterLink} to="/auth/login" variant="contained" size="large" fullWidth>
              {dict.nav.signIn}
            </Button>
          )}
        </Stack>
      ) : step === 'CONFIRM' ? (
        <Box component="form" id={confirmFormId} onSubmit={handleConfirmSubmit} noValidate>
          <Stack spacing={2.25}>
            {isChallengeExpired ? (
              <Alert severity="warning">{dict.auth.recoveryExpiredWarning}</Alert>
            ) : (
              <Alert severity="info">
                <Typography variant="body2">{dict.auth.recoveryNeutralNotice}</Typography>
                <Typography variant="body2" sx={{ mt: 0.75, fontWeight: 600 }}>
                  {dict.auth.recoveryExpiresIn}: {formatCountdown(secondsLeft)}
                </Typography>
              </Alert>
            )}

            {appConfig.useDevSandbox && devOtpHint && !isChallengeExpired && (
              <Alert severity="info">
                Dev Sandbox Recovery Code: <strong>{devOtpHint}</strong>
              </Alert>
            )}

            {errorMessage && <Alert severity="error">{errorMessage}</Alert>}

            {!identifier && (
              <CitizenTextField
                id="recovery-confirm-identifier"
                label={dict.auth.loginIdentifierLabel}
                labelPlacement={labelPlacement}
                startIcon={embeddedInModal ? <PersonOutlineIcon fontSize="small" /> : undefined}
                placeholder={embeddedInModal ? dict.auth.loginIdentifierPlaceholder : undefined}
                required
                value={identifier}
                onValueChange={(val) => {
                  setIdentifier(val);
                  confirmIdempotencyRef.current = null;
                }}
              />
            )}

            <CitizenNumericField
              id="recovery-code"
              label={dict.auth.recoveryCodeLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <PinOutlinedIcon fontSize="small" /> : undefined}
              required
              digitsOnly
              maxLength={6}
              value={recoveryCode}
              onValueChange={(val) => {
                setRecoveryCode(val);
                confirmIdempotencyRef.current = null;
              }}
            />
            <CitizenPasswordField
              id="recovery-new-password"
              label={dict.auth.newPasswordLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <LockOutlinedIcon fontSize="small" /> : undefined}
              placeholder={embeddedInModal ? dict.auth.passwordPlaceholder : undefined}
              autoComplete="new-password"
              required
              value={newPassword}
              showPasswordLabel={dict.auth.showPassword}
              hidePasswordLabel={dict.auth.hidePassword}
              onValueChange={(val) => {
                setNewPassword(val);
                confirmIdempotencyRef.current = null;
              }}
            />
            <CitizenPasswordField
              id="recovery-confirm-password"
              label={dict.auth.confirmPasswordLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <LockOutlinedIcon fontSize="small" /> : undefined}
              placeholder={embeddedInModal ? dict.auth.passwordPlaceholder : undefined}
              autoComplete="new-password"
              required
              value={confirmPassword}
              showPasswordLabel={dict.auth.showPassword}
              hidePasswordLabel={dict.auth.hidePassword}
              onValueChange={(val) => {
                setConfirmPassword(val);
                confirmIdempotencyRef.current = null;
              }}
            />

            {!embeddedInModal && (
              <Button
                type="submit"
                variant="contained"
                size="large"
                fullWidth
                disabled={submitting || apiMisconfigured || isChallengeExpired}
              >
                {submitting ? dict.common.loading : dict.auth.recoveryConfirmBtn}
              </Button>
            )}

            <Button
              type="button"
              variant="outlined"
              fullWidth
              disabled={submitting || (resendCooldown > 0 && !isChallengeExpired) || apiMisconfigured}
              onClick={handleResendChallenge}
            >
              {resendCooldown > 0 && !isChallengeExpired
                ? `${dict.auth.resendOtpWait} ${resendCooldown}s`
                : dict.auth.recoveryResendBtn}
            </Button>

            {!embeddedInModal && (
              <Button
                type="button"
                variant="text"
                fullWidth
                onClick={() => {
                  setStep('REQUEST');
                  setErrorMessage(null);
                  setRecoveryCode('');
                  confirmIdempotencyRef.current = null;
                }}
              >
                {dict.common.back}
              </Button>
            )}
          </Stack>
        </Box>
      ) : (
        <Box component="form" id={requestFormId} onSubmit={handleRequestSubmit} noValidate>
          <Stack spacing={2.25}>
            {embeddedInModal && (
              <Typography variant="body2" color="text.secondary">
                {dict.auth.recoveryIdentifierSubtitle}
              </Typography>
            )}
            {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
            <CitizenTextField
              id="recovery-email"
              label={dict.auth.loginIdentifierLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <PersonOutlineIcon fontSize="small" /> : undefined}
              placeholder={embeddedInModal ? dict.auth.loginIdentifierPlaceholder : undefined}
              helperText={dict.auth.loginIdentifierHelper}
              type="text"
              autoComplete="username"
              required
              value={identifier}
              onValueChange={setIdentifier}
            />
            {!embeddedInModal && (
              <Button
                type="submit"
                variant="contained"
                size="large"
                fullWidth
                disabled={submitting || apiMisconfigured}
              >
                {submitting ? dict.common.loading : dict.auth.recoveryBtn}
              </Button>
            )}
            <Box>
              {embeddedInModal && onSwitchMode ? (
                <MuiLink
                  component="button"
                  type="button"
                  onClick={() => onSwitchMode('login')}
                  variant="body2"
                  underline="hover"
                  sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 40, fontWeight: 600 }}
                >
                  {dict.common.back} · {dict.nav.signIn}
                </MuiLink>
              ) : (
                <MuiLink
                  component={RouterLink}
                  to="/auth/login"
                  variant="body2"
                  underline="hover"
                  sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}
                >
                  {dict.common.back} · {dict.nav.signIn}
                </MuiLink>
              )}
            </Box>
          </Stack>
        </Box>
      )}
    </>
  );

  if (embeddedInModal) {
    const modalFormId =
      step === 'REQUEST' ? requestFormId : step === 'CONFIRM' ? confirmFormId : undefined;
    const modalSubmitLabel =
      step === 'COMPLETED'
        ? dict.nav.signIn
        : submitting
          ? dict.common.loading
          : step === 'CONFIRM'
            ? dict.auth.recoveryConfirmBtn
            : dict.auth.recoveryBtn;
    const modalSubmitDisabled =
      step === 'COMPLETED'
        ? false
        : submitting || apiMisconfigured || (step === 'CONFIRM' && isChallengeExpired);
    const modalSubmitReady =
      step === 'COMPLETED'
        ? true
        : step === 'CONFIRM'
          ? Boolean(
              /^\d{6}$/.test(recoveryCode.trim()) &&
                newPassword.length >= 8 &&
                newPassword === confirmPassword &&
                !isChallengeExpired
            )
          : Boolean(identifier.trim());

    const handleModalBack = () => {
      if (step === 'CONFIRM') {
        setStep('REQUEST');
        setErrorMessage(null);
        setRecoveryCode('');
        confirmIdempotencyRef.current = null;
        return;
      }
      if (step === 'COMPLETED') {
        onSwitchMode?.('login');
        return;
      }
      onBack?.();
    };

    return (
      <AuthModalShell
        title={dict.auth.recoveryTitle}
        titleId="owbd-auth-modal-title"
        formId={modalFormId}
        submitLabel={modalSubmitLabel}
        submitDisabled={modalSubmitDisabled}
        submitReady={modalSubmitReady}
        onSubmitClick={step === 'COMPLETED' ? () => onSwitchMode?.('login') : undefined}
        onBack={handleModalBack}
        onClose={onClose}
      >
        {content}
      </AuthModalShell>
    );
  }

  return (
    <AuthLayoutFrame title={dict.auth.recoveryTitle} subtitle={dict.auth.recoveryIdentifierSubtitle}>
      {content}
    </AuthLayoutFrame>
  );
}
