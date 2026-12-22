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
  CheckCircleOutlined as CheckCircleOutlineIcon,
  DescriptionOutlined as DescriptionOutlinedIcon,
  ExpandMore as ExpandMoreIcon,
  HealthAndSafetyOutlined as HealthAndSafetyOutlinedIcon,
  HelpOutlineOutlined as HelpOutlineOutlinedIcon,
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
import { selectLocalizedStringList, selectLocalizedText } from '../../utilities/localizeRecord';
import { useAuthModal } from '../authentication/AuthModal';

const GUIDE_THEMES = [
  {
    icon: <AssignmentTurnedInOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    iconBg: '#E3F0F8',
    iconColor: '#1E5B7D',
    surface: '#FFFFFF',
    border: '#DCE6EE',
    bulletColor: '#256789',
  },
  {
    icon: <ShieldOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    iconBg: '#E2F3EB',
    iconColor: '#1A6B4A',
    surface: '#FFFFFF',
    border: '#D9EAE2',
    bulletColor: '#1F7A54',
  },
  {
    icon: <HealthAndSafetyOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    iconBg: '#FAECD8',
    iconColor: '#9A5B13',
    surface: '#FFFDF9',
    border: '#EFE2CE',
    bulletColor: '#A66318',
  },
  {
    icon: <SupportAgentOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
    iconBg: '#FAE6E5',
    iconColor: '#B42318',
    surface: '#FFFDFC',
    border: '#F0DCDA',
    bulletColor: '#B42318',
  },
];

