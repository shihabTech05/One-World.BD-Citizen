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
} from '@mui/icons-material';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { ApiClientError } from '../../api/client/httpClient';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { appConfig } from '../../app/configuration/env';
import {
  isValidLoginIdentifier,
  resolvePostAuthDestination,
} from '../../app/configuration/sessionRules';
import { useAuth } from '../../app/providers/AuthProvider';
import { AuthLayoutFrame } from '../../design-system/components/AuthLayoutFrame';
import {
  CitizenPasswordField,
  CitizenTextField,
} from '../../design-system/components/FormControls';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { isValidEmail } from '../../utilities/validation';
import { AuthModalShell, type EmbeddedAuthProps } from './AuthModalShell';

declare const __OWBD_DEV_SESSION_BRIDGE__: boolean | undefined;
const SHOW_DEV_SANDBOX_HELPERS =
  (typeof __OWBD_DEV_SESSION_BRIDGE__ === 'undefined' || __OWBD_DEV_SESSION_BRIDGE__) &&
  appConfig.useDevSandbox;

export function LoginPage({
  embeddedInModal = false,
  onBack,
  onClose,
  onSwitchMode,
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

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [verificationRequiredError, setVerificationRequiredError] = useState(false);

  const apiMisconfigured =
    !appConfig.useDevSandbox && appConfig.configurationStatus !== 'CONFIGURED_REMOTE';

  const queryParams = new URLSearchParams(location.search);
  const searchReason = queryParams.get('reason')?.toUpperCase();
  const showLogoutRevocationWarning =
    logoutRevocationFailed || queryParams.get('logout')?.toLowerCase() === 'partial';
  const activeInvalidationReason =
    sessionInvalidationReason ??
    (searchReason === 'EXPIRED' || searchReason === 'REVOKED' ? searchReason : null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      onClose?.();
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
  const isSubmitReady = Boolean(identifier.trim() && password.trim().length >= 6);

  const noticesBlock = (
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
              {isValidEmail(identifier) && (
                embeddedInModal && onSwitchMode ? (
                  <MuiLink
                    component="button"
                    type="button"
                    onClick={() =>
                      onSwitchMode('register', {
                        verifyEmail: identifier.trim(),
                        verifyStep: true,
                      })
                    }
                    underline="hover"
                    sx={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', minHeight: 40 }}
                  >
                    {dict.auth.verifyContactLink}
                  </MuiLink>
                ) : (
                  <MuiLink
                    component={RouterLink}
                    to={`/auth/register?verify=1&email=${encodeURIComponent(identifier.trim())}`}
                    underline="hover"
                    sx={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', minHeight: 44 }}
                  >
                    {dict.auth.verifyContactLink}
                  </MuiLink>
                )
              )}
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
        <Button
          type="button"
          variant="outlined"
          size="small"
          fullWidth
          onClick={() => {
            setIdentifier('rep@dhakatalent.example.test');
            setPassword('dev-synthetic-pass');
            setErrorMessage(null);
            setFieldErrors({});
            setVerificationRequiredError(false);
          }}
        >
          {dict.auth.useCompanyDev}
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
        submitLabel={submitting ? dict.common.loading : dict.auth.signInBtn}
        submitDisabled={submitting || apiMisconfigured}
        submitReady={isSubmitReady}
        onBack={onBack}
        onClose={onClose}
      >
        {noticesBlock}

        <Box component="form" id={formId} onSubmit={handleSubmit} noValidate>
          <Stack spacing={2.5}>
            <CitizenTextField
              id="login-email"
              label={dict.auth.loginIdentifierLabel}
              labelPlacement="top"
              startIcon={<PersonOutlineIcon fontSize="small" />}
              placeholder={dict.auth.loginIdentifierPlaceholder}
              errorText={fieldErrors.identifier || fieldErrors.email}
              type="text"
              autoComplete="username"
              required
              value={identifier}
              onValueChange={(nextVal) => {
                setIdentifier(nextVal);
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
                setFieldErrors((prev) => ({ ...prev, password: '' }));
              }}
            />
          </Stack>
        </Box>

        {/* Reference inline recovery row: "Forgot your details?" ... "Recover account" */}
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
            justifyContent: 'space-between',
            flexWrap: 'wrap',
          }}
        >
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
            {dict.auth.noAccount}{' '}
            <MuiLink
              component="button"
              type="button"
              onClick={() => onSwitchMode?.('register')}
              underline="hover"
              sx={{
                fontWeight: 600,
                color: DESIGN_TOKENS.colors.brandPrimary,
                verticalAlign: 'baseline',
              }}
            >
              {dict.auth.createAccountLink}
            </MuiLink>
          </Typography>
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
              minHeight: 36,
              whiteSpace: 'nowrap',
            }}
          >
            {dict.auth.claimLink}
          </MuiLink>
        </Stack>

        {devHelpersBlock}
      </AuthModalShell>
    );
  }

  return (
    <AuthLayoutFrame title={dict.auth.loginTitle} subtitle={dict.auth.loginSubtitle}>
      {noticesBlock}

      <Box component="form" id={formId} onSubmit={handleSubmit} noValidate>
        <Stack spacing={2.5}>
          <CitizenTextField
            id="login-email"
            label={dict.auth.loginIdentifierLabel}
            helperText={dict.auth.loginIdentifierHelper}
            errorText={fieldErrors.identifier || fieldErrors.email}
            type="text"
            autoComplete="username"
            required
            value={identifier}
            onValueChange={(nextVal) => {
              setIdentifier(nextVal);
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

      <Divider sx={{ my: 2.5 }} />

      <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
        {dict.auth.noAccount}{' '}
        <MuiLink
          component={RouterLink}
          to="/auth/register"
          underline="hover"
          sx={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', minHeight: 44, px: 0.5 }}
        >
          {dict.auth.createAccountLink}
        </MuiLink>
      </Typography>

      {devHelpersBlock}
    </AuthLayoutFrame>
  );
}
