import React, { useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Container,
  FormControl,
  Grid,
  InputLabel,
  Link as MuiLink,
  MenuItem,
  Select,
  Stack,
  Typography,
} from '@mui/material';
import {
  ArrowForward as ArrowForwardIcon,
  AssignmentTurnedInOutlined as AssignmentTurnedInOutlinedIcon,
  BadgeOutlined as BadgeOutlinedIcon,
  DescriptionOutlined as DescriptionOutlinedIcon,
  ExpandMore as ExpandMoreIcon,
  HealthAndSafetyOutlined as HealthAndSafetyOutlinedIcon,
  MenuBookOutlined as MenuBookOutlinedIcon,
  PublicOutlined as PublicOutlinedIcon,
  ReceiptLongOutlined as ReceiptLongOutlinedIcon,
  ShieldOutlined as ShieldOutlinedIcon,
  StorefrontOutlined as StorefrontOutlinedIcon,
  SupportAgentOutlined as SupportAgentOutlinedIcon,
  TaskAltOutlined as TaskAltOutlinedIcon,
  VerifiedOutlined as VerifiedOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
} from '@mui/icons-material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useLocalization } from '../../localization/i18n';
import {
  DEFAULT_DESTINATION_COUNTRY,
  persistSelectedDestinationCountry,
  readSelectedDestinationCountry,
  type SupportedDestinationCode,
} from '../../app/configuration/destinationCountry';
import { BRAND_ASSETS } from '../../app/configuration/env';
import { citizenQueryKeys } from '../../app/configuration/queryKeys';
import { getDefaultPortalHome } from '../../app/configuration/sessionRules';
import { useAuth } from '../../app/providers/AuthProvider';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { toLocaleDigits } from '../../utilities/format';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { formatUserFacingApiError } from '../../api/contracts/runtimeValidators';
import { ErrorState, LoadingSkeleton } from '../../design-system/components/FeedbackStates';
import { selectLocalizedText } from '../../utilities/localizeRecord';
import { useAuthModal } from '../authentication/AuthModal';

const INK_PRIMARY = DESIGN_TOKENS.colors.inkPrimary;
const INK_SECONDARY = '#526470';

const GUIDE_THEMES = [
  {
    icon: <AssignmentTurnedInOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    iconBg: '#E3F0F8',
    iconColor: '#1E5B7D',
    surface: '#FFFFFF',
    border: '#DFE7EC',
  },
  {
    icon: <ShieldOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    iconBg: '#E2F3EB',
    iconColor: '#1A6B4A',
    surface: '#FFFFFF',
    border: '#DFE7EC',
  },
  {
    icon: <HealthAndSafetyOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    iconBg: '#FAECD8',
    iconColor: '#9A5B13',
    surface: '#FFFFFF',
    border: '#DFE7EC',
  },
  {
    icon: <SupportAgentOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    iconBg: '#FAE6E5',
    iconColor: '#B42318',
    surface: '#FFFFFF',
    border: '#DFE7EC',
  },
];

