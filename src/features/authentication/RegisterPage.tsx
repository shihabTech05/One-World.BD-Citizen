import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  Grid,
  Link as MuiLink,
  Stack,
  Typography,
} from '@mui/material';
import {
  BadgeOutlined as BadgeOutlinedIcon,
  BusinessOutlined as BusinessOutlinedIcon,
  EmailOutlined as EmailOutlinedIcon,
  LockOutlined as LockOutlinedIcon,
  PersonOutlined as PersonOutlineIcon,
  PhoneOutlined as PhoneOutlinedIcon,
  PinOutlined as PinOutlinedIcon,
} from '@mui/icons-material';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiClientError } from '../../api/client/httpClient';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import { citizenApi } from '../../api/endpoints/citizenApi';
import type { AccountType } from '../../api/contracts/types';
import { appConfig } from '../../app/configuration/env';
import { getDefaultPortalHome } from '../../app/configuration/sessionRules';
import { useAuth } from '../../app/providers/AuthProvider';
import { AuthLayoutFrame } from '../../design-system/components/AuthLayoutFrame';
import {
  CitizenNumericField,
  CitizenPasswordField,
  CitizenPhoneField,
  CitizenRadioGroup,
  CitizenTextField,
} from '../../design-system/components/FormControls';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { createIdempotencyKey } from '../../utilities/format';
import { isValidBdPhone, isValidEmail } from '../../utilities/validation';
import { AuthModalShell, type EmbeddedAuthProps } from './AuthModalShell';

function resolveFieldMessage(raw: string, dict: ReturnType<typeof useLocalization>['dict']): string {
  if (raw.startsWith('validation.')) {
    const key = raw.slice('validation.'.length) as keyof typeof dict.validation;
    if (key in dict.validation) {
      return dict.validation[key];
    }
  }
  return raw;
}

interface RegisterPageProps extends EmbeddedAuthProps {
  readonly initialAccountType?: AccountType;
  readonly initialVerifyEmail?: string;
  readonly initialVerifyStep?: boolean;
}

