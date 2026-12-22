import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Collapse,
  Divider,
  Link as MuiLink,
  Stack,
  Typography,
} from '@mui/material';
import {
  BadgeOutlined as BadgeOutlinedIcon,
  EmailOutlined as EmailOutlinedIcon,
  KeyOutlined as KeyOutlinedIcon,
  PersonOutlined as PersonOutlineIcon,
  PinOutlined as PinOutlinedIcon,
} from '@mui/icons-material';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { ApiClientError } from '../../api/client/httpClient';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { appConfig } from '../../app/configuration/env';
import { isValidClaimOrClientReference } from '../../app/configuration/sessionRules';
import { useAuth } from '../../app/providers/AuthProvider';
import { AuthLayoutFrame } from '../../design-system/components/AuthLayoutFrame';
import {
  CitizenNumericField,
  CitizenTextField,
} from '../../design-system/components/FormControls';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { createIdempotencyKey } from '../../utilities/format';
import { isValidEmail, isValidPassport } from '../../utilities/validation';
import { AuthModalShell, type EmbeddedAuthProps } from './AuthModalShell';
import { parseActivateDeepLinkParams } from './authModalState';

export function ActivateClaimPage({
  embeddedInModal = false,
  onBack,
  onClose,
  onAuthSuccessClose,
  onSwitchMode,
}: EmbeddedAuthProps = {}) {
  const { dict } = useLocalization();
  const formId = 'owbd-claim-activation-form';
  const { session, setAuthenticatedSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const urlParams = parseActivateDeepLinkParams(location.search, appConfig.useDevSandbox);

  const [claimCode, setClaimCode] = useState(urlParams.claimCode);
  const [passportNumber, setPassportNumber] = useState(urlParams.passport);
  const [email, setEmail] = useState(urlParams.email);
  const [otpCode, setOtpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    urlParams.expired
      ? dict.auth.activateExpiredNotice
      : urlParams.invalid
        ? dict.auth.activateInvalidNotice
        : null
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // A18 Public Claim Activation Recovery state
  const [recoveryOpen, setRecoveryOpen] = useState(urlParams.expired);
  const [recoveryClientRef, setRecoveryClientRef] = useState(
    appConfig.useDevSandbox ? urlParams.claimCode : ''
  );
  const [recoveryPassport, setRecoveryPassport] = useState(urlParams.passport);
  const [recoverySubmitting, setRecoverySubmitting] = useState(false);
  const [recoveryCooldown, setRecoveryCooldown] = useState(0);
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  const claimIdempotencyRef = useRef<string | null>(null);
  const claimRecoveryIdempotencyRef = useRef<string | null>(null);

  const apiMisconfigured =
    !appConfig.useDevSandbox && appConfig.configurationStatus !== 'CONFIGURED_REMOTE';

  const lastAppliedSearchRef = useRef<string>(location.search);

  useEffect(() => {
    if (lastAppliedSearchRef.current === location.search) return;
    lastAppliedSearchRef.current = location.search;
    const parsed = parseActivateDeepLinkParams(location.search, appConfig.useDevSandbox);
    if (parsed.claimCode) {
      setClaimCode(parsed.claimCode);
      if (appConfig.useDevSandbox) {
        setRecoveryClientRef(parsed.claimCode);
      }
    }
    if (appConfig.useDevSandbox && parsed.passport) {
      setPassportNumber(parsed.passport);
      setRecoveryPassport(parsed.passport);
    }
    if (appConfig.useDevSandbox && parsed.email) {
      setEmail(parsed.email);
    }
    if (parsed.expired) {
      setErrorMessage(dict.auth.activateExpiredNotice);
      setRecoveryOpen(true);
    } else if (parsed.invalid) {
      setErrorMessage(dict.auth.activateInvalidNotice);
    }
  }, [
    location.search,
    dict.auth.activateExpiredNotice,
    dict.auth.activateInvalidNotice,
  ]);

  useEffect(() => {
    if (recoveryCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setRecoveryCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recoveryCooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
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

    if (!appConfig.useDevSandbox && !session?.accessToken) {
      setErrorMessage(dict.auth.claimSignInRequiredNotice);
      return;
    }

    const nextFieldErrors: Record<string, string> = {};
    const trimmedClaim = claimCode.trim();
    if (!trimmedClaim) {
      nextFieldErrors.claimCode = dict.validation.required;
    } else if (appConfig.useDevSandbox && !isValidClaimOrClientReference(trimmedClaim)) {
      nextFieldErrors.claimCode = dict.validation.loginIdentifier;
    } else if (!appConfig.useDevSandbox && (/\s/.test(trimmedClaim) || trimmedClaim.length > 4096)) {
      nextFieldErrors.claimCode = dict.validation.required;
    }

    if (appConfig.useDevSandbox) {
      if (!passportNumber.trim()) {
        nextFieldErrors.passportNumber = dict.validation.required;
      } else if (!isValidPassport(passportNumber)) {
        nextFieldErrors.passportNumber = dict.validation.passportFormat;
      }
      if (!email.trim()) { nextFieldErrors.email = dict.validation.required; } else if (!isValidEmail(email)) {
        nextFieldErrors.email = dict.validation.emailFormat;
      }
      if (!/^\d{6}$/.test(otpCode.trim())) {
        nextFieldErrors.otpCode = dict.validation.otpFormat;
      }
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setErrorMessage(Object.values(nextFieldErrors)[0]);
      return;
    }

    if (!claimIdempotencyRef.current) {
      claimIdempotencyRef.current = createIdempotencyKey('claim');
    }

    setSubmitting(true);
    try {
      const result = await citizenApi.claimAndActivateCitizen(
        appConfig.useDevSandbox
          ? {
              token: trimmedClaim,
              claimCode: trimmedClaim,
              passportNumber: passportNumber.trim().toUpperCase(),
              email: email.trim(),
              otpCode: otpCode.trim(),
            }
          : {
              token: trimmedClaim,
            },
        claimIdempotencyRef.current,
        { accessToken: session?.accessToken }
      );
      claimIdempotencyRef.current = null;
      if (result.session) {
        setAuthenticatedSession(result.session);
      } else if (result.accountView && session) {
        setAuthenticatedSession({
          ...session,
          user: {
            ...session.user,
            accountActivated: true,
            accountStatus: 'ACTIVE',
            accessScope: 'ACTIVATED',
            allowedActions: result.accountView.allowedActions,
          },
        });
      }
      (onAuthSuccessClose ?? onClose)?.();
      if (result.claimedApplicationId) {
        navigate(`/portal/applications/${result.claimedApplicationId}`, { replace: true });
      } else {
        navigate('/portal/individual', { replace: true });
      }
    } catch (err) {
      reportClientDiagnostic('ActivateClaimPage.handleSubmit', err);
      if (err instanceof ApiClientError && err.shape.fieldErrors) {
        const mappedErrors = { ...err.shape.fieldErrors };
        if (mappedErrors.token && !mappedErrors.claimCode) {
          mappedErrors.claimCode = mappedErrors.token;
        }
        setFieldErrors(mappedErrors);
      }
      setErrorMessage(formatUserFacingApiError(err, dict));
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recoverySubmitting || recoveryCooldown > 0) return;
    setRecoveryMessage(null);
    setRecoveryError(null);

    if (apiMisconfigured) {
      setRecoveryError(
        appConfig.configurationStatus === 'INVALID_API_URL'
          ? dict.auth.apiConfigInvalidBody
          : dict.auth.apiConfigMissingBody
      );
      return;
    }

    if (!recoveryClientRef.trim()) {
      setRecoveryError(dict.validation.required);
      return;
    }
    if (!isValidClaimOrClientReference(recoveryClientRef)) {
      setRecoveryError(dict.validation.loginIdentifier);
      return;
    }
    if (appConfig.useDevSandbox && recoveryPassport.trim() && !isValidPassport(recoveryPassport)) {
      setRecoveryError(dict.validation.passportFormat);
      return;
    }

    if (!claimRecoveryIdempotencyRef.current) {
      claimRecoveryIdempotencyRef.current = createIdempotencyKey('claim-rec');
    }

    setRecoverySubmitting(true);
    try {
      const res = await citizenApi.recoverClaimActivation(
        {
          clientReference: recoveryClientRef.trim(),
          ...(appConfig.useDevSandbox && recoveryPassport.trim()
            ? { passportNumber: recoveryPassport.trim().toUpperCase() }
            : {}),
        },
        claimRecoveryIdempotencyRef.current
      );
      claimRecoveryIdempotencyRef.current = null;
      if (typeof res.cooldownSeconds === 'number' && res.cooldownSeconds > 0) {
        setRecoveryCooldown(res.cooldownSeconds);
      }
      setRecoveryMessage(dict.auth.claimRecoverySuccess);
    } catch (err) {
      reportClientDiagnostic('ActivateClaimPage.handleClaimRecovery', err);
      setRecoveryError(formatUserFacingApiError(err, dict));
    } finally {
      setRecoverySubmitting(false);
    }
  };

  const labelPlacement = embeddedInModal ? 'top' : 'floating';
  const showConnectedSignInPrompt =
    !appConfig.useDevSandbox && !apiMisconfigured && !session?.accessToken;

  const isSubmitReady = appConfig.useDevSandbox
    ? Boolean(
        claimCode.trim() &&
          passportNumber.trim() &&
          email.trim() &&
          /^\d{6}$/.test(otpCode.trim())
      )
    : Boolean(claimCode.trim() && session?.accessToken);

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

      {appConfig.useDevSandbox && (
        <Alert severity="info" sx={{ mb: 2.5 }}>
          {dict.auth.devClaimHint}
        </Alert>
      )}

      {showConnectedSignInPrompt && (
        <Alert
          severity="info"
          sx={{
            mb: 2.5,
            '& .MuiAlert-message': {
              minWidth: 0,
              width: '100%',
            },
          }}
        >
          <Typography variant="body2">{dict.auth.claimSignInRequiredNotice}</Typography>
          <Box sx={{ mt: 1 }}>
            {embeddedInModal && onSwitchMode ? (
              <Button
                type="button"
                variant="outlined"
                size="small"
                onClick={() => onSwitchMode('login')}
                sx={{
                  whiteSpace: 'normal',
                  textAlign: 'center',
                  lineHeight: 1.35,
                  maxWidth: '100%',
                  py: 0.75,
                }}
              >
                {dict.auth.claimSignInAction}
              </Button>
            ) : (
              <Button
                component={RouterLink}
                to="/auth/login"
                variant="outlined"
                size="small"
                sx={{
                  whiteSpace: 'normal',
                  textAlign: 'center',
                  lineHeight: 1.35,
                  maxWidth: '100%',
                  py: 0.75,
                }}
              >
                {dict.auth.claimSignInAction}
              </Button>
            )}
          </Box>
        </Alert>
      )}

      {errorMessage && (
        <Alert severity={urlParams.expired ? 'warning' : 'error'} sx={{ mb: 2.5 }}>
          {errorMessage}
        </Alert>
      )}

      <Box component="form" id={formId} onSubmit={handleSubmit} noValidate>
        <Stack spacing={2.25}>
          {appConfig.useDevSandbox ? (
            <>
              <CitizenTextField
                id="claim-code"
                label={dict.auth.claimCodeLabel}
                labelPlacement={labelPlacement}
                startIcon={embeddedInModal ? <KeyOutlinedIcon fontSize="small" /> : undefined}
                placeholder="CLM-YYYY-XXXX"
                required
                uppercase
                value={claimCode}
                errorText={fieldErrors.claimCode}
                onValueChange={(val) => {
                  setClaimCode(val);
                  setErrorMessage(null);
                  setFieldErrors((prev) => ({ ...prev, claimCode: '' }));
                  claimIdempotencyRef.current = null;
                }}
              />
              <CitizenTextField
                id="claim-passport"
                label={dict.auth.passportLabel}
                labelPlacement={labelPlacement}
                startIcon={embeddedInModal ? <BadgeOutlinedIcon fontSize="small" /> : undefined}
                placeholder="A00000000"
                required
                uppercase
                value={passportNumber}
                errorText={fieldErrors.passportNumber}
                onValueChange={(val) => {
                  setPassportNumber(val);
                  setErrorMessage(null);
                  setFieldErrors((prev) => ({ ...prev, passportNumber: '' }));
                  claimIdempotencyRef.current = null;
                }}
              />
              <CitizenTextField
                id="claim-email"
                label={dict.auth.emailLabel}
                labelPlacement={labelPlacement}
                startIcon={embeddedInModal ? <EmailOutlinedIcon fontSize="small" /> : undefined}
                type="email"
                required
                placeholder="name@example.com"
                value={email}
                errorText={fieldErrors.email}
                onValueChange={(val) => {
                  setEmail(val);
                  setErrorMessage(null);
                  setFieldErrors((prev) => ({ ...prev, email: '' }));
                  claimIdempotencyRef.current = null;
                }}
              />
              <CitizenNumericField
                id="claim-otp"
                label={dict.auth.otpLabel}
                labelPlacement={labelPlacement}
                startIcon={embeddedInModal ? <PinOutlinedIcon fontSize="small" /> : undefined}
                required
                digitsOnly
                maxLength={6}
                value={otpCode}
                errorText={fieldErrors.otpCode}
                onValueChange={(val) => {
                  setOtpCode(val);
                  setErrorMessage(null);
                  setFieldErrors((prev) => ({ ...prev, otpCode: '' }));
                  claimIdempotencyRef.current = null;
                }}
              />
            </>
          ) : (
            <CitizenTextField
              id="claim-code"
              label={dict.auth.activationTokenLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <KeyOutlinedIcon fontSize="small" /> : undefined}
              placeholder={dict.auth.activationTokenPlaceholder}
              helperText={dict.auth.activationTokenHelper}
              required
              uppercase={false}
              autoComplete="off"
              slotProps={{
                htmlInput: {
                  spellCheck: false,
                  autoCapitalize: 'none',
                },
              }}
              value={claimCode}
              errorText={fieldErrors.claimCode}
              onValueChange={(val) => {
                setClaimCode(val);
                setErrorMessage(null);
                setFieldErrors((prev) => ({ ...prev, claimCode: '' }));
                claimIdempotencyRef.current = null;
              }}
            />
          )}

          {!embeddedInModal && (
            <Button
              type="submit"
              variant="contained"
              size="large"
              fullWidth
              disabled={submitting || apiMisconfigured}
            >
              {submitting ? dict.common.loading : dict.auth.activateBtn}
            </Button>
          )}
        </Stack>
      </Box>

      <Divider sx={{ my: 2.5 }} />

      <Box>
        <Button
          type="button"
          variant="text"
          aria-expanded={recoveryOpen}
          aria-controls="claim-recovery-panel"
          onClick={() => setRecoveryOpen((prev) => !prev)}
          sx={{
            px: 1,
            fontWeight: 600,
            whiteSpace: 'normal',
            textAlign: 'left',
            justifyContent: 'flex-start',
          }}
        >
          {dict.auth.claimRecoveryToggle}
        </Button>

        <Collapse id="claim-recovery-panel" in={recoveryOpen}>
          <Box
            component="form"
            onSubmit={handleClaimRecovery}
            noValidate
            sx={{
              mt: 2,
              p: { xs: 2, sm: 2.5 },
              borderRadius: `${DESIGN_TOKENS.radius.lg}px`,
              border: '1px solid',
              borderColor: 'divider',
              backgroundColor: DESIGN_TOKENS.colors.canvas,
            }}
          >
            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
              {dict.auth.claimRecoveryHeading}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {dict.auth.claimRecoverySubtitle}
            </Typography>

            {recoveryMessage && (
              <Alert severity="success" sx={{ mb: 2 }}>
                {recoveryMessage}
              </Alert>
            )}
            {recoveryError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {recoveryError}
              </Alert>
            )}

            <Stack spacing={2}>
              <CitizenTextField
                id="claim-recovery-ref"
                label={dict.auth.claimRecoveryRefLabel}
                labelPlacement={labelPlacement}
                startIcon={embeddedInModal ? <PersonOutlineIcon fontSize="small" /> : undefined}
                placeholder="CLM-YYYY-XXXX"
                required
                uppercase
                value={recoveryClientRef}
                onValueChange={(val) => {
                  setRecoveryClientRef(val);
                  setRecoveryError(null);
                  claimRecoveryIdempotencyRef.current = null;
                }}
              />
              {appConfig.useDevSandbox && (
                <CitizenTextField
                  id="claim-recovery-passport"
                  label={`${dict.auth.passportLabel} (${dict.common.optional})`}
                  labelPlacement={labelPlacement}
                  startIcon={embeddedInModal ? <BadgeOutlinedIcon fontSize="small" /> : undefined}
                  placeholder="A00000000"
                  uppercase
                  value={recoveryPassport}
                  onValueChange={(val) => {
                    setRecoveryPassport(val);
                    setRecoveryError(null);
                    claimRecoveryIdempotencyRef.current = null;
                  }}
                />
              )}
              <Button
                type="submit"
                variant="outlined"
                fullWidth
                disabled={recoverySubmitting || recoveryCooldown > 0 || apiMisconfigured}
              >
                {recoveryCooldown > 0
                  ? `${dict.auth.resendOtpWait} ${recoveryCooldown}s`
                  : dict.auth.claimRecoveryBtn}
              </Button>
            </Stack>
          </Box>
        </Collapse>
      </Box>

      {(!embeddedInModal || (!onBack && !showConnectedSignInPrompt)) && (
        <Box sx={{ mt: 1.5 }}>
          {embeddedInModal && onSwitchMode ? (
            <MuiLink
              component="button"
              type="button"
              onClick={() => onSwitchMode('login')}
              variant="body2"
              underline="hover"
              sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontWeight: 600 }}
            >
              {dict.common.back} · {dict.nav.signIn}
            </MuiLink>
          ) : (
            <MuiLink
              component={RouterLink}
              to="/auth/login"
              variant="body2"
              underline="hover"
              sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontWeight: 600 }}
            >
              {dict.common.back} · {dict.nav.signIn}
            </MuiLink>
          )}
        </Box>
      )}
    </>
  );

  if (embeddedInModal) {
    return (
      <AuthModalShell
        title={dict.auth.activateTitle}
        titleId="owbd-auth-modal-title"
        formId={formId}
        submitLabel={submitting ? dict.common.loading : dict.auth.activateBtn}
        submitDisabled={submitting || apiMisconfigured}
        submitReady={isSubmitReady}
        onBack={onBack}
        onClose={onClose}
      >
        {content}
      </AuthModalShell>
    );
  }

  return (
    <AuthLayoutFrame title={dict.auth.activateTitle} subtitle={dict.auth.activateSubtitle}>
      {content}
    </AuthLayoutFrame>
  );
}