function WellbeingGuidesSection() {
  const { dict, language } = useLocalization();
  const { data: articles = [], isLoading, error, refetch } = useQuery({
    queryKey: citizenQueryKeys.publicWellbeing(language),
    queryFn: ({ signal }) => citizenApi.getWellbeingContent(signal, language),
  });

  // Balanced 2x2 grid for 4 items, 3-up for 3 or 6
  const mdCols = articles.length === 2 || articles.length === 4 ? 6 : 4;

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        sx={{
          alignItems: { xs: 'flex-start', sm: 'flex-end' },
          justifyContent: 'space-between',
          mb: 3,
        }}
      >
        <Box>
          <Typography
            variant="h2"
            sx={{
              fontSize: { xs: '1.35rem', md: '1.5rem' },
              fontWeight: 700,
              color: INK_PRIMARY,
              letterSpacing: '-0.02em',
              lineHeight: 1.2,
            }}
          >
            {dict.publicHome.wellbeingTeaserTitle}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.5, fontSize: '0.875rem', color: INK_SECONDARY }}>
            {dict.publicHome.wellbeingTeaserDesc}
          </Typography>
        </Box>
        <MuiLink
          component={RouterLink}
          to="/wellbeing"
          underline="none"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.5,
            minHeight: 38,
            px: 1.5,
            borderRadius: '10px',
            backgroundColor: '#E7F1F7',
            fontSize: '0.875rem',
            fontWeight: 600,
            color: DESIGN_TOKENS.colors.brandPrimaryDark,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            transition: 'background-color 160ms ease',
            '&:hover': { backgroundColor: '#DAEAF3' },
          }}
        >
          <span>{dict.publicHome.wellbeingTeaserCta}</span>
          <ArrowForwardIcon sx={{ fontSize: 16 }} aria-hidden="true" />
        </MuiLink>
      </Stack>

      {isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : error ? (
        <ErrorState message={formatUserFacingApiError(error, dict)} onRetry={() => refetch()} />
      ) : articles.length === 0 ? (
        <Typography variant="body2" sx={{ fontSize: '0.875rem', color: INK_SECONDARY }}>
          {dict.common.noData}
        </Typography>
      ) : (
        <Grid container spacing={2} sx={{ alignItems: 'stretch' }}>
          {articles.map((article, idx) => {
            const theme = GUIDE_THEMES[idx % GUIDE_THEMES.length];
            return (
              <Grid key={article.articleId} size={{ xs: 12, md: mdCols }}>
                <Box
                  component={RouterLink}
                  to="/wellbeing"
                  sx={{
                    height: '100%',
                    p: 2.5,
                    borderRadius: '16px',
                    backgroundColor: theme.surface,
                    border: `1px solid ${theme.border}`,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 1.75,
                    textDecoration: 'none',
                    transition: 'border-color 160ms ease, box-shadow 160ms ease',
                    '&:hover': {
                      borderColor: '#C5D5DF',
                      boxShadow: '0 10px 24px -20px rgba(15, 23, 42, 0.2)',
                    },
                  }}
                >
                  <Box
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: '11px',
                      backgroundColor: theme.iconBg,
                      color: theme.iconColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {theme.icon}
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography
                      variant="h6"
                      sx={{
                        fontSize: '0.95rem',
                        fontWeight: 700,
                        color: INK_PRIMARY,
                        lineHeight: 1.3,
                      }}
                    >
                      {selectLocalizedText(language, {
                        en: article.titleEn,
                        bn: article.titleBn,
                        sr: article.titleSr,
                      })}
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{
                        mt: 0.5,
                        fontSize: '0.875rem',
                        lineHeight: 1.5,
                        color: INK_SECONDARY,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {selectLocalizedText(language, {
                        en: article.summaryEn,
                        bn: article.summaryBn,
                        sr: article.summarySr,
                      })}
                    </Typography>
                  </Box>
                </Box>
              </Grid>
            );
          })}
        </Grid>
      )}
    </Box>
  );
}