function WellbeingGuidesSection() {
  const { dict, language } = useLocalization();
  const { data: articles = [], isLoading, error, refetch } = useQuery({
    queryKey: citizenQueryKeys.publicWellbeing(language),
    queryFn: ({ signal }) => citizenApi.getWellbeingContent(signal, language),
  });

  // Ensure balanced rows with zero orphan cards (2-up for 2 or 4 items, 3-up for 3 or 6)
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
              fontSize: { xs: '1.35rem', md: '1.65rem' },
              fontWeight: 700,
              color: DESIGN_TOKENS.colors.inkPrimary,
              letterSpacing: '-0.025em',
              lineHeight: 1.2,
            }}
          >
            {dict.publicHome.wellbeingTeaserTitle}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {dict.publicHome.wellbeingTeaserDesc}
          </Typography>
        </Box>
        <MuiLink
          component={RouterLink}
          to="/wellbeing"
          underline="hover"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.5,
            minHeight: 40,
            px: 1.5,
            borderRadius: '10px',
            backgroundColor: '#EAF3F8',
            fontSize: '0.85rem',
            fontWeight: 600,
            color: DESIGN_TOKENS.colors.brandPrimaryDark,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            transition: 'background-color 160ms ease',
            '& svg': { transition: 'transform 160ms ease' },
            '&:hover': { backgroundColor: '#DCEBF4', textDecoration: 'none' },
            '&:hover svg': { transform: 'translateX(2px)' },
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
        <Typography variant="body2" color="text.secondary">
          {dict.common.noData}
        </Typography>
      ) : (
        <Grid container spacing={2} sx={{ alignItems: 'stretch' }}>
          {articles.map((article, idx) => {
            const theme = GUIDE_THEMES[idx % GUIDE_THEMES.length];
            const points = selectLocalizedStringList(language, {
              en: article.pointsEn,
              bn: article.pointsBn,
              sr: article.pointsSr,
            });
            return (
              <Grid key={article.articleId} size={{ xs: 12, md: mdCols }}>
                <Box
                  sx={{
                    height: '100%',
                    p: { xs: 2.25, sm: 2.75 },
                    borderRadius: '18px',
                    backgroundColor: theme.surface,
                    border: `1px solid ${theme.border}`,
                    display: 'flex',
                    flexDirection: 'column',
                    transition: 'border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease',
                    '&:hover': {
                      boxShadow: '0 14px 28px -22px rgba(15, 23, 42, 0.22)',
                      transform: 'translateY(-1px)',
                    },
                  }}
                >
                  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start', mb: 1.25 }}>
                    <Box
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: '12px',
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
                          fontSize: '0.9875rem',
                          fontWeight: 700,
                          color: DESIGN_TOKENS.colors.inkPrimary,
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
                        color="text.secondary"
                        sx={{
                          mt: 0.45,
                          lineHeight: 1.5,
                          fontSize: '0.85rem',
                        }}
                      >
                        {selectLocalizedText(language, {
                          en: article.summaryEn,
                          bn: article.summaryBn,
                          sr: article.summarySr,
                        })}
                      </Typography>
                    </Box>
                  </Stack>

                  {points.length > 0 && (
                    <Stack
                      spacing={0.85}
                      sx={{
                        mt: 'auto',
                        pt: 1.75,
                        borderTop: '1px solid rgba(15, 23, 42, 0.06)',
                      }}
                    >
                      {points.slice(0, 2).map((point) => (
                        <Stack key={point} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                          <CheckCircleOutlineIcon
                            sx={{
                              fontSize: 15,
                              color: theme.bulletColor,
                              mt: 0.3,
                              flexShrink: 0,
                            }}
                            aria-hidden="true"
                          />
                          <Typography
                            variant="body2"
                            sx={{ fontSize: '0.8375rem', lineHeight: 1.45, color: DESIGN_TOKENS.colors.inkSecondary }}
                          >
                            {point}
                          </Typography>
                        </Stack>
                      ))}
                    </Stack>
                  )}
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
      surface: '#FCF7EE',
      border: '#EFE2CD',
      iconBg: '#F6E5C8',
      iconColor: '#9A5B13',
      numColor: '#9A5B13',
      dark: false,
      icon: <StorefrontOutlinedIcon sx={{ fontSize: 21 }} aria-hidden="true" />,
    },
    {
      num: '02',
      title: dict.publicHome.step2Title,
      desc: dict.publicHome.step2Desc,
      gridCols: { xs: 12, sm: 6, lg: 7 },
      surface: '#EFF6FA',
      border: '#D8E7F0',
      iconBg: '#D8EAF5',
      iconColor: '#1E5B7D',
      numColor: '#1E5B7D',
      dark: false,
      icon: <ReceiptLongOutlinedIcon sx={{ fontSize: 21 }} aria-hidden="true" />,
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
      numColor: 'rgba(255, 255, 255, 0.78)',
      dark: true,
      icon: <VerifiedUserOutlinedIcon sx={{ fontSize: 21 }} aria-hidden="true" />,
    },
    {
      num: '04',
      title: dict.publicHome.step4Title,
      desc: dict.publicHome.step4Desc,
      gridCols: { xs: 12, sm: 6, lg: 5 },
      surface: '#EEF7F2',
      border: '#D4E9DD',
      iconBg: '#D2ECDD',
      iconColor: '#1A6B4A',
      numColor: '#1A6B4A',
      dark: false,
      icon: <TaskAltOutlinedIcon sx={{ fontSize: 21 }} aria-hidden="true" />,
    },
  ];

  const documentTiles = [
    {
      text: dict.publicHome.eligItem1,
      icon: <MenuBookOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
      iconBg: '#E3F0F8',
      iconColor: '#1E5B7D',
      surface: '#F7FBFD',
      border: '#DCE9F2',
    },
    {
      text: dict.publicHome.eligItem2,
      icon: <BadgeOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
      iconBg: '#E2F3EB',
      iconColor: '#1A6B4A',
      surface: '#F6FBF8',
      border: '#D8EBE0',
    },
    {
      text: dict.publicHome.eligItem3,
      icon: <DescriptionOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
      iconBg: '#FAECD8',
      iconColor: '#9A5B13',
      surface: '#FDFBF6',
      border: '#EFE3CE',
    },
    {
      text: dict.publicHome.eligItem4,
      icon: <VerifiedOutlinedIcon sx={{ fontSize: 20 }} aria-hidden="true" />,
      iconBg: '#EAEFFA',
      iconColor: '#3B4D8C',
      surface: '#F8F9FD',
      border: '#DFE4F4',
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
      {/* Editorial Hero with soft atmospheric tint & floating photo trust badge */}
      <Box
        id="overview"
        sx={{
          background: 'linear-gradient(180deg, #F4F8FB 0%, #FFFFFF 100%)',
          borderBottom: '1px solid #E5ECEF',
          py: { xs: 4, sm: 5.5, md: 7 },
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
                  py: 0.6,
                  mb: 2,
                  borderRadius: '10px',
                  backgroundColor: '#E8F2F8',
                  border: '1px solid #D3E4EF',
                  color: '#1C5372',
                }}
              >
                <VerifiedUserOutlinedIcon sx={{ fontSize: 15 }} aria-hidden="true" />
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 600, fontSize: '0.78rem', letterSpacing: '0.01em', lineHeight: 1.2 }}
                >
                  {dict.brand.tagline}
                </Typography>
              </Stack>

              <Typography
                variant="h1"
                sx={{
                  fontSize: { xs: '1.9rem', sm: '2.4rem', md: '2.9rem' },
                  fontWeight: 700,
                  lineHeight: 1.1,
                  letterSpacing: '-0.03em',
                  textWrap: 'balance',
                  color: DESIGN_TOKENS.colors.inkPrimary,
                  mb: 1.75,
                }}
              >
                {dict.publicHome.heroTitle}
              </Typography>

              <Typography
                variant="body1"
                color="text.secondary"
                sx={{
                  mb: 3,
                  maxWidth: 470,
                  fontSize: { xs: '0.975rem', md: '1.05rem' },
                  lineHeight: 1.55,
                }}
              >
                {dict.publicHome.heroSubtitle}
              </Typography>

              {/* Direct Country Selection + Application CTA Row */}
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.25}
                sx={{ maxWidth: 480, alignItems: 'stretch' }}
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
                  endIcon={
                    <ArrowForwardIcon
                      sx={{
                        fontSize: 18,
                        transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
                      }}
                    />
                  }
                  sx={{
                    minHeight: 50,
                    minWidth: { sm: 168 },
                    px: 3,
                    borderRadius: '11px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    '&:hover svg': { transform: 'translateX(3px)' },
                  }}
                >
                  {dict.publicHome.applicationActionLabel}
                </Button>
              </Stack>

              <Stack
                direction="row"
                spacing={2}
                useFlexGap
                sx={{ mt: 1.75, alignItems: 'center', flexWrap: 'wrap' }}
              >
                <MuiLink
                  component={RouterLink}
                  to="/auth/activate"
                  onClick={(e) => {
                    e.preventDefault();
                    openAuthModal('activate');
                  }}
                  underline="hover"
                  sx={{
                    minHeight: 40,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: DESIGN_TOKENS.colors.brandPrimary,
                    '& svg': {
                      flexShrink: 0,
                      transition: 'transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
                    },
                    '&:hover svg': { transform: 'translateX(2px)' },
                  }}
                >
                  <Box component="span">{dict.publicHome.heroClaimLink}</Box>
                  <ArrowForwardIcon sx={{ fontSize: 15 }} aria-hidden="true" />
                </MuiLink>
              </Stack>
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
                  boxShadow: '0 24px 48px -26px rgba(15, 23, 42, 0.28)',
                  backgroundColor: DESIGN_TOKENS.colors.brandPrimaryLight,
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
                {/* Crisp floating trust summary bar inside photo frame */}
                <Box
                  sx={{
                    position: 'absolute',
                    left: 14,
                    right: 14,
                    bottom: 14,
                    px: 1.75,
                    py: 1.15,
                    borderRadius: '13px',
                    backgroundColor: 'rgba(255, 255, 255, 0.92)',
                    backdropFilter: 'blur(12px)',
                    border: '1px solid rgba(255, 255, 255, 0.75)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                  }}
                >
                  <Stack direction="row" spacing={1.15} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <Box
                      sx={{
                        width: 30,
                        height: 30,
                        borderRadius: '9px',
                        backgroundColor: '#E2F3EB',
                        color: '#1A6B4A',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <TaskAltOutlinedIcon sx={{ fontSize: 17 }} aria-hidden="true" />
                    </Box>
                    <Typography
                      variant="caption"
                      noWrap
                      sx={{
                        fontWeight: 600,
                        fontSize: '0.8125rem',
                        color: DESIGN_TOKENS.colors.inkPrimary,
                      }}
                    >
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

      {/* Asymmetric Color-Harmonized Bento Grid — 5+7 / 7+5 */}
      <Box
        id="how-it-works"
        sx={{
          backgroundColor: '#F3F6F8',
          borderBottom: '1px solid #E5ECEF',
          py: { xs: 4.5, md: 6.5 },
        }}
      >
        <Container maxWidth="lg">
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            sx={{
              alignItems: { xs: 'flex-start', sm: 'baseline' },
              justifyContent: 'space-between',
              mb: 3,
            }}
          >
            <Typography
              variant="h2"
              sx={{
                fontSize: { xs: '1.35rem', md: '1.65rem' },
                fontWeight: 700,
                letterSpacing: '-0.025em',
                color: DESIGN_TOKENS.colors.inkPrimary,
              }}
            >
              {dict.publicHome.servicesTitle}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {dict.publicHome.servicesSubtitle}
            </Typography>
          </Stack>

          <Grid container spacing={2}>
            {bentoSteps.map((step, index) => (
              <Grid key={step.num} size={step.gridCols}>
                <Box
                  sx={{
                    height: '100%',
                    p: { xs: 2.5, md: 3 },
                    borderRadius: '20px',
                    background: step.surface,
                    border: `1px solid ${step.border}`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    minHeight: { xs: 158, md: 178 },
                    transition: 'transform 180ms ease, box-shadow 180ms ease',
                    '&:hover': {
                      transform: 'translateY(-2px)',
                      boxShadow: step.dark
                        ? '0 18px 34px -22px rgba(27, 78, 104, 0.55)'
                        : '0 14px 28px -22px rgba(15, 23, 42, 0.2)',
                    },
                  }}
                >
                  <Stack
                    direction="row"
                    sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}
                  >
                    <Box
                      sx={{
                        width: 42,
                        height: 42,
                        borderRadius: '12px',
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
                        color: step.numColor,
                        letterSpacing: '0.04em',
                      }}
                    >
                      {toLocaleDigits(index + 1, language).padStart(2, '0')}
                    </Typography>
                  </Stack>

                  <Box>
                    <Typography
                      variant="h6"
                      sx={{
                        fontSize: '1.05rem',
                        fontWeight: 700,
                        lineHeight: 1.25,
                        color: step.dark ? '#FFFFFF' : DESIGN_TOKENS.colors.inkPrimary,
                        mb: 0.65,
                      }}
                    >
                      {step.title.replace(/^[0-9\u09E6-\u09EF]+\.\s*/, '')}
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{
                        lineHeight: 1.5,
                        fontSize: '0.8875rem',
                        color: step.dark ? 'rgba(255, 255, 255, 0.84)' : DESIGN_TOKENS.colors.inkSecondary,
                        maxWidth: 440,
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

      {/* Required Documents — Photo + Color-Coded 2x2 Bento Document Tiles */}
      <Box
        id="eligibility"
        sx={{
          backgroundColor: '#FFFFFF',
          borderBottom: '1px solid #E5ECEF',
          py: { xs: 4.5, md: 6.5 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 3.5, md: 5 }} sx={{ alignItems: 'center' }}>
            <Grid size={{ xs: 12, md: 5 }}>
              <Box
                sx={{
                  width: '100%',
                  aspectRatio: '4 / 3',
                  borderRadius: '20px',
                  overflow: 'hidden',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  boxShadow: '0 20px 40px -28px rgba(15, 23, 42, 0.24)',
                  backgroundColor: DESIGN_TOKENS.colors.sectionAltSurface,
                }}
              >
                <Box
                  component="img"
                  src={BRAND_ASSETS.officeCoordination}
                  alt={dict.publicHome.officeImageAlt}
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

            <Grid size={{ xs: 12, md: 7 }}>
              <Typography
                variant="h2"
                sx={{
                  fontSize: { xs: '1.35rem', md: '1.65rem' },
                  fontWeight: 700,
                  letterSpacing: '-0.025em',
                  color: DESIGN_TOKENS.colors.inkPrimary,
                }}
              >
                {dict.publicHome.eligibilityTitle}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2.5 }}>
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
                          borderRadius: '11px',
                          backgroundColor: item.iconBg,
                          color: item.iconColor,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {item.icon}
                      </Box>
                      <Typography
                        variant="body2"
                        sx={{
                          fontSize: '0.8875rem',
                          fontWeight: 600,
                          lineHeight: 1.45,
                          color: DESIGN_TOKENS.colors.inkPrimary,
                        }}
                      >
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

      {/* Guidance & FAQ — Color-Coded 2x2 Bento + Quick Help + Hairline Accordions */}
      <Box
        id="wellbeing"
        sx={{
          backgroundColor: '#F3F6F8',
          py: { xs: 4.5, md: 6.5 },
        }}
      >
        <Container maxWidth="lg">
          <WellbeingGuidesSection />

          <Box
            id="faq"
            sx={{
              mt: { xs: 5, md: 6.5 },
              pt: { xs: 4.5, md: 6 },
              borderTop: '1px solid #DFE7EB',
            }}
          >
            <Grid container spacing={{ xs: 3, lg: 4.5 }} sx={{ alignItems: 'flex-start' }}>
              <Grid size={{ xs: 12, lg: 4 }}>
                <Typography
                  variant="h2"
                  sx={{
                    fontSize: { xs: '1.35rem', md: '1.65rem' },
                    fontWeight: 700,
                    letterSpacing: '-0.025em',
                    color: DESIGN_TOKENS.colors.inkPrimary,
                  }}
                >
                  {dict.publicHome.faqTitle}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, lineHeight: 1.55 }}>
                  {dict.publicHome.faqSubtitle}
                </Typography>

                {/* Compact Quick-Action Bento Box */}
                <Box
                  sx={{
                    mt: 2.5,
                    p: 2.25,
                    borderRadius: '16px',
                    backgroundColor: '#EAF3F8',
                    border: '1px solid #D5E5EF',
                  }}
                >
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mb: 1.25 }}>
                    <Box
                      sx={{
                        width: 34,
                        height: 34,
                        borderRadius: '10px',
                        backgroundColor: '#FFFFFF',
                        color: DESIGN_TOKENS.colors.brandPrimaryDark,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <HelpOutlineOutlinedIcon sx={{ fontSize: 19 }} aria-hidden="true" />
                    </Box>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#173E54' }}>
                      {dict.nav.wellbeing}
                    </Typography>
                  </Stack>
                  <MuiLink
                    component={RouterLink}
                    to="/wellbeing"
                    underline="hover"
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.5,
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      color: DESIGN_TOKENS.colors.brandPrimaryDark,
                    }}
                  >
                    <span>{dict.publicHome.wellbeingTeaserCta}</span>
                    <ArrowForwardIcon sx={{ fontSize: 15 }} aria-hidden="true" />
                  </MuiLink>
                </Box>
              </Grid>

              <Grid size={{ xs: 12, lg: 8 }}>
                <Box
                  sx={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '18px',
                    border: '1px solid #DCE5EA',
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
                        expandIcon={
                          <ExpandMoreIcon
                            sx={{
                              color: DESIGN_TOKENS.colors.inkSecondary,
                              fontSize: 20,
                            }}
                          />
                        }
                        sx={{
                          minHeight: 54,
                          px: { xs: 2.25, sm: 2.75 },
                          py: 0.5,
                          '& .MuiAccordionSummary-content': { my: 1.25 },
                        }}
                      >
                        <Typography
                          variant="subtitle1"
                          sx={{ fontSize: '0.9375rem', fontWeight: 600, color: DESIGN_TOKENS.colors.inkPrimary }}
                        >
                          {faq.q}
                        </Typography>
                      </AccordionSummary>
                      <AccordionDetails sx={{ px: { xs: 2.25, sm: 2.75 }, pb: 2.25, pt: 0 }}>
                        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6, fontSize: '0.8875rem' }}>
                          {faq.a}
                        </Typography>
                      </AccordionDetails>
                    </Accordion>
                  ))}
                </Box>
              </Grid>
            </Grid>
          </Box>
        </Container>
      </Box>
    </Box>
  );
}
