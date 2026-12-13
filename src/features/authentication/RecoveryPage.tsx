import React, { useState } from 'react';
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
import { citizenApi } from '../../api/endpoints/citizenApi';
import { useLocalization } from '../../localization/i18n';
import { isValidEmail } from '../../utilities/validation';

export function RecoveryPage() {
  const { dict } = useLocalization();
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!isValidEmail(email)) {
      setErrorMessage(dict.validation.emailFormat);
      return;
    }
    setSubmitting(true);
    try {
      await citizenApi.requestRecovery({ email });
      setSubmitted(true);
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
          <Typography variant="h4" component="h1" sx={{ fontSize: '1.65rem', mb: 1 }}>
            {dict.auth.recoveryTitle}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {dict.auth.recoverySubtitle}
          </Typography>

          {submitted ? (
            <Stack spacing={2.5}>
              <Alert severity="success">{dict.auth.recoverySuccess}</Alert>
              <Button component={RouterLink} to="/auth/login" variant="contained">
                {dict.nav.signIn}
              </Button>
            </Stack>
          ) : (
            <Box component="form" onSubmit={handleSubmit} noValidate>
              <Stack spacing={2.25}>
                {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
                <TextField
                  id="recovery-email"
                  label={dict.auth.emailLabel}
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Button type="submit" variant="contained" size="large" disabled={submitting}>
                  {dict.auth.recoveryBtn}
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