export function RegisterPage({
  embeddedInModal = false,
  onBack,
  onClose,
  onAuthSuccessClose,
  onSwitchMode,
  initialAccountType,
  initialVerifyEmail: propVerifyEmail,
  initialVerifyStep: propVerifyStep,
}: RegisterPageProps = {}) {
  const { dict } = useLocalization();
  const { setAuthenticatedSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const resolvedInitialType: AccountType =
    initialAccountType ?? (searchParams.get('type') === 'COMPANY' ? 'COMPANY' : 'INDIVIDUAL');
  const resolvedVerifyEmail = (propVerifyEmail ?? searchParams.get('email') ?? '').trim();
  const resolvedVerifyStep =
    Boolean(propVerifyStep || searchParams.get('verify') === '1') && Boolean(resolvedVerifyEmail);

  const [step, setStep] = useState<'FORM' | 'VERIFY'>(resolvedVerifyStep ? 'VERIFY' : 'FORM');
  const [accountType, setAccountType] = useState<AccountType>(resolvedInitialType);
  const [fullNameEn, setFullNameEn] = useState('');
  const [fullNameBn, setFullNameBn] = useState('');
  const [email, setEmail] = useState(resolvedVerifyEmail);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companyRegNumber, setCompanyRegNumber] = useState('');
  const [representativeTitle, setRepresentativeTitle] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | undefined>();
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resentNotice, setResentNotice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const registerIdempotencyRef = useRef<string | null>(null);
  const resendIdempotencyRef = useRef<string | null>(null);

  const apiMisconfigured =
    !appConfig.useDevSandbox && appConfig.configurationStatus !== 'CONFIGURED_REMOTE';

  useEffect(() => {
    if (initialAccountType) {
      setAccountType(initialAccountType);
    }
  }, [initialAccountType]);

  useEffect(() => {
    if (propVerifyStep && propVerifyEmail?.trim()) {
      setEmail(propVerifyEmail.trim());
      setStep('VERIFY');
    }
  }, [propVerifyStep, propVerifyEmail]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const resetRegisterIdempotency = () => {
    registerIdempotencyRef.current = null;
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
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

    if (fullNameEn.trim().length < 3) {
      setFieldErrors({ fullNameEn: dict.validation.requiredMin3 });
      setErrorMessage(dict.validation.requiredMin3);
      return;
    }
    if (!isValidEmail(email)) {
      setFieldErrors({ email: dict.validation.emailFormat });
      setErrorMessage(dict.validation.emailFormat);
      return;
    }
    if (!isValidBdPhone(phone)) {
      setFieldErrors({ phone: dict.validation.phoneFormat });
      setErrorMessage(dict.validation.phoneFormat);
      return;
    }
    if (password.trim().length < 6) {
      setFieldErrors({ password: dict.validation.passwordMin });
      setErrorMessage(dict.validation.passwordMin);
      return;
    }
    if (accountType === 'COMPANY' && (!companyName.trim() || !companyRegNumber.trim())) {
      setFieldErrors({
        ...(companyName.trim() ? {} : { companyName: dict.validation.required }),
        ...(companyRegNumber.trim() ? {} : { companyRegNumber: dict.validation.required }),
      });
      setErrorMessage(dict.validation.required);
      return;
    }

    if (!registerIdempotencyRef.current) {
      registerIdempotencyRef.current = createIdempotencyKey('reg');
    }

    setSubmitting(true);
    try {
      const res = await citizenApi.register(
        {
          accountType,
          fullNameEn,
          fullNameBn,
          email,
          phone,
          password,
          companyName: accountType === 'COMPANY' ? companyName : undefined,
          companyRegNumber: accountType === 'COMPANY' ? companyRegNumber : undefined,
          representativeTitle: accountType === 'COMPANY' ? representativeTitle : undefined,
        },
        registerIdempotencyRef.current
      );
      setDevOtpHint(appConfig.useDevSandbox ? res.devOtpHint : undefined);
      setResendCooldown(30);
      setResentNotice(false);
      resendIdempotencyRef.current = null;
      setStep('VERIFY');
    } catch (err) {
      reportClientDiagnostic('RegisterPage.handleRegister', err);
      if (err instanceof ApiClientError && err.shape.fieldErrors) {
        const localized = Object.fromEntries(
          Object.entries(err.shape.fieldErrors).map(([k, v]) => [k, resolveFieldMessage(v, dict)])
        );
        setFieldErrors(localized);
      }
      setErrorMessage(formatUserFacingApiError(err, dict));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    if (!isValidEmail(email)) {
      setFieldErrors({ email: dict.validation.emailFormat });
      setErrorMessage(dict.validation.emailFormat);
      return;
    }
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setFieldErrors({ otpCode: dict.validation.otpFormat });
      setErrorMessage(dict.validation.otpFormat);
      return;
    }

    setSubmitting(true);
    try {
      const session = await citizenApi.verifyContact({ email: email.trim(), otpCode: otpCode.trim() });
      setAuthenticatedSession(session);
      (onAuthSuccessClose ?? onClose)?.();
      navigate(getDefaultPortalHome(session.user), { replace: true });
    } catch (err) {
      reportClientDiagnostic('RegisterPage.handleVerifyOtp', err);
      if (err instanceof ApiClientError && err.shape.fieldErrors) {
        const localized = Object.fromEntries(
          Object.entries(err.shape.fieldErrors).map(([k, v]) => [k, resolveFieldMessage(v, dict)])
        );
        setFieldErrors(localized);
      }
      setErrorMessage(formatUserFacingApiError(err, dict));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setErrorMessage(null);
    setResentNotice(false);
    if (!resendIdempotencyRef.current) {
      resendIdempotencyRef.current = createIdempotencyKey('resend-otp');
    }
    setSubmitting(true);
    try {
      const res = await citizenApi.resendVerification(
        { email: email.trim() },
        resendIdempotencyRef.current
      );
      resendIdempotencyRef.current = null;
      if (appConfig.useDevSandbox && res.devOtpHint) {
        setDevOtpHint(res.devOtpHint);
      }
      setResendCooldown(res.cooldownSeconds || 30);
      setResentNotice(true);
    } catch (err) {
      reportClientDiagnostic('RegisterPage.handleResendOtp', err);
      setErrorMessage(formatUserFacingApiError(err, dict));
    } finally {
      setSubmitting(false);
    }
  };

  const pageTitle = step === 'FORM' ? dict.auth.registerTitle : dict.auth.verifyTitle;
  const pageSubtitle =
    step === 'FORM' ? dict.auth.registerSubtitle : `${dict.auth.verifySubtitle} (${email})`;
  const registerFormId = 'owbd-register-form';
  const verifyFormId = 'owbd-verify-form';
  const labelPlacement = embeddedInModal ? 'top' : 'floating';

  const isRegisterReady =
    fullNameEn.trim().length >= 3 &&
    Boolean(email.trim()) &&
    Boolean(phone.trim()) &&
    password.trim().length >= 6 &&
    (accountType !== 'COMPANY' || Boolean(companyName.trim() && companyRegNumber.trim()));
  const isVerifyReady = /^\d{6}$/.test(otpCode.trim());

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

      {step === 'FORM' ? (
        <>
          {errorMessage && (
            <Alert severity="error" sx={{ mb: 2.5 }}>
              {errorMessage}
            </Alert>
          )}

          <Box component="form" id={registerFormId} onSubmit={handleRegister} noValidate>
            <Stack spacing={2.5}>
              <CitizenRadioGroup<AccountType>
                id="account-type"
                label={dict.auth.accountTypeLabel}
                value={accountType}
                options={[
                  { value: 'INDIVIDUAL', label: dict.common.accountTypeIndividual },
                  { value: 'COMPANY', label: dict.common.accountTypeCompany },
                ]}
                onValueChange={(nextType) => {
                  setAccountType(nextType);
                  resetRegisterIdempotency();
                }}
              />

              <Grid container spacing={2.25}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CitizenTextField
                    id="reg-name-en"
                    label={dict.auth.fullNameEnLabel}
                    labelPlacement={labelPlacement}
                    startIcon={embeddedInModal ? <PersonOutlineIcon fontSize="small" /> : undefined}
                    required
                    value={fullNameEn}
                    errorText={fieldErrors.fullNameEn}
                    onValueChange={(val) => {
                      setFullNameEn(val);
                      setFieldErrors((prev) => ({ ...prev, fullNameEn: '' }));
                      resetRegisterIdempotency();
                    }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CitizenTextField
                    id="reg-name-bn"
                    label={dict.auth.fullNameBnLabel}
                    labelPlacement={labelPlacement}
                    startIcon={embeddedInModal ? <PersonOutlineIcon fontSize="small" /> : undefined}
                    value={fullNameBn}
                    onValueChange={(val) => {
                      setFullNameBn(val);
                      resetRegisterIdempotency();
                    }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CitizenTextField
                    id="reg-email"
                    label={dict.auth.emailLabel}
                    labelPlacement={labelPlacement}
                    startIcon={embeddedInModal ? <EmailOutlinedIcon fontSize="small" /> : undefined}
                    placeholder={embeddedInModal ? 'name@example.com' : undefined}
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    errorText={fieldErrors.email}
                    onValueChange={(val) => {
                      setEmail(val);
                      setFieldErrors((prev) => ({ ...prev, email: '' }));
                      resetRegisterIdempotency();
                    }}
                  />
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <CitizenPhoneField
                    id="reg-phone"
                    label={dict.auth.phoneLabel}
                    labelPlacement={labelPlacement}
                    startIcon={embeddedInModal ? <PhoneOutlinedIcon fontSize="small" /> : undefined}
                    required
                    value={phone}
                    errorText={fieldErrors.phone}
                    onValueChange={(val) => {
                      setPhone(val);
                      setFieldErrors((prev) => ({ ...prev, phone: '' }));
                      resetRegisterIdempotency();
                    }}
                  />
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <CitizenPasswordField
                    id="reg-password"
                    label={dict.auth.passwordLabel}
                    labelPlacement={labelPlacement}
                    startIcon={embeddedInModal ? <LockOutlinedIcon fontSize="small" /> : undefined}
                    placeholder={embeddedInModal ? dict.auth.passwordPlaceholder : undefined}
                    autoComplete="new-password"
                    required
                    value={password}
                    errorText={fieldErrors.password}
                    showPasswordLabel={dict.auth.showPassword}
                    hidePasswordLabel={dict.auth.hidePassword}
                    onValueChange={(val) => {
                      setPassword(val);
                      setFieldErrors((prev) => ({ ...prev, password: '' }));
                      resetRegisterIdempotency();
                    }}
                  />
                </Grid>

                {accountType === 'COMPANY' && (
                  <>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <CitizenTextField
                        id="reg-company-name"
                        label={dict.auth.companyNameLabel}
                        labelPlacement={labelPlacement}
                        startIcon={embeddedInModal ? <BusinessOutlinedIcon fontSize="small" /> : undefined}
                        required
                        value={companyName}
                        errorText={fieldErrors.companyName}
                        onValueChange={(val) => {
                          setCompanyName(val);
                          setFieldErrors((prev) => ({ ...prev, companyName: '' }));
                          resetRegisterIdempotency();
                        }}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <CitizenTextField
                        id="reg-company-reg"
                        label={dict.auth.companyRegLabel}
                        labelPlacement={labelPlacement}
                        startIcon={embeddedInModal ? <BadgeOutlinedIcon fontSize="small" /> : undefined}
                        required
                        value={companyRegNumber}
                        errorText={fieldErrors.companyRegNumber}
                        onValueChange={(val) => {
                          setCompanyRegNumber(val);
                          setFieldErrors((prev) => ({ ...prev, companyRegNumber: '' }));
                          resetRegisterIdempotency();
                        }}
                      />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                      <CitizenTextField
                        id="reg-rep-title"
                        label={dict.auth.repTitleLabel}
                        labelPlacement={labelPlacement}
                        startIcon={embeddedInModal ? <BadgeOutlinedIcon fontSize="small" /> : undefined}
                        value={representativeTitle}
                        onValueChange={(val) => {
                          setRepresentativeTitle(val);
                          resetRegisterIdempotency();
                        }}
                      />
                    </Grid>
                  </>
                )}
              </Grid>

              {!embeddedInModal && (
                <Button
                  type="submit"
                  variant="contained"
                  size="large"
                  fullWidth
                  disabled={submitting || apiMisconfigured}
                >
                  {dict.auth.registerBtn}
                </Button>
              )}
            </Stack>
          </Box>

          {embeddedInModal ? (
            <>
              <Divider sx={{ my: 2.25 }} />
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
              >
                <MuiLink
                  component="button"
                  type="button"
                  onClick={() => onSwitchMode?.('login')}
                  variant="body2"
                  underline="hover"
                  sx={{ fontWeight: 600, color: DESIGN_TOKENS.colors.brandPrimary, minHeight: 36 }}
                >
                  {dict.nav.signIn}
                </MuiLink>
                <MuiLink
                  component="button"
                  type="button"
                  onClick={() => onSwitchMode?.('activate')}
                  variant="body2"
                  underline="hover"
                  sx={{ fontWeight: 600, color: DESIGN_TOKENS.colors.brandPrimary, minHeight: 36 }}
                >
                  {dict.auth.claimLink}
                </MuiLink>
              </Stack>
            </>
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 2.5, textAlign: 'center' }}>
              <MuiLink
                component={RouterLink}
                to="/auth/login"
                underline="hover"
                sx={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', minHeight: 44, px: 1 }}
              >
                {dict.nav.signIn}
              </MuiLink>
            </Typography>
          )}
        </>
      ) : (
        <>
          {embeddedInModal && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {pageSubtitle}
            </Typography>
          )}

          {appConfig.useDevSandbox && devOtpHint && (
            <Alert severity="info" sx={{ mb: 2.5 }}>
              Dev Sandbox OTP Code: <strong>{devOtpHint}</strong>
            </Alert>
          )}

          {resentNotice && (
            <Alert severity="success" sx={{ mb: 2.5 }}>
              {dict.auth.otpResentSuccess}
            </Alert>
          )}

          {errorMessage && (
            <Alert severity="error" sx={{ mb: 2.5 }}>
              {errorMessage}
            </Alert>
          )}

          <Box component="form" id={verifyFormId} onSubmit={handleVerifyOtp} noValidate>
            <Stack spacing={2.25}>
              <CitizenNumericField
                id="verify-otp"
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
                  setFieldErrors((prev) => ({ ...prev, otpCode: '' }));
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
                  {dict.auth.verifyBtn}
                </Button>
              )}
              <Button
                type="button"
                variant="outlined"
                fullWidth
                disabled={submitting || resendCooldown > 0 || apiMisconfigured}
                onClick={handleResendOtp}
              >
                {resendCooldown > 0
                  ? `${dict.auth.resendOtpWait} ${resendCooldown}s`
                  : dict.auth.resendOtpBtn}
              </Button>
              {!embeddedInModal && (
                <Button variant="text" fullWidth onClick={() => setStep('FORM')}>
                  {dict.common.back}
                </Button>
              )}
            </Stack>
          </Box>
        </>
      )}
    </>
  );

  if (embeddedInModal) {
    return (
      <AuthModalShell
        title={pageTitle}
        titleId="owbd-auth-modal-title"
        formId={step === 'FORM' ? registerFormId : verifyFormId}
        submitLabel={
          submitting
            ? dict.common.loading
            : step === 'FORM'
              ? dict.auth.registerBtn
              : dict.auth.verifyBtn
        }
        submitDisabled={submitting || apiMisconfigured}
        submitReady={step === 'FORM' ? isRegisterReady : isVerifyReady}
        onBack={step === 'VERIFY' ? () => setStep('FORM') : onBack}
        onClose={onClose}
      >
        {content}
      </AuthModalShell>
    );
  }

  return (
    <AuthLayoutFrame title={pageTitle} subtitle={pageSubtitle} wide={step === 'FORM'}>
      {content}
    </AuthLayoutFrame>
  );
}
