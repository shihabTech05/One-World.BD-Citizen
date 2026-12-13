import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  FormControl,
  FormControlLabel,
  FormLabel,
  Link as MuiLink,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { citizenApi } from '../../api/endpoints/citizenApi';
import type { AccountType } from '../../api/contracts/types';
import { appConfig } from '../../app/configuration/env';
import { getDefaultPortalHome } from '../../app/configuration/sessionRules';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { createIdempotencyKey } from '../../utilities/format';
import { isValidBdPhone, isValidEmail } from '../../utilities/validation';

export function RegisterPage() {
  const { dict } = useLocalization();
  const { setAuthenticatedSession } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialType: AccountType =
    searchParams.get('type') === 'COMPANY' ? 'COMPANY' : 'INDIVIDUAL';

  const [step, setStep] = useState<'FORM' | 'VERIFY'>('FORM');
  const [accountType, setAccountType] = useState<AccountType>(initialType);
  const [fullNameEn, setFullNameEn] = useState('');
  const [fullNameBn, setFullNameBn] = useState('');
  const [email, setEmail] = useState('');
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

  const apiMisconfigured =
    !appConfig.useDevSandbox && appConfig.configurationStatus !== 'CONFIGURED_REMOTE';

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleRegister = async (e: React.FormEvent) => {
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

    if (fullNameEn.trim().length < 3) {
      setErrorMessage(dict.validation.requiredMin3);
      return;
    }
    if (!isValidEmail(email)) {
      setErrorMessage(dict.validation.emailFormat);
      return;
    }
    if (!isValidBdPhone(phone)) {
      setErrorMessage(dict.validation.phoneFormat);
      return;
    }
    if (password.trim().length < 6) {
      setErrorMessage(dict.validation.passwordMin);
      return;
    }
    if (accountType === 'COMPANY' && (!companyName.trim() || !companyRegNumber.trim())) {
      setErrorMessage(dict.validation.required);
      return;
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
        createIdempotencyKey('reg')
      );
      setDevOtpHint(appConfig.useDevSandbox ? res.devOtpHint : undefined);
      setResendCooldown(30);
      setResentNotice(false);
      setStep('VERIFY');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : dict.common.somethingWentWrong);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const session = await citizenApi.verifyContact({ email, otpCode });
      setAuthenticatedSession(session);
      navigate(getDefaultPortalHome(session.user), { replace: true });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : dict.common.somethingWentWrong);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    setErrorMessage(null);
    setResentNotice(false);
    setSubmitting(true);
    try {
      const res = await citizenApi.resendVerification(
        { email },
        createIdempotencyKey('resend-otp')
      );
      if (appConfig.useDevSandbox && res.devOtpHint) {
        setDevOtpHint(res.devOtpHint);
      }
      setResendCooldown(res.cooldownSeconds || 30);
      setResentNotice(true);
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
                  <FormControl>
                    <FormLabel id="account-type-label">{dict.auth.accountTypeLabel}</FormLabel>
                    <RadioGroup
                      row
                      aria-labelledby="account-type-label"
                      value={accountType}
                      onChange={(e) => setAccountType(e.target.value as AccountType)}
                    >
                      <FormControlLabel
                        value="INDIVIDUAL"
                        control={<Radio />}
                        label={dict.common.accountTypeIndividual}
                      />
                      <FormControlLabel
                        value="COMPANY"
                        control={<Radio />}
                        label={dict.common.accountTypeCompany}
                      />
                    </RadioGroup>
                  </FormControl>

                  <TextField
                    id="reg-name-en"
                    label={dict.auth.fullNameEnLabel}
                    required
                    value={fullNameEn}
                    onChange={(e) => setFullNameEn(e.target.value)}
                  />
                  <TextField
                    id="reg-name-bn"
                    label={dict.auth.fullNameBnLabel}
                    value={fullNameBn}
                    onChange={(e) => setFullNameBn(e.target.value)}
                  />
                  <TextField
                    id="reg-email"
                    label={dict.auth.emailLabel}
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <TextField
                    id="reg-phone"
                    label={dict.auth.phoneLabel}
                    placeholder="+8801712345678"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <TextField
                    id="reg-password"
                    label={dict.auth.passwordLabel}
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />

                  {accountType === 'COMPANY' && (
                    <>
                      <TextField
                        id="reg-company-name"
                        label={dict.auth.companyNameLabel}
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                      />
                      <TextField
                        id="reg-company-reg"
                        label={dict.auth.companyRegLabel}
                        required
                        value={companyRegNumber}
                        onChange={(e) => setCompanyRegNumber(e.target.value)}
                      />
                      <TextField
                        id="reg-rep-title"
                        label={dict.auth.repTitleLabel}
                        value={representativeTitle}
                        onChange={(e) => setRepresentativeTitle(e.target.value)}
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
                  <TextField
                    id="verify-otp"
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
