import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  Link as MuiLink,
  Stack,
  Typography,
} from '@mui/material';
import {
  LockOutlined as LockOutlinedIcon,
  PersonOutlined as PersonOutlineIcon,
  PhoneOutlined as PhoneOutlinedIcon,
  PinOutlined as PinOutlinedIcon,
  PublicOutlined as PublicOutlinedIcon,
} from '@mui/icons-material';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { ApiClientError } from '../../api/client/httpClient';
import {
  extractApiRequestId,
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import { citizenApi } from '../../api/endpoints/citizenApi';
import {
  readSelectedDestinationCountry,
  resolveDestinationCountry,
} from '../../app/configuration/destinationCountry';
import { appConfig } from '../../app/configuration/env';
import {
  isValidLoginIdentifier,
  isValidSimulationLoginCode,
  normalizeBangladeshPhone,
  normalizeSimulationLoginCode,
  resolvePostAuthDestination,
  validateSimulationPasswordPolicy,
} from '../../app/configuration/sessionRules';
import { useAuth } from '../../app/providers/AuthProvider';
import { AuthLayoutFrame } from '../../design-system/components/AuthLayoutFrame';
import {
  CitizenIdentifierField,
  CitizenNumericField,
  CitizenPasswordField,
  CitizenTextField,
  type IdentifierSuggestionOption,
} from '../../design-system/components/FormControls';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { AuthModalShell, type EmbeddedAuthProps } from './AuthModalShell';
import { formatRecoveryCountdown } from './authModalState';
import {
  buildLoginSuggestions,
  loadRecentLoginIdentifiers,
  removeRecentLoginIdentifier,
  saveRecentLoginIdentifier,
} from './loginSuggestions';

type SimulationTabMode = 'firstTime' | 'returning';
type SimulationViewStep = 'credentials' | 'setPassword' | 'recoveryUnavailable';

interface SetupFlowState {
  readonly expiresAtMs: number;
  readonly caseId?: string;
}

function focusFieldById(fieldId: string): void {
  if (typeof document === 'undefined') return;
  window.requestAnimationFrame(() => {
    const el = document.getElementById(fieldId);
    if (el && typeof el.focus === 'function') {
      el.focus();
    }
  });
}

export function LoginPage({
  embeddedInModal = false,
  onBack,
  onClose,
  onAuthSuccessClose,
  onSwitchMode,
  initialIdentifier = '',
}: EmbeddedAuthProps = {}) {
  const { dict } = useLocalization();
  const {
    setAuthenticatedSession,
    sessionInvalidationReason,
    clearSessionInvalidationNotice,
    logoutRevocationFailed,
    clearLogoutWarning,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const isSimulationFlow = appConfig.useDevSandbox || appConfig.simulationIntegrationMode;

  // Candidate v50 simulation auth states
  const [simTab, setSimTab] = useState<SimulationTabMode>(() =>
    initialIdentifier ? 'returning' : 'firstTime'
  );
  const [simStep, setSimStep] = useState<SimulationViewStep>('credentials');
  const [simPhone, setSimPhone] = useState(() =>
    normalizeBangladeshPhone(initialIdentifier) ?? (initialIdentifier.startsWith('01') || initialIdentifier.startsWith('+880') ? initialIdentifier : '')
  );
  const [simCode, setSimCode] = useState('');
  const [simPassword, setSimPassword] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [setupFlow, setSetupFlow] = useState<SetupFlowState | null>(null);
  const [setupSecondsLeft, setSetupSecondsLeft] = useState(0);
  const [setupBusyCountdown, setSetupBusyCountdown] = useState(0);
  const [setupInterrupted, setSetupInterrupted] = useState(false);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [recoveryRequestId, setRecoveryRequestId] = useState<string | undefined>(undefined);
  const [errorRequestId, setErrorRequestId] = useState<string | undefined>(undefined);

  // Strict memory-only storage for opaque setupToken (never persisted to storage, URL, or logs)
  const setupTokenRef = useRef<string | null>(null);

  // Standard managed auth state (used only on certified-production non-simulation builds)
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [password, setPassword] = useState('');
  const [recentIdentifiers, setRecentIdentifiers] = useState<string[]>(() =>
    loadRecentLoginIdentifiers()
  );

  // Shared submission & error state
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [verificationRequiredError, setVerificationRequiredError] = useState(false);

  const lastAppliedInitialRef = useRef<string>(initialIdentifier);

  const clearSetupSecrets = () => {
    setupTokenRef.current = null;
    setSetupFlow(null);
    setSetupSecondsLeft(0);
    setSetupPassword('');
    setSetupConfirmPassword('');
    setSetupBusyCountdown(0);
    setSetupInterrupted(false);
  };

  useEffect(() => {
    if (initialIdentifier && initialIdentifier !== lastAppliedInitialRef.current) {
      lastAppliedInitialRef.current = initialIdentifier;
      setIdentifier(initialIdentifier);
      if (isSimulationFlow) {
        const normalized = normalizeBangladeshPhone(initialIdentifier);
        if (normalized) {
          setSimPhone(normalized);
          setSimTab('returning');
        }
      }
    }
  }, [initialIdentifier, isSimulationFlow]);

  // Scrub all secrets from memory on unmount
  useEffect(() => {
    return () => {
      setupTokenRef.current = null;
      setSimCode('');
      setSimPassword('');
      setSetupPassword('');
      setSetupConfirmPassword('');
      setPassword('');
    };
  }, []);

  // Countdown timer for active setupToken expiry (<= 10 minutes)
  useEffect(() => {
    if (simStep !== 'setPassword' || !setupFlow) return;
    const tick = () => {
      const remaining = Math.max(0, Math.floor((setupFlow.expiresAtMs - Date.now()) / 1000));
      setSetupSecondsLeft(remaining);
      if (remaining <= 0) {
        clearSetupSecrets();
        setSimStep('credentials');
        setSimTab('firstTime');
        setSimCode('');
        setErrorMessage(dict.auth.setPasswordExpiredNotice);
        setInfoNotice(null);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [simStep, setupFlow, dict.auth.setPasswordExpiredNotice]);

  // Countdown timer for 409 SETUP_BUSY delayed retry
  useEffect(() => {
    if (setupBusyCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setSetupBusyCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [setupBusyCountdown]);

  const identifierSuggestions = React.useMemo<IdentifierSuggestionOption[]>(() => {
    const merged = buildLoginSuggestions(recentIdentifiers, []);
    return merged.map((item) => ({
      value: item.value,
      label: item.label ?? dict.auth.recentAccountsLabel,
      removable: item.group === 'recent',
    }));
  }, [recentIdentifiers, dict.auth.recentAccountsLabel]);

  const handleRemoveRecentIdentifier = (target: string) => {
    setRecentIdentifiers(removeRecentLoginIdentifier(target));
  };

  const apiMisconfigured =
    !appConfig.useDevSandbox && appConfig.configurationStatus !== 'CONFIGURED_REMOTE';

  const queryParams = new URLSearchParams(location.search);
  const selectedDestination = resolveDestinationCountry(
    queryParams.get('country') ?? readSelectedDestinationCountry()
  );
  const searchReason = queryParams.get('reason')?.toUpperCase();
  const showLogoutRevocationWarning =
    logoutRevocationFailed || queryParams.get('logout')?.toLowerCase() === 'partial';
  const activeInvalidationReason =
    sessionInvalidationReason ??
    (searchReason === 'EXPIRED' || searchReason === 'REVOKED' ? searchReason : null);

  const handleSimTabSwitch = (nextTab: SimulationTabMode) => {
    if (nextTab === simTab && simStep === 'credentials') return;
    clearSetupSecrets();
    setSimStep('credentials');
    setSimTab(nextTab);
    setSimCode('');
    setSimPassword('');
    setErrorMessage(null);
    setErrorRequestId(undefined);
    setInfoNotice(null);
    setFieldErrors({});
    setVerificationRequiredError(false);
  };

  const handleReturnToLoginFromSubstep = (targetTab: SimulationTabMode = simTab) => {
    clearSetupSecrets();
    setSimStep('credentials');
    setSimTab(targetTab);
    setSimPassword('');
    setErrorMessage(null);
    setErrorRequestId(undefined);
    setInfoNotice(null);
    setFieldErrors({});
    setRecoveryRequestId(undefined);
  };

  const handleOpenSimulationForgotPassword = async () => {
    if (submitting) return;
    clearSetupSecrets();
    setErrorMessage(null);
    setErrorRequestId(undefined);
    setInfoNotice(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await citizenApi.simulationForgotPassword();
      setRecoveryRequestId(undefined);
      setSimStep('recoveryUnavailable');
    } catch (err) {
      reportClientDiagnostic('LoginPage.simulationForgotPassword', err);
      setRecoveryRequestId(extractApiRequestId(err));
      if (err instanceof ApiClientError && err.shape.code === 'RECOVERY_UNAVAILABLE') {
        setSimStep('recoveryUnavailable');
      } else {
        setErrorMessage(formatUserFacingApiError(err, dict));
        setErrorRequestId(extractApiRequestId(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    setErrorRequestId(undefined);
    setFieldErrors({});
    setVerificationRequiredError(false);
    clearSessionInvalidationNotice();
    clearLogoutWarning();

    if (apiMisconfigured) {
      setErrorMessage(
        appConfig.configurationStatus === 'INVALID_API_URL'
          ? dict.auth.apiConfigInvalidBody
          : dict.auth.apiConfigMissingBody
      );
      return;
    }

    if (isSimulationFlow) {
      // Step 1B: Set Password using in-memory setupToken
      if (simStep === 'setPassword') {
        const token = setupTokenRef.current;
        if (!token || (setupFlow && setupFlow.expiresAtMs <= Date.now())) {
          clearSetupSecrets();
          setSimStep('credentials');
          setSimTab('firstTime');
          setSimCode('');
          setErrorMessage(dict.auth.setPasswordExpiredNotice);
          return;
        }
        const policy = validateSimulationPasswordPolicy(setupPassword, setupConfirmPassword);
        if (!policy.valid) {
          if (policy.code === 'PASSWORD_MISMATCH') {
            setFieldErrors({ confirmPassword: dict.validation.passwordMismatch });
            setErrorMessage(dict.validation.passwordMismatch);
            focusFieldById('login-setup-confirm-password');
          } else {
            setFieldErrors({ password: dict.validation.simulationPasswordPolicy });
            setErrorMessage(dict.validation.simulationPasswordPolicy);
            focusFieldById('login-setup-password');
          }
          return;
        }

        setSubmitting(true);
        setInfoNotice(null);
        try {
          const { session } = await citizenApi.simulationSetPassword(
            {
              setupToken: token,
              password: setupPassword,
              confirmPassword: setupConfirmPassword,
            },
            {
              phone: normalizeBangladeshPhone(simPhone) ?? undefined,
              caseId: setupFlow?.caseId,
            }
          );
          clearSetupSecrets();
          setSimCode('');
          setSimPassword('');
          setAuthenticatedSession(session);
          (onAuthSuccessClose ?? onClose)?.();
          const requestedFrom = (location.state as { from?: string } | null)?.from;
          navigate(resolvePostAuthDestination(session.user, requestedFrom ?? '/portal/profile'), {
            replace: true,
          });
        } catch (err) {
          reportClientDiagnostic('LoginPage.simulationSetPassword', err);
          setErrorRequestId(extractApiRequestId(err));
          if (err instanceof ApiClientError) {
            if (err.shape.code === 'SETUP_BUSY') {
              const waitSec = Math.min(90, Math.max(3, err.shape.retryAfterSeconds ?? 5));
              setSetupBusyCountdown(waitSec);
              setErrorMessage(dict.auth.setupBusyNotice);
            } else if (err.shape.code === 'TEMPORARILY_UNAVAILABLE') {
              setSetupInterrupted(true);
              setErrorMessage(dict.auth.setupInterruptedNotice);
            } else if (err.shape.code === 'PASSWORD_MISMATCH') {
              setFieldErrors({ confirmPassword: dict.validation.passwordMismatch });
              setErrorMessage(dict.validation.passwordMismatch);
              focusFieldById('login-setup-confirm-password');
            } else if (err.shape.code === 'PASSWORD_POLICY') {
              setFieldErrors({ password: dict.validation.simulationPasswordPolicy });
              setErrorMessage(dict.validation.simulationPasswordPolicy);
              focusFieldById('login-setup-password');
            } else if (err.shape.code === 'UNAVAILABLE' && err.shape.statusCode === 401) {
              // Expired or invalid setupToken: return cleanly to phone/code step
              clearSetupSecrets();
              setSimStep('credentials');
              setSimTab('firstTime');
              setSimCode('');
              setErrorMessage(dict.auth.setPasswordExpiredNotice);
            } else {
              setErrorMessage(formatUserFacingApiError(err, dict));
            }
          } else {
            setErrorMessage(formatUserFacingApiError(err, dict));
          }
        } finally {
          setSubmitting(false);
        }
        return;
      }

      // Mode 1: First-time phone + 6-digit login code
      if (simTab === 'firstTime') {
        const normalizedPhone = normalizeBangladeshPhone(simPhone);
        const normalizedCode = normalizeSimulationLoginCode(simCode);
        const nextFieldErrors: Record<string, string> = {};
        if (!normalizedPhone) {
          nextFieldErrors.phone = dict.validation.phoneFormat;
        }
        if (!isValidSimulationLoginCode(normalizedCode)) {
          nextFieldErrors.code = dict.validation.simulationCodeFormat;
        }
        if (Object.keys(nextFieldErrors).length > 0) {
          setFieldErrors(nextFieldErrors);
          setErrorMessage(nextFieldErrors.phone ?? nextFieldErrors.code);
          focusFieldById(nextFieldErrors.phone ? 'login-sim-phone' : 'login-sim-code');
          return;
        }

        setSubmitting(true);
        setInfoNotice(null);
        try {
          const result = await citizenApi.simulationFirstTime({
            phone: normalizedPhone!,
            code: normalizedCode,
          });
          setSimPhone(normalizedPhone!);
          setSimCode('');

          if (result.next === 'CREATE_PASSWORD') {
            setupTokenRef.current = result.setupToken;
            const expiryMs =
              result.expiresAt && !Number.isNaN(Date.parse(result.expiresAt))
                ? Date.parse(result.expiresAt)
                : Date.now() + Math.min(600, result.expiresInSeconds ?? 600) * 1000;
            setSetupFlow({
              expiresAtMs: expiryMs,
              caseId: result.caseId,
            });
            setSetupSecondsLeft(Math.max(1, Math.floor((expiryMs - Date.now()) / 1000)));
            setSetupPassword('');
            setSetupConfirmPassword('');
            setSetupBusyCountdown(0);
            setSetupInterrupted(false);
            setSimStep('setPassword');
          } else {
            // Password already configured: switch cleanly to Returning applicant tab
            clearSetupSecrets();
            setSimTab('returning');
            setSimPassword('');
            setInfoNotice(dict.auth.alreadyConfiguredLoginNotice);
            focusFieldById('login-returning-password');
          }
        } catch (err) {
          reportClientDiagnostic('LoginPage.simulationFirstTime', err);
          setErrorRequestId(extractApiRequestId(err));
          if (err instanceof ApiClientError && err.shape.fieldErrors) {
            setFieldErrors(err.shape.fieldErrors);
          }
          setErrorMessage(formatUserFacingApiError(err, dict));
        } finally {
          setSubmitting(false);
        }
        return;
      }

      // Mode 2: Returning applicant phone + password
      const normalizedPhone = normalizeBangladeshPhone(simPhone);
      const nextFieldErrors: Record<string, string> = {};
      if (!normalizedPhone) {
        nextFieldErrors.phone = dict.validation.phoneFormat;
      }
      if (!simPassword.trim()) {
        nextFieldErrors.password = dict.validation.required;
      }
      if (Object.keys(nextFieldErrors).length > 0) {
        setFieldErrors(nextFieldErrors);
        setErrorMessage(nextFieldErrors.phone ?? nextFieldErrors.password);
        focusFieldById(nextFieldErrors.phone ? 'login-returning-phone' : 'login-returning-password');
        return;
      }

      setSubmitting(true);
      setInfoNotice(null);
      try {
        const { session } = await citizenApi.simulationLogin({
          phone: normalizedPhone!,
          password: simPassword,
        });
        setSimPassword('');
        setSimCode('');
        clearSetupSecrets();
        setAuthenticatedSession(session);
        (onAuthSuccessClose ?? onClose)?.();
        const requestedFrom = (location.state as { from?: string } | null)?.from;
        navigate(resolvePostAuthDestination(session.user, requestedFrom ?? '/portal/profile'), {
          replace: true,
        });
      } catch (err) {
        reportClientDiagnostic('LoginPage.simulationLogin', err);
        setErrorRequestId(extractApiRequestId(err));
        if (err instanceof ApiClientError && err.shape.fieldErrors) {
          setFieldErrors(err.shape.fieldErrors);
        }
        setErrorMessage(formatUserFacingApiError(err, dict));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Standard managed production auth path (when simulation flow is disabled)
    if (!isValidLoginIdentifier(identifier)) {
      setFieldErrors({ identifier: dict.validation.loginIdentifier });
      setErrorMessage(dict.validation.loginIdentifier);
      focusFieldById('login-email');
      return;
    }
    if (password.trim().length < 6) {
      setFieldErrors({ password: dict.validation.passwordMin });
      setErrorMessage(dict.validation.passwordMin);
      focusFieldById('login-password');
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
      setPassword('');
      setRecentIdentifiers(saveRecentLoginIdentifier(identifier.trim()));
      (onAuthSuccessClose ?? onClose)?.();
      const requestedFrom = (location.state as { from?: string } | null)?.from;
      navigate(resolvePostAuthDestination(session.user, requestedFrom), { replace: true });
    } catch (err) {
      reportClientDiagnostic('LoginPage.handleSubmit', err);
      setErrorRequestId(extractApiRequestId(err));
      if (err instanceof ApiClientError) {
        if (err.shape.fieldErrors) {
          setFieldErrors(err.shape.fieldErrors);
        }
        if (err.shape.code === 'CONTACT_VERIFICATION_REQUIRED') {
          setVerificationRequiredError(true);
          setErrorMessage(dict.auth.verificationRequiredNotice);
        } else {
          setErrorMessage(formatUserFacingApiError(err, dict));
        }
      } else {
        setErrorMessage(formatUserFacingApiError(err, dict));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const formId = 'owbd-login-form';
  const setupPolicyCheck = validateSimulationPasswordPolicy(setupPassword, setupConfirmPassword);

  const isSubmitReady = isSimulationFlow
    ? simStep === 'setPassword'
      ? setupPolicyCheck.valid && setupBusyCountdown === 0
      : simStep === 'recoveryUnavailable'
        ? true
        : simTab === 'firstTime'
          ? Boolean(normalizeBangladeshPhone(simPhone) && isValidSimulationLoginCode(simCode))
          : Boolean(normalizeBangladeshPhone(simPhone) && simPassword.trim().length > 0)
    : Boolean(identifier.trim() && password.trim().length >= 6);

  const modalTitle = isSimulationFlow
    ? simStep === 'setPassword'
      ? dict.auth.setPasswordTitle
      : simStep === 'recoveryUnavailable'
        ? dict.auth.recoveryUnavailableTitle
        : dict.auth.loginTitle
    : dict.auth.loginTitle;

  const submitLabel = submitting
    ? dict.common.loading
    : isSimulationFlow
      ? simStep === 'setPassword'
        ? setupBusyCountdown > 0
          ? `${dict.auth.setupBusyRetryAction} (${setupBusyCountdown}s)`
          : dict.auth.setPasswordAction
        : simStep === 'recoveryUnavailable'
          ? dict.auth.backToLoginAction
          : simTab === 'firstTime'
            ? dict.auth.continueAction
            : dict.nav.signIn
      : dict.nav.signIn;

  const destinationBadge = (
    <Box
      sx={{
        mb: 2,
        px: 1.5,
        py: 1,
        borderRadius: `${DESIGN_TOKENS.radius.md}px`,
        border: '1px solid',
        borderColor: DESIGN_TOKENS.colors.border,
        backgroundColor: DESIGN_TOKENS.colors.surfaceSubtle,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
        <PublicOutlinedIcon
          sx={{ fontSize: 18, color: DESIGN_TOKENS.colors.brandPrimary, flexShrink: 0 }}
          aria-hidden="true"
        />
        <Typography variant="body2" sx={{ color: DESIGN_TOKENS.colors.inkSecondary, fontWeight: 500 }}>
          {dict.common.destination}
        </Typography>
      </Stack>
      <Typography variant="body2" sx={{ color: DESIGN_TOKENS.colors.inkPrimary, fontWeight: 700, whiteSpace: 'nowrap' }}>
        {selectedDestination === 'RS' ? dict.common.serbiaRs : selectedDestination}
      </Typography>
    </Box>
  );

  const noticesBlock = (
    <>
      {destinationBadge}

      {apiMisconfigured && (
        <Alert severity="error" sx={{ mb: 2 }}>
          <Typography variant="subtitle2">{dict.auth.apiConfigErrorTitle}</Typography>
          <Typography variant="body2">
            {appConfig.configurationStatus === 'INVALID_API_URL'
              ? dict.auth.apiConfigInvalidBody
              : dict.auth.apiConfigMissingBody}
          </Typography>
        </Alert>
      )}

      {showLogoutRevocationWarning && !errorMessage && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {dict.auth.logoutRevocationWarning}
        </Alert>
      )}

      {activeInvalidationReason && !errorMessage && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {activeInvalidationReason === 'REVOKED'
            ? dict.auth.sessionRevokedNotice
            : dict.auth.sessionExpiredNotice}
        </Alert>
      )}

      {infoNotice && !errorMessage && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {infoNotice}
        </Alert>
      )}

      {errorMessage && (
        <Alert severity={setupBusyCountdown > 0 ? 'warning' : 'error'} sx={{ mb: 2 }}>
          <Box>{errorMessage}</Box>
          {errorRequestId && (
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                mt: 0.5,
                fontFamily: DESIGN_TOKENS.typography.monoFont,
                opacity: 0.85,
              }}
            >
              {dict.auth.supportReferenceLabel}: {errorRequestId}
            </Typography>
          )}
          {verificationRequiredError && (
            <Stack direction="row" spacing={2} useFlexGap sx={{ mt: 1, flexWrap: 'wrap' }}>
              {embeddedInModal && onSwitchMode ? (
                <MuiLink
                  component="button"
                  type="button"
                  onClick={() => onSwitchMode('activate')}
                  underline="hover"
                  sx={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', minHeight: 40 }}
                >
                  {dict.auth.claimLink}
                </MuiLink>
              ) : (
                <MuiLink
                  component={RouterLink}
                  to="/auth/activate"
                  underline="hover"
                  sx={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', minHeight: 44 }}
                >
                  {dict.auth.claimLink}
                </MuiLink>
              )}
            </Stack>
          )}
        </Alert>
      )}
    </>
  );

  const simulationModeTabs =
    isSimulationFlow && simStep === 'credentials' ? (
      <Box
        role="tablist"
        aria-label={dict.auth.loginTitle}
        sx={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 0.75,
          mb: 2,
          p: 0.5,
          borderRadius: `${DESIGN_TOKENS.radius.md}px`,
          backgroundColor: DESIGN_TOKENS.colors.surfaceSubtle,
          border: '1px solid',
          borderColor: DESIGN_TOKENS.colors.border,
        }}
      >
        <Button
          type="button"
          role="tab"
          aria-selected={simTab === 'firstTime'}
          variant={simTab === 'firstTime' ? 'contained' : 'text'}
          size="small"
          onClick={() => handleSimTabSwitch('firstTime')}
          sx={{ minHeight: 38, fontWeight: 600, px: 1 }}
        >
          {dict.auth.firstTimeTabLabel}
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={simTab === 'returning'}
          variant={simTab === 'returning' ? 'contained' : 'text'}
          size="small"
          onClick={() => handleSimTabSwitch('returning')}
          sx={{ minHeight: 38, fontWeight: 600, px: 1 }}
        >
          {dict.auth.returningTabLabel}
        </Button>
      </Box>
    ) : null;

  const labelPlacement = embeddedInModal ? 'top' : 'floating';

  const formContent = isSimulationFlow ? (
    simStep === 'recoveryUnavailable' ? (
      <Stack spacing={2}>
        <Alert severity="info">
          <Typography variant="subtitle2" sx={{ mb: 0.4 }}>
            {dict.auth.recoveryUnavailableTitle}
          </Typography>
          <Typography variant="body2">{dict.auth.recoveryUnavailableBody}</Typography>
          {recoveryRequestId && (
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                mt: 0.75,
                fontFamily: DESIGN_TOKENS.typography.monoFont,
                opacity: 0.85,
              }}
            >
              {dict.auth.supportReferenceLabel}: {recoveryRequestId}
            </Typography>
          )}
        </Alert>
        {!embeddedInModal && (
          <Button
            type="button"
            variant="contained"
            size="large"
            fullWidth
            onClick={() => handleReturnToLoginFromSubstep('returning')}
          >
            {dict.auth.backToLoginAction}
          </Button>
        )}
      </Stack>
    ) : simStep === 'setPassword' ? (
      <Box component="form" id={formId} onSubmit={handleSubmit} noValidate>
        <Stack spacing={2}>
          <Alert severity={setupInterrupted ? 'warning' : 'info'} sx={{ py: 0.75 }}>
            <Typography variant="body2">
              {setupInterrupted ? dict.auth.setupInterruptedNotice : dict.auth.setPasswordPolicyHint}
            </Typography>
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                mt: 0.5,
                fontWeight: 700,
                fontFamily: DESIGN_TOKENS.typography.monoFont,
              }}
            >
              {dict.auth.setPasswordExpiresIn}: {formatRecoveryCountdown(setupSecondsLeft)}
            </Typography>
          </Alert>
          <CitizenPasswordField
            id="login-setup-password"
            label={dict.auth.newPasswordLabel}
            labelPlacement={labelPlacement}
            startIcon={embeddedInModal ? <LockOutlinedIcon fontSize="small" /> : undefined}
            placeholder={dict.auth.passwordPlaceholder}
            autoComplete="new-password"
            required
            value={setupPassword}
            errorText={fieldErrors.password}
            showPasswordLabel={dict.auth.showPassword}
            hidePasswordLabel={dict.auth.hidePassword}
            onValueChange={(nextVal) => {
              setSetupPassword(nextVal);
              setErrorMessage(null);
              setErrorRequestId(undefined);
              setFieldErrors((prev) => ({ ...prev, password: '' }));
            }}
          />
          <CitizenPasswordField
            id="login-setup-confirm-password"
            label={dict.auth.confirmPasswordLabel}
            labelPlacement={labelPlacement}
            startIcon={embeddedInModal ? <LockOutlinedIcon fontSize="small" /> : undefined}
            placeholder={dict.auth.passwordPlaceholder}
            autoComplete="new-password"
            required
            value={setupConfirmPassword}
            errorText={fieldErrors.confirmPassword}
            showPasswordLabel={dict.auth.showPassword}
            hidePasswordLabel={dict.auth.hidePassword}
            onValueChange={(nextVal) => {
              setSetupConfirmPassword(nextVal);
              setErrorMessage(null);
              setErrorRequestId(undefined);
              setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
            }}
          />
          {!embeddedInModal && (
            <Stack spacing={1.25}>
              <Button
                type="submit"
                variant="contained"
                size="large"
                fullWidth
                disabled={submitting || apiMisconfigured || setupBusyCountdown > 0}
              >
                {submitLabel}
              </Button>
              <Button
                type="button"
                variant="text"
                size="medium"
                fullWidth
                onClick={() => handleReturnToLoginFromSubstep('firstTime')}
              >
                {dict.auth.backToLoginAction}
              </Button>
            </Stack>
          )}
        </Stack>
      </Box>
    ) : (
      <Box component="form" id={formId} onSubmit={handleSubmit} noValidate>
        {simTab === 'firstTime' ? (
          <Stack spacing={2}>
            <CitizenTextField
              id="login-sim-phone"
              label={dict.auth.phoneNumberLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <PhoneOutlinedIcon fontSize="small" /> : undefined}
              placeholder={dict.auth.phoneNumberPlaceholder}
              errorText={fieldErrors.phone}
              type="tel"
              autoComplete="tel"
              required
              value={simPhone}
              onValueChange={(nextVal) => {
                setSimPhone(nextVal);
                setErrorMessage(null);
                setErrorRequestId(undefined);
                setInfoNotice(null);
                setFieldErrors((prev) => ({ ...prev, phone: '' }));
              }}
            />
            <CitizenNumericField
              id="login-sim-code"
              label={dict.auth.simulationCodeLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <PinOutlinedIcon fontSize="small" /> : undefined}
              placeholder={dict.auth.simulationCodePlaceholder}
              helperText={dict.auth.firstTimeCodeHelper}
              errorText={fieldErrors.code}
              maxLength={6}
              required
              value={simCode}
              onValueChange={(nextVal) => {
                // Allow both ASCII and Bengali digits up to 6 chars
                const cleaned = nextVal.replace(/[^0-9০-৯]/g, '').slice(0, 6);
                setSimCode(cleaned);
                setErrorMessage(null);
                setErrorRequestId(undefined);
                setInfoNotice(null);
                setFieldErrors((prev) => ({ ...prev, code: '' }));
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
                {submitLabel}
              </Button>
            )}
          </Stack>
        ) : (
          <Stack spacing={2}>
            <CitizenTextField
              id="login-returning-phone"
              label={dict.auth.phoneNumberLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <PhoneOutlinedIcon fontSize="small" /> : undefined}
              placeholder={dict.auth.phoneNumberPlaceholder}
              errorText={fieldErrors.phone}
              type="tel"
              autoComplete="tel"
              required
              value={simPhone}
              onValueChange={(nextVal) => {
                setSimPhone(nextVal);
                setErrorMessage(null);
                setErrorRequestId(undefined);
                setFieldErrors((prev) => ({ ...prev, phone: '' }));
              }}
            />
            <CitizenPasswordField
              id="login-returning-password"
              label={dict.auth.passwordLabel}
              labelPlacement={labelPlacement}
              startIcon={embeddedInModal ? <LockOutlinedIcon fontSize="small" /> : undefined}
              placeholder={dict.auth.passwordPlaceholder}
              autoComplete="current-password"
              required
              value={simPassword}
              errorText={fieldErrors.password}
              showPasswordLabel={dict.auth.showPassword}
              hidePasswordLabel={dict.auth.hidePassword}
              onValueChange={(nextVal) => {
                setSimPassword(nextVal);
                setErrorMessage(null);
                setErrorRequestId(undefined);
                setFieldErrors((prev) => ({ ...prev, password: '' }));
              }}
            />
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: '-6px !important' }}>
              <MuiLink
                component="button"
                type="button"
                onClick={handleOpenSimulationForgotPassword}
                disabled={submitting}
                underline="hover"
                sx={{
                  fontSize: '0.875rem',
                  fontWeight: 600,
                  color: DESIGN_TOKENS.colors.brandPrimary,
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: 36,
                }}
              >
                {dict.auth.forgotPasswordLink}
              </MuiLink>
            </Box>
            {!embeddedInModal && (
              <Button
                type="submit"
                variant="contained"
                size="large"
                fullWidth
                disabled={submitting || apiMisconfigured}
              >
                {submitLabel}
              </Button>
            )}
          </Stack>
        )}
      </Box>
    )
  ) : (
    <Box component="form" id={formId} onSubmit={handleSubmit} noValidate>
      <Stack spacing={2.25}>
        <CitizenIdentifierField
          id="login-email"
          label={dict.auth.loginIdentifierLabel}
          labelPlacement={labelPlacement}
          startIcon={embeddedInModal ? <PersonOutlineIcon fontSize="small" /> : undefined}
          placeholder={dict.auth.loginIdentifierPlaceholder}
          errorText={fieldErrors.identifier || fieldErrors.email}
          autoComplete="username"
          required
          value={identifier}
          suggestions={identifierSuggestions}
          removeSuggestionLabel={dict.auth.removeSuggestionLabel}
          onSelectSuggestion={() => {
            setErrorMessage(null);
            setVerificationRequiredError(false);
            setFieldErrors((prev) => ({ ...prev, identifier: '', email: '' }));
          }}
          onRemoveSuggestion={handleRemoveRecentIdentifier}
          onValueChange={(nextVal) => {
            setIdentifier(nextVal);
            setErrorMessage(null);
            setVerificationRequiredError(false);
            setFieldErrors((prev) => ({ ...prev, identifier: '', email: '' }));
          }}
        />
        <CitizenPasswordField
          id="login-password"
          label={dict.auth.passwordLabel}
          labelPlacement={labelPlacement}
          startIcon={embeddedInModal ? <LockOutlinedIcon fontSize="small" /> : undefined}
          placeholder={dict.auth.passwordPlaceholder}
          autoComplete="current-password"
          required
          value={password}
          errorText={fieldErrors.password}
          showPasswordLabel={dict.auth.showPassword}
          hidePasswordLabel={dict.auth.hidePassword}
          onValueChange={(nextVal) => {
            setPassword(nextVal);
            setErrorMessage(null);
            setFieldErrors((prev) => ({ ...prev, password: '' }));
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
            {submitLabel}
          </Button>
        )}
      </Stack>
    </Box>
  );

  const handleModalBack = () => {
    if (isSimulationFlow && simStep !== 'credentials') {
      handleReturnToLoginFromSubstep(simStep === 'recoveryUnavailable' ? 'returning' : 'firstTime');
      return;
    }
    clearSetupSecrets();
    onBack?.();
  };

  const handleModalClose = () => {
    clearSetupSecrets();
    onClose?.();
  };

  if (embeddedInModal) {
    return (
      <AuthModalShell
        title={modalTitle}
        titleId="owbd-auth-modal-title"
        formId={simStep === 'recoveryUnavailable' ? undefined : formId}
        submitLabel={submitLabel}
        submitDisabled={
          submitting ||
          apiMisconfigured ||
          (isSimulationFlow && simStep === 'setPassword' && setupBusyCountdown > 0)
        }
        submitReady={isSubmitReady}
        onSubmitClick={
          isSimulationFlow && simStep === 'recoveryUnavailable'
            ? () => handleReturnToLoginFromSubstep('returning')
            : undefined
        }
        onBack={isSimulationFlow && simStep !== 'credentials' ? handleModalBack : onBack}
        onClose={handleModalClose}
      >
        {noticesBlock}
        {simulationModeTabs}
        {formContent}

        {!isSimulationFlow && (
          <>
            <Stack
              direction="row"
              spacing={1.5}
              sx={{
                mt: 2.5,
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
              }}
            >
              <Typography variant="body2" sx={{ color: DESIGN_TOKENS.colors.inkPrimary, fontSize: '0.9375rem' }}>
                {dict.auth.forgotDetailsPrompt}
              </Typography>
              <MuiLink
                component="button"
                type="button"
                onClick={() => onSwitchMode?.('recovery')}
                underline="hover"
                sx={{
                  fontSize: '0.9375rem',
                  fontWeight: 600,
                  color: DESIGN_TOKENS.colors.brandPrimary,
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: 40,
                }}
              >
                {dict.auth.recoverAccountAction}
              </MuiLink>
            </Stack>

            <Divider sx={{ my: 2 }} />

            <Stack
              direction="row"
              spacing={1.5}
              useFlexGap
              sx={{ alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}
            >
              <MuiLink
                component="button"
                type="button"
                onClick={() => onSwitchMode?.('activate')}
                variant="body2"
                underline="hover"
                sx={{
                  fontWeight: 600,
                  color: DESIGN_TOKENS.colors.brandPrimary,
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: 40,
                }}
              >
                {dict.auth.claimLink}
              </MuiLink>
            </Stack>
          </>
        )}
      </AuthModalShell>
    );
  }

  return (
    <AuthLayoutFrame
      title={modalTitle}
      subtitle={
        isSimulationFlow && simStep === 'setPassword'
          ? dict.auth.setPasswordSubtitle
          : dict.auth.loginSubtitle
      }
    >
      {noticesBlock}
      {simulationModeTabs}
      {formContent}

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        sx={{
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
          mt: 2.25,
        }}
      >
        <MuiLink
          component={RouterLink}
          to="/"
          variant="body2"
          underline="hover"
          sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 40, fontWeight: 600 }}
        >
          {dict.auth.backToHomeAction}
        </MuiLink>
        {!isSimulationFlow && (
          <Stack direction="row" spacing={2}>
            <MuiLink
              component={RouterLink}
              to="/auth/recovery"
              variant="body2"
              underline="hover"
              sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 40 }}
            >
              {dict.auth.forgotPasswordLink}
            </MuiLink>
            <MuiLink
              component={RouterLink}
              to="/auth/activate"
              variant="body2"
              underline="hover"
              sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 40 }}
            >
              {dict.auth.claimLink}
            </MuiLink>
          </Stack>
        )}
      </Stack>
    </AuthLayoutFrame>
  );
}