export function PublicHomePage() {
  const { dict, language } = useLocalization();
  const { isAuthenticated, user } = useAuth();
  const { openAuthModal } = useAuthModal();
  const navigate = useNavigate();

  const [selectedCountry, setSelectedCountry] = useState<SupportedDestinationCode>(() =>
    readSelectedDestinationCountry()
  );

  const handleCountryChange = (nextCode: SupportedDestinationCode) => {
    setSelectedCountry(nextCode);
    persistSelectedDestinationCountry(nextCode);
  };

  const handleApplicationAction = () => {
    persistSelectedDestinationCountry(selectedCountry);
    if (isAuthenticated) {
      navigate(getDefaultPortalHome(user));
      return;
    }
    openAuthModal('login');
  };

  const bentoSteps = [
    {
      num: '01',
      title: dict.publicHome.step1Title,
      desc: dict.publicHome.step1Desc,
      gridCols: { xs: 12, sm: 6, lg: 5 },
      surface: '#FCF8F1',
      border: '#EFE3D0',
      iconBg: '#F6E6C9',
      iconColor: '#9A5B13',
      dark: false,
      icon: <StorefrontOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    },
    {
      num: '02',
      title: dict.publicHome.step2Title,
      desc: dict.publicHome.step2Desc,
      gridCols: { xs: 12, sm: 6, lg: 7 },
      surface: '#F1F7FB',
      border: '#DCE9F2',
      iconBg: '#DAEBF6',
      iconColor: '#1E5B7D',
      dark: false,
      icon: <ReceiptLongOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    },
    {
      num: '03',
      title: dict.publicHome.step3Title,
      desc: dict.publicHome.step3Desc,
      gridCols: { xs: 12, sm: 6, lg: 7 },
      surface: 'linear-gradient(135deg, #1B4E68 0%, #24637F 100%)',
      border: '#1B4E68',
      iconBg: 'rgba(255, 255, 255, 0.16)',
      iconColor: '#FFFFFF',
      dark: true,
      icon: <VerifiedUserOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    },
    {
      num: '04',
      title: dict.publicHome.step4Title,
      desc: dict.publicHome.step4Desc,
      gridCols: { xs: 12, sm: 6, lg: 5 },
      surface: '#EFF8F3',
      border: '#D6EBE0',
      iconBg: '#D4EDDF',
      iconColor: '#1A6B4A',
      dark: false,
      icon: <TaskAltOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    },
  ];

  const documentTiles = [
    {
      text: dict.publicHome.eligItem1,
      icon: <MenuBookOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
      iconBg: '#E3F0F8',
      iconColor: '#1E5B7D',
      surface: '#F8FBFD',
      border: '#DFEAF2',
    },
    {
      text: dict.publicHome.eligItem2,
      icon: <BadgeOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
      iconBg: '#E2F3EB',
      iconColor: '#1A6B4A',
      surface: '#F7FBF9',
      border: '#DCECE3',
    },
    {
      text: dict.publicHome.eligItem3,
      icon: <DescriptionOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
      iconBg: '#FAECD8',
      iconColor: '#9A5B13',
      surface: '#FDFBF7',
      border: '#F0E5D2',
    },
    {
      text: dict.publicHome.eligItem4,
      icon: <VerifiedOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
      iconBg: '#EAEFFA',
      iconColor: '#3B4D8C',
      surface: '#F9FAFD',
      border: '#E1E6F5',
    },
  ];

  const faqs = [
    { q: dict.wellbeing.faq1Q, a: dict.wellbeing.faq1A },
    { q: dict.wellbeing.faq2Q, a: dict.wellbeing.faq2A },
    { q: dict.wellbeing.faq3Q, a: dict.wellbeing.faq3A },
    { q: dict.wellbeing.faq4Q, a: dict.wellbeing.faq4A },
  ];

  return (
    <Box>
      {/* Editorial Hero */}
      <Box
        id="overview"
        sx={{
          background: 'linear-gradient(180deg, #F4F8FB 0%, #FFFFFF 100%)',
          borderBottom: '1px solid #E5ECEF',
          py: { xs: 4, sm: 5.5, md: 6.5 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 3.5, md: 5.5 }} sx={{ alignItems: 'center' }}>
            <Grid size={{ xs: 12, lg: 6 }} className="ow-fade-rise">
              <Stack
                direction="row"
                spacing={0.85}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  px: 1.35,
                  py: 0.55,
                  mb: 2,
                  borderRadius: '10px',
                  backgroundColor: '#E8F2F8',
                  color: DESIGN_TOKENS.colors.brandPrimaryDark,
                }}
              >
                <VerifiedUserOutlinedIcon sx={{ fontSize: 15 }} aria-hidden="true" />
                <Typography variant="caption" sx={{ fontWeight: 600, fontSize: '0.8rem', lineHeight: 1.2 }}>
                  {dict.brand.tagline}
                </Typography>
              </Stack>

              <Typography
                variant="h1"
                sx={{
                  fontSize: { xs: '1.9rem', sm: '2.35rem', md: '2.75rem' },
                  fontWeight: 700,
                  lineHeight: 1.12,
                  letterSpacing: '-0.03em',
                  textWrap: 'balance',
                  color: INK_PRIMARY,
                  mb: 1.75,
                }}
              >
                {dict.publicHome.heroTitle}
              </Typography>

              <Typography
                variant="body1"
                sx={{
                  mb: 3,
                  maxWidth: 460,
                  fontSize: '1rem',
                  lineHeight: 1.55,
                  color: INK_SECONDARY,
                }}
              >
                {dict.publicHome.heroSubtitle}
              </Typography>

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.25}
                sx={{ maxWidth: 470, alignItems: 'stretch' }}
              >
                <FormControl fullWidth sx={{ flex: 1 }}>
                  <InputLabel id="country-selection-label" shrink>
                    {dict.publicHome.countrySelectionLabel}
                  </InputLabel>
                  <Select
                    labelId="country-selection-label"
                    id="country-selection"
                    value={selectedCountry}
                    label={dict.publicHome.countrySelectionLabel}
                    onChange={(e) =>
                      handleCountryChange(
                        (e.target.value as SupportedDestinationCode) || DEFAULT_DESTINATION_COUNTRY
                      )
                    }
                    startAdornment={
                      <PublicOutlinedIcon
                        sx={{ mr: 1, fontSize: 19, color: DESIGN_TOKENS.colors.brandPrimary }}
                        aria-hidden="true"
                      />
                    }
                    sx={{
                      backgroundColor: '#FFFFFF',
                      minHeight: 50,
                      borderRadius: '11px',
                      fontSize: '0.9375rem',
                      fontWeight: 500,
                    }}
                  >
                    <MenuItem value="RS">{dict.common.serbiaRs}</MenuItem>
                  </Select>
                </FormControl>

                <Button
                  type="button"
                  onClick={handleApplicationAction}
                  variant="contained"
                  size="large"
                  endIcon={<ArrowForwardIcon sx={{ fontSize: 18 }} />}
                  sx={{
                    minHeight: 50,
                    minWidth: { sm: 164 },
                    px: 3,
                    borderRadius: '11px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {dict.publicHome.applicationActionLabel}
                </Button>
              </Stack>

              <Box sx={{ mt: 1.75 }}>
                <MuiLink
                  component={RouterLink}
                  to="/auth/activate"
                  onClick={(e) => {
                    e.preventDefault();
                    openAuthModal('activate');
                  }}
                  underline="hover"
                  sx={{
                    minHeight: 38,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: DESIGN_TOKENS.colors.brandPrimary,
                  }}
                >
                  <Box component="span">{dict.publicHome.heroClaimLink}</Box>
                  <ArrowForwardIcon sx={{ fontSize: 15 }} aria-hidden="true" />
                </MuiLink>
              </Box>
            </Grid>

            <Grid size={{ xs: 12, lg: 6 }} className="ow-fade-rise-delay-1">
              <Box
                sx={{
                  position: 'relative',
                  width: '100%',
                  aspectRatio: '16 / 10',
                  borderRadius: '20px',
                  overflow: 'hidden',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  boxShadow: '0 24px 48px -26px rgba(15, 23, 42, 0.26)',
                  backgroundColor: DESIGN_TOKENS.colors.brandPrimaryLight,
                }}
              >
                <Box
                  component="img"
                  src={BRAND_ASSETS.heroCorridor}
                  alt={dict.publicHome.heroImageAlt}
                  referrerPolicy="no-referrer"
                  sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                <Box
                  sx={{
                    position: 'absolute',
                    left: 14,
                    right: 14,
                    bottom: 14,
                    px: 1.75,
                    py: 1.1,
                    borderRadius: '13px',
                    backgroundColor: 'rgba(255, 255, 255, 0.92)',
                    backdropFilter: 'blur(12px)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                  }}
                >
                  <Stack direction="row" spacing={1.1} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <Box
                      sx={{
                        width: 28,
                        height: 28,
                        borderRadius: '8px',
                        backgroundColor: '#E2F3EB',
                        color: '#1A6B4A',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <TaskAltOutlinedIcon sx={{ fontSize: 16 }} aria-hidden="true" />
                    </Box>
                    <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: '0.85rem', color: INK_PRIMARY }}>
                      {dict.publicHome.trustPoint2Value}
                    </Typography>
                  </Stack>
                  <Typography
                    variant="caption"
                    noWrap
                    sx={{
                      fontWeight: 700,
                      fontSize: '0.75rem',
                      color: DESIGN_TOKENS.colors.brandPrimaryDark,
                      px: 1.1,
                      py: 0.35,
                      borderRadius: '8px',
                      backgroundColor: '#E8F2F8',
                      flexShrink: 0,
                    }}
                  >
                    {dict.common.serbiaRs}
                  </Typography>
                </Box>
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* How It Works — 5+7 / 7+5 Bento Grid */}
      <Box
        id="how-it-works"
        sx={{
          backgroundColor: '#F3F6F8',
          borderBottom: '1px solid #E5ECEF',
          py: { xs: 4.5, md: 6 },
        }}
      >
        <Container maxWidth="lg">
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            sx={{ alignItems: { xs: 'flex-start', sm: 'baseline' }, justifyContent: 'space-between', mb: 3 }}
          >
            <Typography
              variant="h2"
              sx={{ fontSize: { xs: '1.35rem', md: '1.5rem' }, fontWeight: 700, letterSpacing: '-0.02em', color: INK_PRIMARY }}
            >
              {dict.publicHome.servicesTitle}
            </Typography>
            <Typography variant="body2" sx={{ fontSize: '0.875rem', color: INK_SECONDARY }}>
              {dict.publicHome.servicesSubtitle}
            </Typography>
          </Stack>

          <Grid container spacing={2}>
            {bentoSteps.map((step, index) => (
              <Grid key={step.num} size={step.gridCols}>
                <Box
                  sx={{
                    height: '100%',
                    p: 2.75,
                    borderRadius: '18px',
                    background: step.surface,
                    border: `1px solid ${step.border}`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    minHeight: 162,
                  }}
                >
                  <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: '11px',
                        backgroundColor: step.iconBg,
                        color: step.iconColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {step.icon}
                    </Box>
                    <Typography
                      aria-hidden="true"
                      className="tabular-nums"
                      sx={{
                        fontFamily: DESIGN_TOKENS.typography.monoFont,
                        fontWeight: 700,
                        fontSize: '0.8rem',
                        color: step.dark ? 'rgba(255, 255, 255, 0.72)' : INK_SECONDARY,
                      }}
                    >
                      {toLocaleDigits(index + 1, language).padStart(2, '0')}
                    </Typography>
                  </Stack>

                  <Box>
                    <Typography
                      variant="h6"
                      sx={{
                        fontSize: '0.95rem',
                        fontWeight: 700,
                        lineHeight: 1.3,
                        color: step.dark ? '#FFFFFF' : INK_PRIMARY,
                        mb: 0.5,
                      }}
                    >
                      {step.title.replace(/^[0-9\u09E6-\u09EF]+\.\s*/, '')}
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{
                        fontSize: '0.875rem',
                        lineHeight: 1.5,
                        color: step.dark ? 'rgba(255, 255, 255, 0.85)' : INK_SECONDARY,
                      }}
                    >
                      {step.desc}
                    </Typography>
                  </Box>
                </Box>
              </Grid>
            ))}
          </Grid>
        </Container>
      </Box>

      {/* What to Bring — Photo + 2x2 Document Bento */}
      <Box
        id="eligibility"
        sx={{
          backgroundColor: '#FFFFFF',
          borderBottom: '1px solid #E5ECEF',
          py: { xs: 4.5, md: 6 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 3.5, md: 5 }} sx={{ alignItems: 'center' }}>
            <Grid size={{ xs: 12, md: 5 }}>
              <Box
                sx={{
                  width: '100%',
                  aspectRatio: '4 / 3',
                  borderRadius: '18px',
                  overflow: 'hidden',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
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

            <Grid size={{ xs: 12, md: 7 }}>
              <Typography
                variant="h2"
                sx={{ fontSize: { xs: '1.35rem', md: '1.5rem' }, fontWeight: 700, letterSpacing: '-0.02em', color: INK_PRIMARY }}
              >
                {dict.publicHome.eligibilityTitle}
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.5, mb: 2.5, fontSize: '0.875rem', color: INK_SECONDARY }}>
                {dict.publicHome.eligibilitySubtitle}
              </Typography>

              <Grid container spacing={1.5}>
                {documentTiles.map((item) => (
                  <Grid key={item.text} size={{ xs: 12, sm: 6 }}>
                    <Box
                      sx={{
                        height: '100%',
                        p: 2,
                        borderRadius: '16px',
                        backgroundColor: item.surface,
                        border: `1px solid ${item.border}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 1.25,
                      }}
                    >
                      <Box
                        sx={{
                          width: 38,
                          height: 38,
                          borderRadius: '10px',
                          backgroundColor: item.iconBg,
                          color: item.iconColor,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {item.icon}
                      </Box>
                      <Typography variant="body2" sx={{ fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.45, color: INK_PRIMARY }}>
                        {item.text}
                      </Typography>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Guidance & Clean Centered Editorial FAQ */}
      <Box
        id="wellbeing"
        sx={{
          backgroundColor: '#F3F6F8',
          py: { xs: 4.5, md: 6 },
        }}
      >
        <Container maxWidth="lg">
          <WellbeingGuidesSection />

          <Box
            id="faq"
            sx={{
              mt: { xs: 5, md: 6 },
              pt: { xs: 4.5, md: 5.5 },
              borderTop: '1px solid #DFE7EB',
              maxWidth: 780,
              mx: 'auto',
            }}
          >
            <Box sx={{ textAlign: 'center', mb: 3 }}>
              <Typography
                variant="h2"
                sx={{ fontSize: { xs: '1.35rem', md: '1.5rem' }, fontWeight: 700, letterSpacing: '-0.02em', color: INK_PRIMARY }}
              >
                {dict.publicHome.faqTitle}
              </Typography>
              <Typography variant="body2" sx={{ mt: 0.5, fontSize: '0.875rem', color: INK_SECONDARY }}>
                {dict.publicHome.faqSubtitle}
              </Typography>
            </Box>

            <Box
              sx={{
                backgroundColor: '#FFFFFF',
                borderRadius: '18px',
                border: '1px solid #DFE7EC',
                overflow: 'hidden',
              }}
            >
              {faqs.map((faq, idx) => (
                <Accordion
                  key={faq.q}
                  defaultExpanded={idx === 0}
                  elevation={0}
                  disableGutters
                  sx={{
                    backgroundColor: 'transparent',
                    borderBottom: idx < faqs.length - 1 ? '1px solid #EEF2F5' : 'none',
                    '&:before': { display: 'none' },
                  }}
                >
                  <AccordionSummary
                    expandIcon={<ExpandMoreIcon sx={{ color: INK_SECONDARY, fontSize: 20 }} />}
                    sx={{
                      minHeight: 56,
                      px: { xs: 2.25, sm: 3 },
                      '& .MuiAccordionSummary-content': { my: 1.5 },
                    }}
                  >
                    <Typography variant="subtitle1" sx={{ fontSize: '0.95rem', fontWeight: 600, color: INK_PRIMARY }}>
                      {faq.q}
                    </Typography>
                  </AccordionSummary>
                  <AccordionDetails sx={{ px: { xs: 2.25, sm: 3 }, pb: 2.25, pt: 0 }}>
                    <Typography variant="body2" sx={{ fontSize: '0.875rem', lineHeight: 1.6, color: INK_SECONDARY }}>
                      {faq.a}
                    </Typography>
                  </AccordionDetails>
                </Accordion>
              ))}
            </Box>
          </Box>
        </Container>
      </Box>
    </Box>
  );
}
