import React from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Divider,
  Grid,
  Link as MuiLink,
  Stack,
  Typography,
} from '@mui/material';
import { ArrowForward as ArrowForwardIcon } from '@mui/icons-material';
import { CheckCircleOutlined as CheckCircleOutlineIcon } from '@mui/icons-material';
import { Link as RouterLink } from 'react-router-dom';
import { useLocalization } from '../../localization/i18n';
import { BRAND_ASSETS } from '../../app/configuration/env';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

export function PublicHomePage() {
  const { dict } = useLocalization();

  const trustPoints = [
    { label: dict.publicHome.trustPoint1Label, value: dict.publicHome.trustPoint1Value },
    { label: dict.publicHome.trustPoint2Label, value: dict.publicHome.trustPoint2Value },
    { label: dict.publicHome.trustPoint3Label, value: dict.publicHome.trustPoint3Value },
    { label: dict.publicHome.trustPoint4Label, value: dict.publicHome.trustPoint4Value },
  ];

  const steps = [
    { title: dict.publicHome.step1Title, desc: dict.publicHome.step1Desc },
    { title: dict.publicHome.step2Title, desc: dict.publicHome.step2Desc },
    { title: dict.publicHome.step3Title, desc: dict.publicHome.step3Desc },
    { title: dict.publicHome.step4Title, desc: dict.publicHome.step4Desc },
  ];

  const eligibilityItems = [
    dict.publicHome.eligItem1,
    dict.publicHome.eligItem2,
    dict.publicHome.eligItem3,
    dict.publicHome.eligItem4,
  ];

  return (
    <Box>
      {/* Hero Split */}
      <Box sx={{ backgroundColor: 'background.paper', borderBottom: '1px solid', borderColor: 'divider', py: { xs: 5, md: 8 } }}>
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 6 }} sx={{ alignItems: "stretch" }}>
            <Grid size={{ xs: 12, lg: 6 }} sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <Typography
                variant="caption"
                sx={{
                  color: DESIGN_TOKENS.colors.brandPrimary,
                  fontWeight: 700,
                  letterSpacing: '0.02em',
                  mb: 1.5,
                  display: 'block',
                }}
              >
                {dict.brand.tagline}
              </Typography>
              <Typography
                variant="h1"
                sx={{
                  fontSize: { xs: '2rem', sm: '2.5rem', md: '2.95rem' },
                  textWrap: 'balance',
                  mb: 2.5,
                }}
              >
                {dict.publicHome.heroTitle}
              </Typography>
              <Typography variant="body1" color="text.secondary" sx={{ mb: 3.5, maxWidth: 560 }}>
                {dict.publicHome.heroSubtitle}
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { xs: 'stretch', sm: 'center' } }}>
                <Button
                  component={RouterLink}
                  to="/auth/login"
                  variant="contained"
                  size="large"
                  endIcon={<ArrowForwardIcon />}
                >
                  {dict.publicHome.heroPrimaryCta}
                </Button>
                <Button
                  component={RouterLink}
                  to="/auth/register"
                  variant="outlined"
                  size="large"
                >
                  {dict.publicHome.heroSecondaryCta}
                </Button>
              </Stack>
              <Box sx={{ mt: 2.5 }}>
                <MuiLink
                  component={RouterLink}
                  to="/auth/activate"
                  underline="hover"
                  sx={{ fontSize: '0.9rem', fontWeight: 600, color: DESIGN_TOKENS.colors.brandPrimary }}
                >
                  {dict.publicHome.heroClaimLink}
                </MuiLink>
              </Box>
            </Grid>

            <Grid size={{ xs: 12, lg: 6 }}>
              <Box
                sx={{
                  width: '100%',
                  height: { xs: 260, sm: 340, lg: '100%' },
                  minHeight: { lg: 390 },
                  borderRadius: 3,
                  overflow: 'hidden',
                  border: '1px solid',
                  borderColor: 'divider',
                  backgroundColor: '#E2E8F0',
                }}
              >
                <Box
                  component="img"
                  src={BRAND_ASSETS.heroCorridor}
                  alt="One World.BD modern documentation and verification service lounge"
                  referrerPolicy="no-referrer"
                  sx={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              </Box>
            </Grid>
          </Grid>

          {/* 4-column full-width structural strip below hero split */}
          <Grid container spacing={2} sx={{ mt: 5, pt: 4, borderTop: '1px solid', borderColor: 'divider' }}>
            {trustPoints.map((pt) => (
              <Grid key={pt.label} size={{ xs: 12, sm: 6, md: 3 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  {pt.label}
                </Typography>
                <Typography variant="subtitle2" sx={{ mt: 0.4, fontWeight: 700 }}>
                  {pt.value}
                </Typography>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* Services & 4-Step Mechanism */}
      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 9 } }}>
        <Box sx={{ maxWidth: 680, mb: 5 }}>
          <Typography variant="h2" sx={{ fontSize: { xs: '1.65rem', md: '2.15rem' }, textWrap: 'balance' }}>
            {dict.publicHome.servicesTitle}
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mt: 1.5 }}>
            {dict.publicHome.servicesSubtitle}
          </Typography>
        </Box>

        <Grid container spacing={3}>
          {steps.map((step) => (
            <Grid key={step.title} size={{ xs: 12, md: 6 }}>
              <Card variant="outlined" sx={{ height: '100%' }}>
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="h6" sx={{ fontSize: '1.05rem', mb: 1.25 }}>
                    {step.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {step.desc}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Container>

      {/* Eligibility & Office Coordination */}
      <Box sx={{ backgroundColor: 'background.paper', borderTop: '1px solid', borderBottom: '1px solid', borderColor: 'divider', py: { xs: 6, md: 9 } }}>
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 6 }} sx={{ alignItems: "stretch" }}>
            <Grid size={{ xs: 12, md: 5 }}>
              <Box
                sx={{
                  width: '100%',
                  height: { xs: 240, md: '100%' },
                  minHeight: { md: 320 },
                  borderRadius: 3,
                  overflow: 'hidden',
                  border: '1px solid',
                  borderColor: 'divider',
                  backgroundColor: '#E2E8F0',
                }}
              >
                <Box
                  component="img"
                  src={BRAND_ASSETS.officeCoordination}
                  alt="Consultation and verification coordination workspace"
                  referrerPolicy="no-referrer"
                  sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </Box>
            </Grid>
            <Grid size={{ xs: 12, md: 7 }} sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <Typography variant="h2" sx={{ fontSize: { xs: '1.6rem', md: '2rem' }, textWrap: 'balance' }}>
                {dict.publicHome.eligibilityTitle}
              </Typography>
              <Typography variant="body1" color="text.secondary" sx={{ mt: 1.25, mb: 3 }}>
                {dict.publicHome.eligibilitySubtitle}
              </Typography>
              <Stack spacing={1.75}>
                {eligibilityItems.map((item) => (
                  <Stack key={item} direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
                    <CheckCircleOutlineIcon sx={{ color: DESIGN_TOKENS.colors.brandPrimary, mt: 0.25, fontSize: 20 }} />
                    <Typography variant="body2">{item}</Typography>
                  </Stack>
                ))}
              </Stack>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Individual vs Company Accounts & Wellbeing Teaser */}
      <Container maxWidth="lg" sx={{ py: { xs: 6, md: 9 } }}>
        <Typography variant="h2" sx={{ fontSize: { xs: '1.6rem', md: '2rem' }, mb: 3.5, textWrap: 'balance' }}>
          {dict.publicHome.accountSplitTitle}
        </Typography>

        <Grid container spacing={3} sx={{ mb: 6 }}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent sx={{ p: 3.5 }}>
                <Typography variant="h5" sx={{ mb: 1.5 }}>
                  {dict.publicHome.indCardTitle}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                  {dict.publicHome.indCardDesc}
                </Typography>
                <Button component={RouterLink} to="/auth/register" variant="outlined">
                  {dict.nav.register}
                </Button>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Card variant="outlined" sx={{ height: '100%' }}>
              <CardContent sx={{ p: 3.5 }}>
                <Typography variant="h5" sx={{ mb: 1.5 }}>
                  {dict.publicHome.compCardTitle}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                  {dict.publicHome.compCardDesc}
                </Typography>
                <Button component={RouterLink} to="/auth/register?type=COMPANY" variant="outlined">
                  {dict.nav.register}
                </Button>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        <Divider sx={{ mb: 6 }} />

        <Grid container spacing={4} sx={{ alignItems: "center" }}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Typography variant="h3" sx={{ fontSize: { xs: '1.45rem', md: '1.75rem' }, mb: 1.5 }}>
              {dict.publicHome.wellbeingTeaserTitle}
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
              {dict.publicHome.wellbeingTeaserDesc}
            </Typography>
            <Button
              component={RouterLink}
              to="/wellbeing"
              variant="contained"
              endIcon={<ArrowForwardIcon />}
            >
              {dict.publicHome.wellbeingTeaserCta}
            </Button>
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <Box
              sx={{
                borderRadius: 3,
                overflow: 'hidden',
                border: '1px solid',
                borderColor: 'divider',
                aspectRatio: '16 / 9',
                backgroundColor: '#E2E8F0',
              }}
            >
              <Box
                component="img"
                src={BRAND_ASSETS.wellbeingBanner}
                alt="Applicant reviewing cross-border employment and travel documents"
                referrerPolicy="no-referrer"
                sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            </Box>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
}
