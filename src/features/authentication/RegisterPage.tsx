import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Link as MuiLink,
  Stack,
  Typography,
} from '@mui/material';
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
import { BrandIdentity } from '../../design-system/components/BrandIdentity';
import {
  CitizenNumericField,
  CitizenPasswordField,
  CitizenPhoneField,
  CitizenRadioGroup,
  CitizenTextField,
} from '../../design-system/components/FormControls';
import { useLocalization } from '../../localization/i18n';
import { createIdempotencyKey } from '../../utilities/format';
import { isValidBdPhone, isValidEmail } from '../../utilities/validation';

function resolveFieldMessage(raw: string, dict: ReturnType<typeof useLocalization>['dict']): string {
  if (raw.startsWith('validation.')) {
    const key = raw.slice('validation.'.length) as keyof typeof dict.validation;
    if (key in dict.validation) {
      return dict.validation[key];
    }
  }
  return raw;
}

export function RegisterPage() {
  const { dict } = useLocalization();
  const { setAuthenticatedSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialType: AccountType =
    searchParams.get('type') === 'COMPANY' ? 'COMPANY' : 'INDIVIDUAL';
  const initialVerifyEmail = searchParams.get('email')?.trim() ?? '';
  const initialVerifyStep = searchParams.get('verify') === '1' && Boolean(initialVerifyEmail);

  const [step, setStep] = useState<'FORM' | 'VERIFY'>(initialVerifyStep ? 'VERIFY' : 'FORM');
  const [accountType, setAccountType] = useState<AccountType>(initialType);
  const [fullNameEn, setFullNameEn] = useState('');
  const [fullNameBn, setFullNameBn] = useState('');
  const [email, setEmail] = useState(initialVerifyEmail);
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

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 5, md: 8 } }}>
      <Card variant="outlined">
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Box sx={{ mb: 2.5 }}>
            <BrandIdentity variant="auth" />
          </Box>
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
              <Typography variant="h4" component="h1" sx={{ fontSize: '1.65rem', mb: 1 }}>
                {dict.auth.registerTitle}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                {dict.auth.registerSubtitle}
              </Typography>

              {errorMessage && (
                <Alert severity="error" sx={{ mb: 2.5 }}>
                  {errorMessage}
                </Alert>
              )}

              <Box component="form" onSubmit={handleRegister} noValidate>
                <Stack spacing={2.25}>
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

                  <CitizenTextField
                    id="reg-name-en"
                    label={dict.auth.fullNameEnLabel}
                    required
                    value={fullNameEn}
                    errorText={fieldErrors.fullNameEn}
                    onValueChange={(val) => {
                      setFullNameEn(val);
                      setFieldErrors((prev) => ({ ...prev, fullNameEn: '' }));
                      resetRegisterIdempotency();
                    }}
                  />
                  <CitizenTextField
                    id="reg-name-bn"
                    label={dict.auth.fullNameBnLabel}
                    value={fullNameBn}
                    onValueChange={(val) => {
                      setFullNameBn(val);
                      resetRegisterIdempotency();
                    }}
                  />
                  <CitizenTextField
                    id="reg-email"
                    label={dict.auth.emailLabel}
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
                  <CitizenPhoneField
                    id="reg-phone"
                    label={dict.auth.phoneLabel}
                    required
                    value={phone}
                    errorText={fieldErrors.phone}
                    onValueChange={(val) => {
                      setPhone(val);
                      setFieldErrors((prev) => ({ ...prev, phone: '' }));
                      resetRegisterIdempotency();
                    }}
                  />
                  <CitizenPasswordField
                    id="reg-password"
                    label={dict.auth.passwordLabel}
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

                  {accountType === 'COMPANY' && (
                    <>
                      <CitizenTextField
                        id="reg-company-name"
                        label={dict.auth.companyNameLabel}
                        required
                        value={companyName}
                        errorText={fieldErrors.companyName}
                        onValueChange={(val) => {
                          setCompanyName(val);
                          setFieldErrors((prev) => ({ ...prev, companyName: '' }));
                          resetRegisterIdempotency();
                        }}
                      />
                      <CitizenTextField
                        id="reg-company-reg"
                        label={dict.auth.companyRegLabel}
                        required
                        value={companyRegNumber}
                        errorText={fieldErrors.companyRegNumber}
                        onValueChange={(val) => {
                          setCompanyRegNumber(val);
                          setFieldErrors((prev) => ({ ...prev, companyRegNumber: '' }));
                          resetRegisterIdempotency();
                        }}
                      />
                      <CitizenTextField
                        id="reg-rep-title"
                        label={dict.auth.repTitleLabel}
                        value={representativeTitle}
                        onValueChange={(val) => {
                          setRepresentativeTitle(val);
                          resetRegisterIdempotency();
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
                    {dict.auth.registerBtn}
                  </Button>
                </Stack>
              </Box>

              <Typography variant="body2" color="text.secondary" sx={{ mt: 3, textAlign: 'center' }}>
                <MuiLink component={RouterLink} to="/auth/login" underline="hover" sx={{ fontWeight: 600 }}>
                  {dict.nav.signIn}
                </MuiLink>
              </Typography>
            </>
          ) : (
            <>
              <Typography variant="h4" component="h1" sx={{ fontSize: '1.65rem', mb: 1 }}>
                {dict.auth.verifyTitle}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                {dict.auth.verifySubtitle} ({email})
              </Typography>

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

              <Box component="form" onSubmit={handleVerifyOtp} noValidate>
                <Stack spacing={2.25}>
                  <CitizenNumericField
                    id="verify-otp"
                    label={dict.auth.otpLabel}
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
                  <Button
                    type="submit"
                    variant="contained"
                    size="large"
                    fullWidth
                    disabled={submitting || apiMisconfigured}
                  >
                    {dict.auth.verifyBtn}
                  </Button>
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
                  <Button variant="text" onClick={() => setStep('FORM')}>
                    {dict.common.back}
                  </Button>
                </Stack>
              </Box>
            </>
          )}
        </CardContent>
      </Card>
    </Container>
  );
}

