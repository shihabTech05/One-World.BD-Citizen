import React, { useState } from 'react';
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
  PinOutlined as PinOutlinedIcon,
  PublicOutlined as PublicOutlinedIcon,
} from '@mui/icons-material';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { ApiClientError } from '../../api/client/httpClient';
import {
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
  resolvePostAuthDestination,
} from '../../app/configuration/sessionRules';
import { useAuth } from '../../app/providers/AuthProvider';
import { AuthLayoutFrame } from '../../design-system/components/AuthLayoutFrame';
import {
  CitizenIdentifierField,
  CitizenNumericField,
  CitizenPasswordField,
  type IdentifierSuggestionOption,
} from '../../design-system/components/FormControls';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { AuthModalShell, type EmbeddedAuthProps } from './AuthModalShell';
import {
  buildLoginSuggestions,
  loadRecentLoginIdentifiers,
  removeRecentLoginIdentifier,
  saveRecentLoginIdentifier,
  type LoginIdentifierSuggestion,
} from './loginSuggestions';

declare const __OWBD_DEV_SESSION_BRIDGE__: boolean | undefined;
const SHOW_DEV_SANDBOX_HELPERS =
  (typeof __OWBD_DEV_SESSION_BRIDGE__ === 'undefined' || __OWBD_DEV_SESSION_BRIDGE__) &&
  appConfig.useDevSandbox;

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

  const [loginMode, setLoginMode] = useState<'code' | 'managed'>(() =>
    initialIdentifier ? 'managed' : 'code'
  );
  const [simulationCode, setSimulationCode] = useState('');
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [verificationRequiredError, setVerificationRequiredError] = useState(false);
  const [recentIdentifiers, setRecentIdentifiers] = useState<string[]>(() =>
    loadRecentLoginIdentifiers()
  );

  const lastAppliedInitialRef = React.useRef<string>(initialIdentifier);

  React.useEffect(() => {
    if (initialIdentifier && initialIdentifier !== lastAppliedInitialRef.current) {
      lastAppliedInitialRef.current = initialIdentifier;
      setLoginMode('managed');
      setIdentifier(initialIdentifier);
    }
  }, [initialIdentifier]);

  React.useEffect(() => {
    return () => {
      setSimulationCode('');
      setPassword('');
    };
  }, []);

  const sandboxSuggestions = React.useMemo<readonly LoginIdentifierSuggestion[]>(() => {
    if (!SHOW_DEV_SANDBOX_HELPERS) return [];
    return [
      {
        value: 'ariful.islam@example.test',
        label: dict.auth.useIndividualDev,
        group: 'sandbox',
        devPassword: 'dev-synthetic-pass',
      },
      {
        value: 'OWBD-CIT-10421',
        label: dict.auth.useIndividualRefDev,
        group: 'sandbox',
        devPassword: 'dev-synthetic-pass',
      },
    ];
  }, [dict.auth.useIndividualDev, dict.auth.useIndividualRefDev]);

  const identifierSuggestions = React.useMemo<IdentifierSuggestionOption[]>(() => {
    const merged = buildLoginSuggestions(recentIdentifiers, sandboxSuggestions);
    return merged.map((item) => ({
      value: item.value,
      label: item.label ?? (item.group === 'sandbox' ? dict.auth.sandboxAccountsLabel : dict.auth.recentAccountsLabel),
      removable: item.group === 'recent',
    }));
  }, [recentIdentifiers, sandboxSuggestions, dict.auth.recentAccountsLabel, dict.auth.sandboxAccountsLabel]);

  const handleSelectIdentifierSuggestion = (option: IdentifierSuggestionOption) => {
    setErrorMessage(null);
    setVerificationRequiredError(false);
    setFieldErrors((prev) => ({ ...prev, identifier: '', email: '' }));
    if (SHOW_DEV_SANDBOX_HELPERS) {
      const matched = sandboxSuggestions.find(
        (item) => item.value.toLowerCase() === option.value.toLowerCase()
      );
      if (matched?.devPassword) {
        setPassword(matched.devPassword);
        setFieldErrors((prev) => ({ ...prev, password: '' }));
      }
    }
  };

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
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

    if (loginMode === 'code') {
      if (!isValidSimulationLoginCode(simulationCode)) {
        setFieldErrors({ loginCode: dict.validation.simulationCodeFormat });
        setErrorMessage(dict.validation.simulationCodeFormat);
        return;
      }

      setSubmitting(true);
      try {
        const session = await citizenApi.loginWithSimulationCode({
          loginCode: simulationCode.trim(),
        });
        setAuthenticatedSession(session);
        setSimulationCode('');
        setPassword('');
        (onAuthSuccessClose ?? onClose)?.();
        const requestedFrom = (location.state as { from?: string } | null)?.from;
        navigate(resolvePostAuthDestination(session.user, requestedFrom ?? '/portal/profile'), {
          replace: true,
        });
      } catch (err) {
        reportClientDiagnostic('LoginPage.handleSimulationCodeSubmit', err);
        if (err instanceof ApiClientError) {
          if (
            err.shape.code === 'UNAUTHORIZED' ||
            err.shape.code === 'UNAUTHENTICATED' ||
            err.shape.code === 'FORBIDDEN' ||
            err.shape.code === 'NOT_FOUND'
          ) {
            setErrorMessage(dict.auth.simulationCodeNeutralError);
          } else {
            if (err.shape.fieldErrors) {
              setFieldErrors(err.shape.fieldErrors);
            }
            setErrorMessage(formatUserFacingApiError(err, dict));
          }
        } else {
          setErrorMessage(dict.auth.simulationCodeNeutralError);
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!isValidLoginIdentifier(identifier)) {
      setFieldErrors({ identifier: dict.validation.loginIdentifier });
      setErrorMessage(dict.validation.loginIdentifier);
      return;
    }
    if (password.trim().length < 6) {
      setFieldErrors({ password: dict.validation.passwordMin });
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
      setPassword('');
      setSimulationCode('');
      setRecentIdentifiers(saveRecentLoginIdentifier(identifier.trim()));
      (onAuthSuccessClose ?? onClose)?.();
      const requestedFrom = (location.state as { from?: string } | null)?.from;
      navigate(resolvePostAuthDestination(session.user, requestedFrom), { replace: true });
    } catch (err) {
      reportClientDiagnostic('LoginPage.handleSubmit', err);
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
  const isSubmitReady =
    loginMode === 'code'
      ? isValidSimulationLoginCode(simulationCode)
      : Boolean(identifier.trim() && password.trim().length >= 6);

  const handleModeSwitch = (nextMode: 'code' | 'managed') => {
    if (nextMode === loginMode) return;
    setLoginMode(nextMode);
    setSimulationCode('');
    setPassword('');
    setErrorMessage(null);
    setFieldErrors({});
    setVerificationRequiredError(false);
  };

  const modeSwitcherBlock = (
    <Box
      role="tablist"
      aria-label={dict.auth.loginTitle}
      sx={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: 1,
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
        aria-selected={loginMode === 'code'}
        variant={loginMode === 'code' ? 'contained' : 'text'}
        size="small"
        onClick={() => handleModeSwitch('code')}
        sx={{ minHeight: 38, fontWeight: 600 }}
      >
        {dict.auth.simulationCodeModeLabel}
      </Button>
      <Button
        type="button"
        role="tab"
        aria-selected={loginMode === 'managed'}
        variant={loginMode === 'managed' ? 'contained' : 'text'}
        size="small"
        onClick={() => handleModeSwitch('managed')}
        sx={{ minHeight: 38, fontWeight: 600 }}
      >
        {dict.auth.managedLoginModeLabel}
      </Button>
    </Box>
  );

  const sampleCodeButtons = SHOW_DEV_SANDBOX_HELPERS ? (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {(['111111', '222222', '333333'] as const).map((sampleCode) => (
        <Button
          key={sampleCode}
          type="button"
          variant={simulationCode === sampleCode ? 'contained' : 'outlined'}
          size="small"
          onClick={() => {
            setSimulationCode(sampleCode);
            setErrorMessage(null);
            setFieldErrors((prev) => ({ ...prev, loginCode: '' }));
          }}
          sx={{
            minHeight: 36,
            fontFamily: DESIGN_TOKENS.typography.monoFont,
            fontWeight: 600,
          }}
        >
          {sampleCode}
        </Button>
      ))}
    </Stack>
  ) : null;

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
        <Alert severity="error" sx={{ mb: 2.5 }}>
          <Typography variant="subtitle2">{dict.auth.apiConfigErrorTitle}</Typography>
          <Typography variant="body2">
            {appConfig.configurationStatus === 'INVALID_API_URL'
              ? dict.auth.apiConfigInvalidBody
              : dict.auth.apiConfigMissingBody}
          </Typography>
        </Alert>
      )}

      {showLogoutRevocationWarning && !errorMessage && (
        <Alert severity="warning" sx={{ mb: 2.5 }}>
          {dict.auth.logoutRevocationWarning}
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

  const devHelpersBlock = SHOW_DEV_SANDBOX_HELPERS ? (
    <Box
      sx={{
        mt: 2.5,
        p: 2,
        borderRadius: `${DESIGN_TOKENS.radius.lg}px`,
        backgroundColor: DESIGN_TOKENS.colors.canvas,
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
        {dict.auth.devAccountsHeading}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {dict.auth.devAccountsHint}
      </Typography>
      <Stack spacing={1}>
        <Button
          type="button"
          variant="outlined"
          size="small"
          fullWidth
          onClick={() => {
            setIdentifier('ariful.islam@example.test');
            setPassword('dev-synthetic-pass');
            setErrorMessage(null);
            setFieldErrors({});
            setVerificationRequiredError(false);
          }}
        >
          {dict.auth.useIndividualDev}
        </Button>
        <Button
          type="button"
          variant="outlined"
          size="small"
          fullWidth
          onClick={() => {
            setIdentifier('OWBD-CIT-10421');
            setPassword('dev-synthetic-pass');
            setErrorMessage(null);
            setFieldErrors({});
            setVerificationRequiredError(false);
          }}
        >
          {dict.auth.useIndividualRefDev}
        </Button>
      </Stack>
    </Box>
  ) : null;

  if (embeddedInModal) {
    return (
      <AuthModalShell
        title={dict.auth.loginTitle}
        titleId="owbd-auth-modal-title"
        formId={formId}
        submitLabel={submitting ? dict.common.loading : dict.nav.signIn}
        submitDisabled={submitting || apiMisconfigured}
        submitReady={isSubmitReady}
        onBack={onBack}
        onClose={onClose}
      >
        {noticesBlock}
        {modeSwitcherBlock}

        <Box component="form" id={formId} onSubmit={handleSubmit} noValidate>
          {loginMode === 'code' ? (
            <Stack spacing={2}>
              {SHOW_DEV_SANDBOX_HELPERS && (
                <Alert severity="info" sx={{ py: 0.75 }}>
                  {dict.auth.simulationIsolationBanner}
                </Alert>
              )}
              <CitizenNumericField
                id="login-simulation-code"
                label={dict.auth.simulationCodeLabel}
                labelPlacement="top"
                startIcon={<PinOutlinedIcon fontSize="small" />}
                placeholder={dict.auth.simulationCodePlaceholder}
                helperText={dict.auth.simulationCodeHelper}
                errorText={fieldErrors.loginCode}
                digitsOnly
                maxLength={6}
                required
                value={simulationCode}
                onValueChange={(nextVal) => {
                  setSimulationCode(nextVal);
                  setErrorMessage(null);
                  setFieldErrors((prev) => ({ ...prev, loginCode: '' }));
                }}
              />
              {sampleCodeButtons}
            </Stack>
          ) : (
            <Stack spacing={2.5}>
              <CitizenIdentifierField
                id="login-email"
                label={dict.auth.loginIdentifierLabel}
                labelPlacement="top"
                startIcon={<PersonOutlineIcon fontSize="small" />}
                placeholder={dict.auth.loginIdentifierPlaceholder}
                errorText={fieldErrors.identifier || fieldErrors.email}
                autoComplete="username"
                required
                value={identifier}
                suggestions={identifierSuggestions}
                removeSuggestionLabel={dict.auth.removeSuggestionLabel}
                onSelectSuggestion={handleSelectIdentifierSuggestion}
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
                labelPlacement="top"
                startIcon={<LockOutlinedIcon fontSize="small" />}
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
            </Stack>
          )}
        </Box>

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
          sx={{
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
          }}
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

        {loginMode === 'managed' && devHelpersBlock}
      </AuthModalShell>
    );
  }

  return (
    <AuthLayoutFrame title={dict.auth.loginTitle} subtitle={dict.auth.loginSubtitle}>
      {noticesBlock}
      {modeSwitcherBlock}

      <Box component="form" id={formId} onSubmit={handleSubmit} noValidate>
        <Stack spacing={2.5}>
          {loginMode === 'code' ? (
            <>
              {SHOW_DEV_SANDBOX_HELPERS && (
                <Alert severity="info">{dict.auth.simulationIsolationBanner}</Alert>
              )}
              <CitizenNumericField
                id="login-simulation-code"
                label={dict.auth.simulationCodeLabel}
                placeholder={dict.auth.simulationCodePlaceholder}
                helperText={dict.auth.simulationCodeHelper}
                errorText={fieldErrors.loginCode}
                digitsOnly
                maxLength={6}
                required
                value={simulationCode}
                onValueChange={(nextVal) => {
                  setSimulationCode(nextVal);
                  setErrorMessage(null);
                  setFieldErrors((prev) => ({ ...prev, loginCode: '' }));
                }}
              />
              {sampleCodeButtons}
            </>
          ) : (
            <>
              <CitizenIdentifierField
                id="login-email"
                label={dict.auth.loginIdentifierLabel}
                helperText={dict.auth.loginIdentifierHelper}
                errorText={fieldErrors.identifier || fieldErrors.email}
                autoComplete="username"
                required
                value={identifier}
                suggestions={identifierSuggestions}
                removeSuggestionLabel={dict.auth.removeSuggestionLabel}
                onSelectSuggestion={handleSelectIdentifierSuggestion}
                onRemoveSuggestion={handleRemoveRecentIdentifier}
                onValueChange={(nextVal) => {
                  setIdentifier(nextVal);
                  setErrorMessage(null);
                  setFieldErrors((prev) => ({ ...prev, identifier: '', email: '' }));
                }}
              />
              <CitizenPasswordField
                id="login-password"
                label={dict.auth.passwordLabel}
                autoComplete="current-password"
                required
                value={password}
                errorText={fieldErrors.password}
                showPasswordLabel={dict.auth.showPassword}
                hidePasswordLabel={dict.auth.hidePassword}
                onValueChange={(nextVal) => {
                  setPassword(nextVal);
                  setFieldErrors((prev) => ({ ...prev, password: '' }));
                }}
              />
            </>
          )}
          <Button
            type="submit"
            variant="contained"
            size="large"
            fullWidth
            disabled={submitting || apiMisconfigured}
          >
            {submitting ? dict.common.loading : dict.nav.signIn}
          </Button>
        </Stack>
      </Box>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, mt: 2 }}
      >
        <MuiLink
          component={RouterLink}
          to="/auth/recovery"
          variant="body2"
          underline="hover"
          sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}
        >
          {dict.auth.forgotPasswordLink}
        </MuiLink>
        <MuiLink
          component={RouterLink}
          to="/auth/activate"
          variant="body2"
          underline="hover"
          sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}
        >
          {dict.auth.claimLink}
        </MuiLink>
      </Stack>

      {loginMode === 'managed' && devHelpersBlock}
    </AuthLayoutFrame>
  );
}
