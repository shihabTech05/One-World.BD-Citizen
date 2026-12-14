import React, { useEffect } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Grid,
  Link as MuiLink,
  Stack,
  Typography,
} from '@mui/material';
import {
  ArrowForward as ArrowForwardIcon,
  BusinessOutlined as BusinessOutlinedIcon,
  CheckCircleOutlined as CheckCircleOutlineIcon,
  ExpandMore as ExpandMoreIcon,
  PersonOutlined as PersonOutlineIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useLocalization } from '../../localization/i18n';
import { BRAND_ASSETS } from '../../app/configuration/env';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { toLocaleDigits } from '../../utilities/format';
import { useAuth } from '../../app/providers/AuthProvider';
import { getDefaultPortalHome } from '../../app/configuration/sessionRules';
import { useAuthModal } from '../authentication/AuthModal';
import { WellbeingGuidesSection } from '../wellbeing/WellbeingPage';

export interface PublicHomePageProps {
  readonly initialSection?: 'overview' | 'how-it-works' | 'eligibility' | 'pathways' | 'wellbeing';
}

export function PublicHomePage({ initialSection }: PublicHomePageProps = {}) {
  const { dict, language } = useLocalization();
  const { isAuthenticated, user } = useAuth();
  const { openAuthModal } = useAuthModal();
  const navigate = useNavigate();

  useEffect(() => {
    if (!initialSection) return;
    const target = document.getElementById(initialSection);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [initialSection]);

  const handlePrimaryPortalAction = () => {
    if (isAuthenticated && user) {
      navigate(getDefaultPortalHome(user));
      return;
    }
    openAuthModal('login');
  };

  const trustPoints = [
    { label: dict.publicHome.trustPoint1Label, value: dict.publicHome.trustPoint1Value },
    { label: dict.publicHome.trustPoint2Label, value: dict.publicHome.trustPoint2Value },
    { label: dict.publicHome.trustPoint3Label, value: dict.publicHome.trustPoint3Value },
    { label: dict.publicHome.trustPoint4Label, value: dict.publicHome.trustPoint4Value },
  ];

  const steps = [
    { num: '01', title: dict.publicHome.step1Title, desc: dict.publicHome.step1Desc },
    { num: '02', title: dict.publicHome.step2Title, desc: dict.publicHome.step2Desc },
    { num: '03', title: dict.publicHome.step3Title, desc: dict.publicHome.step3Desc },
    { num: '04', title: dict.publicHome.step4Title, desc: dict.publicHome.step4Desc },
  ];

  const eligibilityItems = [
    dict.publicHome.eligItem1,
    dict.publicHome.eligItem2,
    dict.publicHome.eligItem3,
    dict.publicHome.eligItem4,
  ];

  const faqs = [
    { q: dict.wellbeing.faq1Q, a: dict.wellbeing.faq1A },
    { q: dict.wellbeing.faq2Q, a: dict.wellbeing.faq2A },
    { q: dict.wellbeing.faq3Q, a: dict.wellbeing.faq3A },
    { q: dict.wellbeing.faq4Q, a: dict.wellbeing.faq4A },
  ];

  return (
    <Box>
      {/* Section 1: Hero & Platform Overview */}
      <Box
        id="overview"
        sx={{
          scrollMarginTop: { xs: '72px', md: '84px' },
          backgroundColor: DESIGN_TOKENS.colors.surface,
          borderBottom: '1px solid',
          borderColor: 'divider',
          py: { xs: 3.5, sm: 5, md: 7 },
        }}
      >
        <Container maxWidth="lg">
          <Box
            sx={{
              backgroundColor: DESIGN_TOKENS.colors.heroSurface,
              borderRadius: { xs: `${DESIGN_TOKENS.radius.xl}px`, md: `${DESIGN_TOKENS.radius.hero}px` },
              border: '1px solid',
              borderColor: DESIGN_TOKENS.colors.border,
              p: { xs: 3, sm: 4.5, md: 6 },
            }}
          >
            <Grid container spacing={{ xs: 3.5, md: 5 }} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, lg: 7 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
                  <VerifiedUserOutlinedIcon
                    sx={{ fontSize: 18, color: DESIGN_TOKENS.colors.brandPrimary, flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <Typography
                    variant="body2"
                    sx={{
                      color: DESIGN_TOKENS.colors.brandPrimary,
                      fontWeight: 700,
                      letterSpacing: '0.01em',
                    }}
                  >
                    {dict.brand.tagline}
                  </Typography>
                </Stack>

                <Typography
                  variant="h1"
                  sx={{
                    fontSize: { xs: '1.875rem', sm: '2.25rem', md: '3rem', lg: '3.125rem' },
                    textWrap: 'balance',
                    color: DESIGN_TOKENS.colors.inkPrimary,
                    mb: 2.25,
                  }}
                >
                  {dict.publicHome.heroTitle}
                </Typography>

                <Typography
                  variant="body1"
                  color="text.secondary"
                  sx={{ mb: 3.5, maxWidth: 600 }}
                >
                  {dict.publicHome.heroSubtitle}
                </Typography>

                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1.5}
                  sx={{ alignItems: { xs: 'stretch', sm: 'center' } }}
                >
                  <Button
                    type="button"
                    onClick={handlePrimaryPortalAction}
                    variant="contained"
                    size="large"
                    endIcon={<ArrowForwardIcon />}
                  >
                    {isAuthenticated ? dict.nav.portal : dict.publicHome.heroPrimaryCta}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => openAuthModal('register')}
                    variant="outlined"
                    size="large"
                    sx={{ backgroundColor: DESIGN_TOKENS.colors.surface }}
                  >
                    {dict.publicHome.heroSecondaryCta}
                  </Button>
                </Stack>

                <Box sx={{ mt: 2 }}>
                  <MuiLink
                    component="button"
                    type="button"
                    onClick={() => openAuthModal('activate')}
                    underline="hover"
                    sx={{
                      minHeight: DESIGN_TOKENS.controls.touchTargetMin,
                      display: 'inline-flex',
                      alignItems: 'center',
                      fontSize: '0.9375rem',
                      fontWeight: 600,
                      color: DESIGN_TOKENS.colors.brandPrimary,
                      textAlign: 'left',
                    }}
                  >
                    {dict.publicHome.heroClaimLink}
                  </MuiLink>
                </Box>
              </Grid>

              <Grid size={{ xs: 12, lg: 5 }}>
                <Box
                  sx={{
                    width: '100%',
                    height: { xs: 240, sm: 320, lg: 380 },
                    borderRadius: `${DESIGN_TOKENS.radius.xl}px`,
                    overflow: 'hidden',
                    border: '1px solid',
                    borderColor: DESIGN_TOKENS.colors.borderStrong,
                    backgroundColor: DESIGN_TOKENS.colors.surface,
                  }}
                >
                  <Box
                    component="img"
                    src={BRAND_ASSETS.heroCorridor}
                    alt={dict.publicHome.heroImageAlt}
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

            {/* 4-Column Trust Strip Inside Hero */}
            <Grid
              container
              spacing={2.5}
              sx={{
                mt: { xs: 3.5, md: 4.5 },
                pt: { xs: 3, md: 3.5 },
                borderTop: '1px solid',
                borderColor: DESIGN_TOKENS.colors.borderStrong,
              }}
            >
              {trustPoints.map((pt) => (
                <Grid key={pt.label} size={{ xs: 12, sm: 6, md: 3 }}>
                  <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                    {pt.label}
                  </Typography>
                  <Typography
                    variant="subtitle1"
                    sx={{ mt: 0.35, fontWeight: 700, fontSize: '1rem', color: 'text.primary' }}
                  >
                    {pt.value}
                  </Typography>
                </Grid>
              ))}
            </Grid>
          </Box>
        </Container>
      </Box>

      {/* Section 2: Connected 4-Stage Process Timeline */}
      <Container
        id="how-it-works"
        maxWidth="lg"
        sx={{
          scrollMarginTop: { xs: '72px', md: '84px' },
          py: { xs: 6, md: 9 },
        }}
      >
        <Box sx={{ maxWidth: 700, mb: 5 }}>
          <Typography
            variant="h2"
            sx={{ fontSize: { xs: '1.75rem', md: '2.125rem' }, textWrap: 'balance' }}
          >
            {dict.publicHome.servicesTitle}
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mt: 1.5 }}>
            {dict.publicHome.servicesSubtitle}
          </Typography>
        </Box>

        <Grid container spacing={3}>
          {steps.map((step, index) => (
            <Grid key={step.num} size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card
                variant="outlined"
                sx={{
                  height: '100%',
                  position: 'relative',
                  borderRadius: `${DESIGN_TOKENS.radius.xl}px`,
                }}
              >
                <CardContent sx={{ p: 3 }}>
                  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
                    <Box
                      aria-hidden="true"
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: '50%',
                        backgroundColor: DESIGN_TOKENS.colors.brandPrimary,
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: '0.9375rem',
                        flexShrink: 0,
                      }}
                    >
                      {toLocaleDigits(index + 1, language).padStart(2, '0')}
                    </Box>
                    <Box
                      aria-hidden="true"
                      sx={{
                        flexGrow: 1,
                        height: '2px',
                        backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
                        display: { xs: 'none', lg: index < steps.length - 1 ? 'block' : 'none' },
                      }}
                    />
                  </Stack>
                  <Typography variant="h6" sx={{ fontSize: '1.0625rem', fontWeight: 700, mb: 1.25 }}>
                    {step.title.replace(/^[0-9\u09E6-\u09EF]+\.\s*/, '')}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                    {step.desc}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Container>

      {/* Section 3: Eligibility & Office Coordination */}
      <Box
        id="eligibility"
        sx={{
          scrollMarginTop: { xs: '72px', md: '84px' },
          backgroundColor: 'background.paper',
          borderTop: '1px solid',
          borderBottom: '1px solid',
          borderColor: 'divider',
          py: { xs: 6, md: 9 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 6 }} sx={{ alignItems: 'stretch' }}>
            <Grid size={{ xs: 12, md: 5 }}>
              <Box
                sx={{
                  width: '100%',
                  height: { xs: 250, md: '100%' },
                  minHeight: { md: 360 },
                  borderRadius: `${DESIGN_TOKENS.radius.xl}px`,
                  overflow: 'hidden',
                  border: '1px solid',
                  borderColor: 'divider',
                  backgroundColor: DESIGN_TOKENS.colors.sectionAltSurface,
                }}
              >
                <Box
                  component="img"
                  src={BRAND_ASSETS.officeCoordination}
                  alt={dict.publicHome.officeImageAlt}
                  referrerPolicy="no-referrer"
                  sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </Box>
            </Grid>
            <Grid size={{ xs: 12, md: 7 }} sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <Typography
                variant="body2"
                sx={{ color: DESIGN_TOKENS.colors.brandPrimary, fontWeight: 700, mb: 1 }}
              >
                {dict.publicHome.eligibilityChecklistLabel}
              </Typography>
              <Typography
                variant="h2"
                sx={{ fontSize: { xs: '1.75rem', md: '2.125rem' }, textWrap: 'balance' }}
              >
                {dict.publicHome.eligibilityTitle}
              </Typography>
              <Typography variant="body1" color="text.secondary" sx={{ mt: 1.5, mb: 3 }}>
                {dict.publicHome.eligibilitySubtitle}
              </Typography>
              <Stack spacing={1.5}>
                {eligibilityItems.map((item) => (
                  <Box
                    key={item}
                    sx={{
                      p: 2,
                      borderRadius: `${DESIGN_TOKENS.radius.lg}px`,
                      backgroundColor: DESIGN_TOKENS.colors.canvas,
                      border: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
                      <CheckCircleOutlineIcon
                        sx={{ color: DESIGN_TOKENS.colors.brandPrimary, mt: 0.25, fontSize: 20, flexShrink: 0 }}
                        aria-hidden="true"
                      />
                      <Typography variant="body1">{item}</Typography>
                    </Stack>
                  </Box>
                ))}
              </Stack>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Section 4: Account Pathways (Individual vs Authorized Company) */}
      <Container
        id="pathways"
        maxWidth="lg"
        sx={{
          scrollMarginTop: { xs: '72px', md: '84px' },
          py: { xs: 6, md: 9 },
        }}
      >
        <Typography
          variant="h2"
          sx={{ fontSize: { xs: '1.75rem', md: '2.125rem' }, mb: 4, textWrap: 'balance' }}
        >
          {dict.publicHome.accountSplitTitle}
        </Typography>

        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Card
              variant="outlined"
              sx={{
                height: '100%',
                borderRadius: `${DESIGN_TOKENS.radius.xl}px`,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <CardContent
                sx={{
                  p: { xs: 3, sm: 4 },
                  flexGrow: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <Box>
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 48,
                      height: 48,
                      borderRadius: 2,
                      backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
                      color: DESIGN_TOKENS.colors.brandPrimary,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      mb: 2,
                    }}
                  >
                    <PersonOutlineIcon />
                  </Box>
                  <Typography variant="h5" sx={{ mb: 1.5, fontWeight: 700 }}>
                    {dict.publicHome.indCardTitle}
                  </Typography>
                  <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
                    {dict.publicHome.indCardDesc}
                  </Typography>
                </Box>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <Button
                    type="button"
                    onClick={() => openAuthModal('register', { accountType: 'INDIVIDUAL' })}
                    variant="contained"
                  >
                    {dict.nav.register}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => openAuthModal('activate')}
                    variant="outlined"
                  >
                    {dict.publicHome.claimActionLabel}
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <Card
              variant="outlined"
              sx={{
                height: '100%',
                borderRadius: `${DESIGN_TOKENS.radius.xl}px`,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <CardContent
                sx={{
                  p: { xs: 3, sm: 4 },
                  flexGrow: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <Box>
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 48,
                      height: 48,
                      borderRadius: 2,
                      backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
                      color: DESIGN_TOKENS.colors.brandPrimary,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      mb: 2,
                    }}
                  >
                    <BusinessOutlinedIcon />
                  </Box>
                  <Typography variant="h5" sx={{ mb: 1.5, fontWeight: 700 }}>
                    {dict.publicHome.compCardTitle}
                  </Typography>
                  <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
                    {dict.publicHome.compCardDesc}
                  </Typography>
                </Box>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <Button
                    type="button"
                    onClick={() => openAuthModal('register', { accountType: 'COMPANY' })}
                    variant="contained"
                  >
                    {dict.nav.register}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    variant="outlined"
                  >
                    {dict.nav.signIn}
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Container>

      {/* Section 5: Integrated Applicant Wellbeing, Safe Migration Guides & FAQ */}
      <Box
        id="wellbeing"
        sx={{
          scrollMarginTop: { xs: '72px', md: '84px' },
          backgroundColor: 'background.paper',
          borderTop: '1px solid',
          borderColor: 'divider',
          py: { xs: 6, md: 9 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 5 }} sx={{ alignItems: 'center', mb: 5 }}>
            <Grid size={{ xs: 12, lg: 7 }}>
              <Typography
                variant="body2"
                sx={{ color: DESIGN_TOKENS.colors.brandPrimary, fontWeight: 700, mb: 1 }}
              >
                {dict.nav.wellbeing}
              </Typography>
              <Typography
                variant="h2"
                sx={{ fontSize: { xs: '1.75rem', md: '2.125rem' }, textWrap: 'balance', mb: 1.5 }}
              >
                {dict.wellbeing.title}
              </Typography>
              <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 640 }}>
                {dict.wellbeing.subtitle}
              </Typography>
            </Grid>
            <Grid size={{ xs: 12, lg: 5 }}>
              <Box
                sx={{
                  borderRadius: `${DESIGN_TOKENS.radius.xl}px`,
                  overflow: 'hidden',
                  border: '1px solid',
                  borderColor: 'divider',
                  backgroundColor: DESIGN_TOKENS.colors.sectionAltSurface,
                }}
              >
                <Box
                  component="img"
                  src={BRAND_ASSETS.wellbeingBanner}
                  alt={dict.publicHome.wellbeingImageAlt}
                  referrerPolicy="no-referrer"
                  sx={{
                    width: '100%',
                    aspectRatio: '16 / 9',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              </Box>
            </Grid>
          </Grid>

          {/* Live A61 Wellbeing Guidance Articles */}
          <Box sx={{ mb: 7 }}>
            <WellbeingGuidesSection embedded />
          </Box>

          {/* Interactive FAQ Accordion */}
          <Box id="faq" sx={{ scrollMarginTop: { xs: '72px', md: '84px' }, maxWidth: 920 }}>
            <Box sx={{ mb: 3 }}>
              <Typography
                variant="h2"
                sx={{ fontSize: { xs: '1.75rem', md: '2.125rem' }, textWrap: 'balance' }}
              >
                {dict.publicHome.faqTitle}
              </Typography>
              <Typography variant="body1" color="text.secondary" sx={{ mt: 1 }}>
                {dict.publicHome.faqSubtitle}
              </Typography>
            </Box>

            <Stack spacing={1.5}>
              {faqs.map((faq, idx) => (
                <Accordion
                  key={faq.q}
                  defaultExpanded={idx === 0}
                  variant="outlined"
                  disableGutters
                  sx={{
                    borderRadius: `${DESIGN_TOKENS.radius.lg}px !important`,
                    '&:before': { display: 'none' },
                    overflow: 'hidden',
                  }}
                >
                  <AccordionSummary
                    expandIcon={<ExpandMoreIcon />}
                    sx={{
                      minHeight: 56,
                      px: 2.5,
                      py: 0.75,
                      '& .MuiAccordionSummary-content': { my: 1.25 },
                    }}
                  >
                    <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                      {faq.q}
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails sx={{ px: 2.5, pb: 2.5, pt: 0 }}>
                    <Typography variant="body1" color="text.secondary">
                      {faq.a}
                    </Typography>
                  </AccordionDetails>
                </Accordion>
              ))}
            </Stack>
          </Box>
        </Container>
      </Box>
    </Box>
  );
}
