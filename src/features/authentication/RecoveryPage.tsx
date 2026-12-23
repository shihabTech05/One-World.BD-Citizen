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
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { ApiClientError } from '../../api/client/httpClient';
import {
  extractApiRequestId,
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { appConfig } from '../../app/configuration/env';
import { isValidLoginIdentifier } from '../../app/configuration/sessionRules';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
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
import {
  formatRecoveryCountdown,
  parseRecoveryDeepLinkParams,
} from './authModalState';

export function RecoveryPage({
  embeddedInModal = false,
  onBack,
  onClose,
  onSwitchMode,
  initialIdentifier = '',
}: EmbeddedAuthProps = {}) {
  const { dict } = useLocalization();
  const location = useLocation();

  const urlParams = parseRecoveryDeepLinkParams(location.search);

  const [step, setStep] = useState<'REQUEST' | 'CONFIRM' | 'COMPLETED'>(urlParams.initialStep);
  const [identifier, setIdentifier] = useState(urlParams.identifier || initialIdentifier);
  const [recoveryToken, setRecoveryToken] = useState(urlParams.token);
  const [expiresAt, setExpiresAt] = useState(urlParams.expiresAt);
  const [secondsLeft, setSecondsLeft] = useState(urlParams.initialSecondsLeft);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>();
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(
    urlParams.expired
      ? dict.auth.recoveryLinkExpiredNotice
      : urlParams.invalid
        ? dict.auth.recoveryNeutralError
        : null
  );

  const confirmIdempotencyRef = useRef<string | null>(null);

  const apiMisconfigured =
    !appConfig.useDevSandbox && appConfig.configurationStatus !== 'CONFIGURED_REMOTE';
  const isSimulationFlow = appConfig.useDevSandbox || appConfig.simulationIntegrationMode;
  const [simRecoveryRequestId, setSimRecoveryRequestId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!isSimulationFlow || apiMisconfigured) return;
    let active = true;
    void citizenApi
      .simulationForgotPassword()
      .catch((err) => {
        if (!active) return;
        setSimRecoveryRequestId(extractApiRequestId(err));
      });
    return () => {
      active = false;
    };
  }, [isSimulationFlow, apiMisconfigured]);

  const lastAppliedSearchRef = useRef<string>(location.search);
  const [confirmNeedsIdentifier, setConfirmNeedsIdentifier] = useState<boolean>(
    () => !urlParams.identifier && !initialIdentifier
  );

  useEffect(() => {
    if (lastAppliedSearchRef.current === location.search) return;
    lastAppliedSearchRef.current = location.search;
    const parsed = parseRecoveryDeepLinkParams(location.search);
    if (parsed.initialStep === 'CONFIRM' && parsed.token) {
      setStep('CONFIRM');
      setRecoveryToken(parsed.token);
      setExpiresAt(parsed.expiresAt);
      setSecondsLeft(parsed.initialSecondsLeft);
      if (parsed.identifier) {
        setIdentifier(parsed.identifier);
        setConfirmNeedsIdentifier(false);
      } else {
        setConfirmNeedsIdentifier(!initialIdentifier);
      }
      setErrorMessage(null);
      setFieldErrors({});
      confirmIdempotencyRef.current = null;
    } else if (parsed.expired || parsed.invalid) {
      setStep('REQUEST');
      setRecoveryToken('');
      setExpiresAt('');
      setSecondsLeft(0);
      if (parsed.identifier) {
        setIdentifier(parsed.identifier);
        setConfirmNeedsIdentifier(false);
      }
      setErrorMessage(
        parsed.expired ? dict.auth.recoveryLinkExpiredNotice : dict.auth.recoveryNeutralError
      );
      setFieldErrors({});
    }
  }, [
    location.search,
    initialIdentifier,
    dict.auth.recoveryLinkExpiredNotice,
    dict.auth.recoveryNeutralError,
  ]);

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
    setFieldErrors({});
    setConfirmNeedsIdentifier(false);
    confirmIdempotencyRef.current = null;
    setStep('CONFIRM');
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    setFieldErrors({});

    if (apiMisconfigured) {
      setErrorMessage(
        appConfig.configurationStatus === 'INVALID_API_URL'
          ? dict.auth.apiConfigInvalidBody
          : dict.auth.apiConfigMissingBody
      );
      return;
    }

    if (!isValidLoginIdentifier(identifier)) {
      setFieldErrors({ identifier: dict.validation.loginIdentifier });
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
    if (submitting) return;
    setErrorMessage(null);
    setFieldErrors({});
    if (!isValidLoginIdentifier(identifier)) {
      setFieldErrors({ identifier: dict.validation.loginIdentifier });
      setErrorMessage(dict.validation.loginIdentifier);
      return;
    }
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
    if (submitting) return;
    setErrorMessage(null);
    setFieldErrors({});

    if (isChallengeExpired) {
      setErrorMessage(dict.auth.recoveryExpiredWarning);
      return;
    }
    if (!isValidLoginIdentifier(identifier)) {
      setFieldErrors({ identifier: dict.validation.loginIdentifier });
      setErrorMessage(dict.validation.loginIdentifier);
      return;
    }
    if (!/^\d{6}$/.test(recoveryCode.trim())) {
      setFieldErrors({ recoveryCode: dict.validation.recoveryCodeFormat });
      setErrorMessage(dict.validation.recoveryCodeFormat);
      return;
    }
    if (newPassword.length < 8) {
      setFieldErrors({ newPassword: dict.validation.passwordMin8 });
      setErrorMessage(dict.validation.passwordMin8);
      return;
    }
    if (newPassword !== confirmPassword) {
      setFieldErrors({ confirmPassword: dict.validation.passwordMismatch });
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
      setNewPassword('');
      setConfirmPassword('');
      setRecoveryCode('');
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

  const content = isSimulationFlow ? (
    <Stack spacing={2.5}>
      <Alert severity="info">
        <Typography variant="subtitle2" sx={{ mb: 0.4 }}>
          {dict.auth.recoveryUnavailableTitle}
        </Typography>
        <Typography variant="body2">{dict.auth.recoveryUnavailableBody}</Typography>
        {simRecoveryRequestId && (
          <Typography
            variant="caption"
            sx={{
              display: 'block',
              mt: 0.75,
              fontFamily: DESIGN_TOKENS.typography.monoFont,
              opacity: 0.85,
            }}
          >
            {dict.auth.supportReferenceLabel}: {simRecoveryRequestId}
          </Typography>
        )}
      </Alert>
      {!embeddedInModal && (
        <Button component={RouterLink} to="/auth/login" variant="contained" size="large" fullWidth>
          {dict.auth.backToLoginAction}
        </Button>
      )}
    </Stack>
  ) : (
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
                  {dict.auth.recoveryExpiresIn}: {formatRecoveryCountdown(secondsLeft)}
                </Typography>
              </Alert>
            )}

            {appConfig.useDevSandbox && devOtpHint && !isChallengeExpired && (
              <Alert severity="info">
                Dev Sandbox Recovery Code: <strong>{devOtpHint}</strong>
              </Alert>
            )}

            {errorMessage && <Alert severity="error">{errorMessage}</Alert>}

            {confirmNeedsIdentifier && (
              <CitizenTextField
                id="recovery-confirm-identifier"
                label={dict.auth.loginIdentifierLabel}
                labelPlacement={labelPlacement}
                startIcon={embeddedInModal ? <PersonOutlineIcon fontSize="small" /> : undefined}
                placeholder={embeddedInModal ? dict.auth.loginIdentifierPlaceholder : undefined}
                errorText={fieldErrors.identifier}
                required
                value={identifier}
                onValueChange={(val) => {
                  setIdentifier(val);
                  setErrorMessage(null);
                  setFieldErrors((prev) => ({ ...prev, identifier: '' }));
                  confirmIdempotencyRef.current = null;
                }}
              />
            )}

            <CitizenNumericField
              id="recovery-code"
              label={dict.auth.recoveryCodeLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <PinOutlinedIcon fontSize="small" /> : undefined}
              errorText={fieldErrors.recoveryCode}
              required
              digitsOnly
              maxLength={6}
              value={recoveryCode}
              onValueChange={(val) => {
                setRecoveryCode(val);
                setErrorMessage(null);
                setFieldErrors((prev) => ({ ...prev, recoveryCode: '' }));
                confirmIdempotencyRef.current = null;
              }}
            />
            <CitizenPasswordField
              id="recovery-new-password"
              label={dict.auth.newPasswordLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <LockOutlinedIcon fontSize="small" /> : undefined}
              placeholder={embeddedInModal ? dict.auth.passwordPlaceholder : undefined}
              errorText={fieldErrors.newPassword}
              autoComplete="new-password"
              required
              value={newPassword}
              showPasswordLabel={dict.auth.showPassword}
              hidePasswordLabel={dict.auth.hidePassword}
              onValueChange={(val) => {
                setNewPassword(val);
                setErrorMessage(null);
                setFieldErrors((prev) => ({ ...prev, newPassword: '' }));
                confirmIdempotencyRef.current = null;
              }}
            />
            <CitizenPasswordField
              id="recovery-confirm-password"
              label={dict.auth.confirmPasswordLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <LockOutlinedIcon fontSize="small" /> : undefined}
              placeholder={embeddedInModal ? dict.auth.passwordPlaceholder : undefined}
              errorText={fieldErrors.confirmPassword}
              autoComplete="new-password"
              required
              value={confirmPassword}
              showPasswordLabel={dict.auth.showPassword}
              hidePasswordLabel={dict.auth.hidePassword}
              onValueChange={(val) => {
                setConfirmPassword(val);
                setErrorMessage(null);
                setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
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
                  setFieldErrors({});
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
            <Alert severity="info">
              <Typography variant="subtitle2" sx={{ mb: 0.25 }}>
                {appConfig.useDevSandbox
                  ? dict.auth.simulationRecoveryTitle
                  : dict.auth.recoveryOfficeGuidanceTitle}
              </Typography>
              <Typography variant="body2">
                {appConfig.useDevSandbox
                  ? dict.auth.simulationRecoveryGuidance
                  : dict.auth.recoveryOfficeGuidanceBody}
              </Typography>
            </Alert>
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
              errorText={fieldErrors.identifier}
              type="text"
              autoComplete="username"
              required
              value={identifier}
              onValueChange={(val) => {
                setIdentifier(val);
                setErrorMessage(null);
                setFieldErrors((prev) => ({ ...prev, identifier: '' }));
              }}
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
            {(!embeddedInModal || !onBack) && (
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
            )}
          </Stack>
        </Box>
      )}
    </>
  );

  if (embeddedInModal) {
    if (isSimulationFlow) {
      return (
        <AuthModalShell
          title={dict.auth.recoveryUnavailableTitle}
          titleId="owbd-auth-modal-title"
          submitLabel={dict.auth.backToLoginAction}
          submitReady
          onSubmitClick={() => onSwitchMode?.('login')}
          onBack={() => (onSwitchMode ? onSwitchMode('login') : onBack?.())}
          onClose={onClose}
        >
          {content}
        </AuthModalShell>
      );
    }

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
        setFieldErrors({});
        setRecoveryCode('');
        confirmIdempotencyRef.current = null;
        return;
      }
      if (step === 'COMPLETED') {
        onSwitchMode?.('login', { initialIdentifier: identifier.trim() });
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
        onSubmitClick={
          step === 'COMPLETED'
            ? () => onSwitchMode?.('login', { initialIdentifier: identifier.trim() })
            : undefined
        }
        onBack={step === 'REQUEST' ? onBack : handleModalBack}
        onClose={onClose}
      >
        {content}
      </AuthModalShell>
    );
  }

  return (
    <AuthLayoutFrame
      title={isSimulationFlow ? dict.auth.recoveryUnavailableTitle : dict.auth.recoveryTitle}
      subtitle={
        isSimulationFlow
          ? dict.auth.recoveryUnavailableBody
          : dict.auth.recoveryIdentifierSubtitle
      }
    >
      {content}
    </AuthLayoutFrame>
  );
}
