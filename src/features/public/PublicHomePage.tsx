import React, { useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Button,
  Card,
  CardContent,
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
  AccountBalanceOutlined as AccountBalanceOutlinedIcon,
  ArrowForward as ArrowForwardIcon,
  AssignmentTurnedInOutlined as AssignmentTurnedInOutlinedIcon,
  BadgeOutlined as BadgeOutlinedIcon,
  DescriptionOutlined as DescriptionOutlinedIcon,
  ExpandMore as ExpandMoreIcon,
  FactCheckOutlined as FactCheckOutlinedIcon,
  GavelOutlined as GavelOutlinedIcon,
  MenuBookOutlined as MenuBookOutlinedIcon,
  PublicOutlined as PublicOutlinedIcon,
  StorefrontOutlined as StorefrontOutlinedIcon,
  SyncAltOutlined as SyncAltOutlinedIcon,
  TaskAltOutlined as TaskAltOutlinedIcon,
  TranslateOutlined as TranslateOutlinedIcon,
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

const GUIDE_ICONS = [
  <VerifiedUserOutlinedIcon key="shield" sx={{ fontSize: 20, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
  <AssignmentTurnedInOutlinedIcon key="assign" sx={{ fontSize: 20, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
  <GavelOutlinedIcon key="gavel" sx={{ fontSize: 20, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
];

const interactiveCardSx = {
  height: '100%',
  borderRadius: '12px',
  border: '1px solid',
  borderColor: DESIGN_TOKENS.colors.border,
  backgroundColor: DESIGN_TOKENS.colors.surface,
  transition:
    'transform 200ms cubic-bezier(0.16, 1, 0.3, 1), border-color 200ms ease, box-shadow 220ms ease',
  '&:hover': {
    transform: 'translateY(-3px)',
    borderColor: DESIGN_TOKENS.colors.brandPrimary,
    boxShadow: '0 14px 32px -16px rgba(53, 107, 138, 0.18)',
  },
} as const;

function WellbeingGuidesSection() {
  const { dict, language } = useLocalization();
  const { data: articles = [], isLoading, error, refetch } = useQuery({
    queryKey: citizenQueryKeys.publicWellbeing(language),
    queryFn: ({ signal }) => citizenApi.getWellbeingContent(signal, language),
  });

  const mdCols = articles.length === 2 ? 6 : 4;

  return (
    <Box
      sx={{
        mt: { xs: 5, md: 7 },
        pt: { xs: 4.5, md: 6 },
        borderTop: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{
          alignItems: { xs: 'flex-start', sm: 'flex-end' },
          justifyContent: 'space-between',
          mb: 3.5,
        }}
      >
        <Box>
          <Typography
            variant="h3"
            component="h3"
            sx={{
              fontSize: { xs: '1.25rem', md: '1.5rem' },
              fontWeight: 700,
              color: DESIGN_TOKENS.colors.inkPrimary,
              letterSpacing: '-0.015em',
            }}
          >
            {dict.wellbeing.title}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, maxWidth: 660 }}>
            {dict.wellbeing.subtitle}
          </Typography>
        </Box>
        <MuiLink
          component={RouterLink}
          to="/wellbeing"
          underline="none"
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.75,
            minHeight: 40,
            fontSize: '0.9375rem',
            fontWeight: 600,
            color: DESIGN_TOKENS.colors.brandPrimary,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            '& svg': {
              transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            },
            '&:hover svg': { transform: 'translateX(4px)' },
          }}
        >
          {dict.publicHome.wellbeingTeaserCta}
          <ArrowForwardIcon sx={{ fontSize: 17 }} aria-hidden="true" />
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
        <Grid container spacing={2.5} sx={{ alignItems: 'stretch' }}>
          {articles.map((article, idx) => {
            const points = selectLocalizedStringList(language, {
              en: article.pointsEn,
              bn: article.pointsBn,
              sr: article.pointsSr,
            });
            return (
              <Grid key={article.articleId} size={{ xs: 12, md: mdCols }}>
                <Card variant="outlined" sx={interactiveCardSx}>
                  <CardContent
                    sx={{
                      p: { xs: 2.5, sm: 3 },
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <Box
                      aria-hidden="true"
                      sx={{
                        width: 40,
                        height: 40,
                        borderRadius: '10px',
                        backgroundColor: DESIGN_TOKENS.colors.brandPrimaryLight,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        mb: 2,
                        flexShrink: 0,
                      }}
                    >
                      {GUIDE_ICONS[idx % GUIDE_ICONS.length]}
                    </Box>
                    <Typography
                      variant="h6"
                      sx={{
                        fontSize: '1.0625rem',
                        fontWeight: 700,
                        color: DESIGN_TOKENS.colors.inkPrimary,
                        lineHeight: 1.35,
                        mb: 1.25,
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
                        lineHeight: 1.68,
                        fontSize: '0.9125rem',
                        flexGrow: 1,
                      }}
                    >
                      {selectLocalizedText(language, {
                        en: article.summaryEn,
                        bn: article.summaryBn,
                        sr: article.summarySr,
                      })}
                    </Typography>
                    {points.length > 0 && (
                      <Stack spacing={0.85} sx={{ mt: 2, pt: 1.75, borderTop: '1px solid', borderColor: 'divider' }}>
                        {points.slice(0, 3).map((point) => (
                          <Stack key={point} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                            <TaskAltOutlinedIcon
                              sx={{ fontSize: 16, color: DESIGN_TOKENS.colors.brandPrimary, mt: 0.3, flexShrink: 0 }}
                              aria-hidden="true"
                            />
                            <Typography variant="body2" sx={{ fontSize: '0.875rem', lineHeight: 1.5 }}>
                              {point}
                            </Typography>
                          </Stack>
                        ))}
                      </Stack>
                    )}
                  </CardContent>
                </Card>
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

  const trustPoints = [
    {
      label: dict.publicHome.trustPoint1Label,
      value: dict.publicHome.trustPoint1Value,
      icon: <AccountBalanceOutlinedIcon sx={{ fontSize: 19, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
    {
      label: dict.publicHome.trustPoint2Label,
      value: dict.publicHome.trustPoint2Value,
      icon: <SyncAltOutlinedIcon sx={{ fontSize: 19, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
    {
      label: dict.publicHome.trustPoint3Label,
      value: dict.publicHome.trustPoint3Value,
      icon: <VerifiedUserOutlinedIcon sx={{ fontSize: 19, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
    {
      label: dict.publicHome.trustPoint4Label,
      value: dict.publicHome.trustPoint4Value,
      icon: <TranslateOutlinedIcon sx={{ fontSize: 19, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
  ];

  const steps = [
    {
      num: '01',
      title: dict.publicHome.step1Title,
      desc: dict.publicHome.step1Desc,
      icon: <StorefrontOutlinedIcon sx={{ fontSize: 21, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
    {
      num: '02',
      title: dict.publicHome.step2Title,
      desc: dict.publicHome.step2Desc,
      icon: <AccountBalanceOutlinedIcon sx={{ fontSize: 21, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
    {
      num: '03',
      title: dict.publicHome.step3Title,
      desc: dict.publicHome.step3Desc,
      icon: <FactCheckOutlinedIcon sx={{ fontSize: 21, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
    {
      num: '04',
      title: dict.publicHome.step4Title,
      desc: dict.publicHome.step4Desc,
      icon: <TaskAltOutlinedIcon sx={{ fontSize: 21, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
  ];

  const eligibilityItems = [
    {
      text: dict.publicHome.eligItem1,
      icon: <MenuBookOutlinedIcon sx={{ fontSize: 19, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
    {
      text: dict.publicHome.eligItem2,
      icon: <BadgeOutlinedIcon sx={{ fontSize: 19, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
    {
      text: dict.publicHome.eligItem3,
      icon: <DescriptionOutlinedIcon sx={{ fontSize: 19, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
    },
    {
      text: dict.publicHome.eligItem4,
      icon: <VerifiedOutlinedIcon sx={{ fontSize: 19, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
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
      {/* Hero Section */}
      <Box
        id="overview"
        sx={{
          backgroundColor: DESIGN_TOKENS.colors.surface,
          borderBottom: '1px solid',
          borderColor: 'divider',
          py: { xs: 3, sm: 4.5, md: 6.5 },
        }}
      >
        <Container maxWidth="lg">
          <Box
            sx={{
              background: `linear-gradient(155deg, ${DESIGN_TOKENS.colors.heroSurface} 0%, #F4F7F6 100%)`,
              borderRadius: { xs: '14px', md: '18px' },
              border: '1px solid',
              borderColor: DESIGN_TOKENS.colors.border,
              boxShadow: '0 14px 40px -24px rgba(23, 43, 54, 0.16)',
              p: { xs: 2.75, sm: 4.5, md: 6 },
            }}
          >
            <Grid container spacing={{ xs: 3.5, md: 5 }} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, lg: 7 }} className="ow-fade-rise">
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
                  <VerifiedUserOutlinedIcon
                    sx={{ fontSize: 18, color: DESIGN_TOKENS.colors.brandPrimary, flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <Typography
                    variant="body2"
                    sx={{
                      color: DESIGN_TOKENS.colors.brandPrimary,
                      fontWeight: 600,
                      fontSize: '0.875rem',
                    }}
                  >
                    {dict.brand.tagline}
                  </Typography>
                </Stack>

                <Typography
                  variant="h1"
                  sx={{
                    fontSize: { xs: '1.6875rem', sm: '2.15rem', md: '2.625rem' },
                    fontWeight: 700,
                    lineHeight: { xs: 1.24, sm: 1.18 },
                    letterSpacing: '-0.025em',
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
                  sx={{ mb: 3.5, maxWidth: 600, lineHeight: 1.68 }}
                >
                  {dict.publicHome.heroSubtitle}
                </Typography>

                {/* Primary Hero Control Bar: Country Selection (RS only) + Application */}
                <Box
                  sx={{
                    maxWidth: 560,
                    p: 1.25,
                    borderRadius: '12px',
                    backgroundColor: DESIGN_TOKENS.colors.surface,
                    border: '1px solid',
                    borderColor: DESIGN_TOKENS.colors.border,
                    boxShadow: '0 8px 24px -14px rgba(23, 43, 54, 0.16)',
                  }}
                >
                  <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1.25}
                    sx={{ alignItems: { xs: 'stretch', sm: 'center' } }}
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
                            sx={{ mr: 1, fontSize: 20, color: DESIGN_TOKENS.colors.brandPrimary }}
                            aria-hidden="true"
                          />
                        }
                        sx={{
                          backgroundColor: DESIGN_TOKENS.colors.surface,
                          minHeight: 50,
                          borderRadius: '8px',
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
                            transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                          }}
                        />
                      }
                      sx={{
                        minHeight: 50,
                        minWidth: { sm: 196 },
                        px: 3,
                        borderRadius: '8px',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        '&:hover svg': { transform: 'translateX(3px)' },
                      }}
                    >
                      {dict.publicHome.applicationActionLabel}
                    </Button>
                  </Stack>
                </Box>

                <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, fontSize: '0.84rem' }}>
                  {dict.publicHome.countrySelectionDesc}
                </Typography>

                <Box sx={{ mt: 1.5 }}>
                  <MuiLink
                    component={RouterLink}
                    to="/auth/activate"
                    onClick={(e) => {
                      e.preventDefault();
                      openAuthModal('activate');
                    }}
                    underline="hover"
                    sx={{
                      minHeight: DESIGN_TOKENS.controls.touchTargetMin,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.75,
                      fontSize: '0.9375rem',
                      fontWeight: 600,
                      lineHeight: 1.4,
                      color: DESIGN_TOKENS.colors.brandPrimary,
                      '& svg': {
                        flexShrink: 0,
                        transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                      },
                      '&:hover svg': { transform: 'translateX(3px)' },
                    }}
                  >
                    <Box component="span">{dict.publicHome.heroClaimLink}</Box>
                    <ArrowForwardIcon sx={{ fontSize: 16 }} aria-hidden="true" />
                  </MuiLink>
                </Box>
              </Grid>

              <Grid size={{ xs: 12, lg: 5 }} className="ow-fade-rise-delay-1">
                <Box
                  sx={{
                    width: '100%',
                    aspectRatio: { xs: '16 / 10', lg: '4 / 3' },
                    borderRadius: '14px',
                    overflow: 'hidden',
                    border: '1px solid rgba(53, 107, 138, 0.16)',
                    boxShadow: '0 20px 44px -22px rgba(53, 107, 138, 0.28)',
                    backgroundColor: DESIGN_TOKENS.colors.brandPrimaryLight,
                    '&:hover img': {
                      transform: 'scale(1.025)',
                    },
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
                      transition: 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  />
                </Box>
              </Grid>
            </Grid>

            {/* 4-Column Trust Strip */}
            <Grid
              container
              spacing={{ xs: 2, md: 3 }}
              className="ow-fade-rise-delay-2"
              sx={{
                mt: { xs: 3.5, md: 5 },
                pt: { xs: 3, md: 3.5 },
                borderTop: '1px solid',
                borderColor: DESIGN_TOKENS.colors.border,
              }}
            >
              {trustPoints.map((pt) => (
                <Grid key={pt.label} size={{ xs: 12, sm: 6, lg: 3 }}>
                  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start', minWidth: 0 }}>
                    <Box
                      aria-hidden="true"
                      sx={{
                        width: 36,
                        height: 36,
                        mt: 0.2,
                        borderRadius: '9px',
                        backgroundColor: DESIGN_TOKENS.colors.surface,
                        border: '1px solid',
                        borderColor: DESIGN_TOKENS.colors.border,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {pt.icon}
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ fontWeight: 500, fontSize: '0.8125rem', lineHeight: 1.3 }}
                      >
                        {pt.label}
                      </Typography>
                      <Typography
                        variant="subtitle1"
                        sx={{
                          mt: 0.25,
                          fontWeight: 600,
                          fontSize: '0.925rem',
                          lineHeight: 1.35,
                          color: DESIGN_TOKENS.colors.inkPrimary,
                        }}
                      >
                        {pt.value}
                      </Typography>
                    </Box>
                  </Stack>
                </Grid>
              ))}
            </Grid>
          </Box>
        </Container>
      </Box>

      {/* Office-Led 4-Stage Process Timeline */}
      <Container id="how-it-works" maxWidth="lg" sx={{ py: { xs: 6, md: 9 } }}>
        <Box sx={{ maxWidth: 680, mb: { xs: 4, md: 5.5 } }}>
          <Typography
            variant="h2"
            sx={{
              fontSize: { xs: '1.5rem', md: '1.95rem' },
              fontWeight: 700,
              letterSpacing: '-0.02em',
              textWrap: 'balance',
              color: DESIGN_TOKENS.colors.inkPrimary,
            }}
          >
            {dict.publicHome.servicesTitle}
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mt: 1.5, lineHeight: 1.65 }}>
            {dict.publicHome.servicesSubtitle}
          </Typography>
        </Box>

        <Grid container spacing={2.5} sx={{ alignItems: 'stretch' }}>
          {steps.map((step, index) => (
            <Grid key={step.num} size={{ xs: 12, sm: 6, lg: 3 }}>
              <Card variant="outlined" sx={interactiveCardSx}>
                <CardContent
                  sx={{
                    p: 3,
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                >
                  <Stack
                    direction="row"
                    sx={{
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      mb: 2.5,
                    }}
                  >
                    <Box
                      aria-hidden="true"
                      sx={{
                        width: 44,
                        height: 44,
                        borderRadius: '10px',
                        backgroundColor: DESIGN_TOKENS.colors.brandPrimaryLight,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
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
                        fontSize: '0.875rem',
                        color: DESIGN_TOKENS.colors.brandPrimary,
                        opacity: 0.78,
                      }}
                    >
                      {toLocaleDigits(index + 1, language).padStart(2, '0')}
                    </Typography>
                  </Stack>

                  <Typography
                    variant="h6"
                    sx={{
                      fontSize: '1.0625rem',
                      fontWeight: 700,
                      lineHeight: 1.35,
                      color: DESIGN_TOKENS.colors.inkPrimary,
                      mb: 1.25,
                    }}
                  >
                    {step.title.replace(/^[0-9\u09E6-\u09EF]+\.\s*/, '')}
                  </Typography>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ lineHeight: 1.68, fontSize: '0.9125rem' }}
                  >
                    {step.desc}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Container>

      {/* Eligibility & Office Coordination */}
      <Box
        id="eligibility"
        sx={{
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
                  minHeight: { md: 380 },
                  borderRadius: '14px',
                  overflow: 'hidden',
                  border: '1px solid',
                  borderColor: 'divider',
                  boxShadow: '0 16px 36px -22px rgba(23, 43, 54, 0.25)',
                  backgroundColor: DESIGN_TOKENS.colors.sectionAltSurface,
                  '&:hover img': {
                    transform: 'scale(1.025)',
                  },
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
                    transition: 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                />
              </Box>
            </Grid>
            <Grid
              size={{ xs: 12, md: 7 }}
              sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}
            >
              <Typography
                variant="body2"
                sx={{ color: DESIGN_TOKENS.colors.brandPrimary, fontWeight: 600, mb: 1 }}
              >
                {dict.publicHome.eligibilityChecklistLabel}
              </Typography>
              <Typography
                variant="h2"
                sx={{
                  fontSize: { xs: '1.5rem', md: '1.95rem' },
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  textWrap: 'balance',
                  color: DESIGN_TOKENS.colors.inkPrimary,
                }}
              >
                {dict.publicHome.eligibilityTitle}
              </Typography>
              <Typography variant="body1" color="text.secondary" sx={{ mt: 1.5, mb: 3.25, lineHeight: 1.65 }}>
                {dict.publicHome.eligibilitySubtitle}
              </Typography>
              <Stack spacing={1.5}>
                {eligibilityItems.map((item) => (
                  <Box
                    key={item.text}
                    sx={{
                      p: 2,
                      borderRadius: '10px',
                      backgroundColor: DESIGN_TOKENS.colors.canvas,
                      border: '1px solid',
                      borderColor: 'divider',
                      transition:
                        'transform 180ms cubic-bezier(0.16, 1, 0.3, 1), background-color 180ms ease, border-color 180ms ease, box-shadow 180ms ease',
                      '&:hover': {
                        transform: 'translateX(3px)',
                        backgroundColor: DESIGN_TOKENS.colors.surface,
                        borderColor: DESIGN_TOKENS.colors.brandPrimary,
                        boxShadow: '0 8px 20px -14px rgba(53, 107, 138, 0.2)',
                      },
                    }}
                  >
                    <Stack direction="row" spacing={1.75} sx={{ alignItems: 'center' }}>
                      <Box
                        aria-hidden="true"
                        sx={{
                          width: 36,
                          height: 36,
                          borderRadius: '8px',
                          backgroundColor: DESIGN_TOKENS.colors.brandPrimaryLight,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {item.icon}
                      </Box>
                      <Typography variant="body1" sx={{ fontSize: '0.9625rem', lineHeight: 1.55 }}>
                        {item.text}
                      </Typography>
                    </Stack>
                  </Box>
                ))}
              </Stack>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Help, Wellbeing Guidance & Interactive FAQ Accordion */}
      <Box
        id="wellbeing"
        sx={{
          backgroundColor: DESIGN_TOKENS.colors.canvas,
          py: { xs: 6, md: 9 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 5 }} sx={{ alignItems: 'stretch' }}>
            <Grid size={{ xs: 12, lg: 5 }}>
              <Card
                variant="outlined"
                sx={{
                  ...interactiveCardSx,
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  '&:hover img': {
                    transform: 'scale(1.03)',
                  },
                }}
              >
                <Box
                  sx={{
                    overflow: 'hidden',
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    backgroundColor: DESIGN_TOKENS.colors.brandPrimaryLight,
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
                      transition: 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  />
                </Box>
                <CardContent
                  sx={{
                    p: { xs: 3, sm: 3.5 },
                    flexGrow: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <Box>
                    <Typography
                      variant="h4"
                      component="h2"
                      sx={{
                        fontSize: { xs: '1.35rem', md: '1.5rem' },
                        fontWeight: 700,
                        letterSpacing: '-0.015em',
                        color: DESIGN_TOKENS.colors.inkPrimary,
                        mb: 1.5,
                      }}
                    >
                      {dict.publicHome.wellbeingTeaserTitle}
                    </Typography>
                    <Typography variant="body1" color="text.secondary" sx={{ mb: 3, lineHeight: 1.65 }}>
                      {dict.publicHome.wellbeingTeaserDesc}
                    </Typography>
                  </Box>
                  <Box>
                    <Button
                      component={RouterLink}
                      to="/wellbeing"
                      variant="contained"
                      endIcon={
                        <ArrowForwardIcon
                          sx={{ transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                        />
                      }
                      sx={{ '&:hover svg': { transform: 'translateX(3px)' } }}
                    >
                      {dict.publicHome.wellbeingTeaserCta}
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </Grid>

            <Grid
              id="faq"
              size={{ xs: 12, lg: 7 }}
              sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}
            >
              <Box sx={{ mb: 3 }}>
                <Typography
                  variant="h2"
                  sx={{
                    fontSize: { xs: '1.5rem', md: '1.875rem' },
                    fontWeight: 700,
                    letterSpacing: '-0.02em',
                    textWrap: 'balance',
                    color: DESIGN_TOKENS.colors.inkPrimary,
                  }}
                >
                  {dict.publicHome.faqTitle}
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{ mt: 1, lineHeight: 1.6 }}>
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
                      borderRadius: '10px !important',
                      borderColor: DESIGN_TOKENS.colors.border,
                      backgroundColor: DESIGN_TOKENS.colors.surface,
                      '&:before': { display: 'none' },
                      overflow: 'hidden',
                      transition: 'border-color 180ms ease, box-shadow 180ms ease, background-color 180ms ease',
                      '&:hover': {
                        borderColor: DESIGN_TOKENS.colors.borderStrong,
                      },
                      '&.Mui-expanded': {
                        borderColor: DESIGN_TOKENS.colors.brandPrimary,
                        boxShadow: '0 8px 24px -14px rgba(53, 107, 138, 0.16)',
                      },
                    }}
                  >
                    <AccordionSummary
                      expandIcon={
                        <ExpandMoreIcon
                          sx={{
                            color: DESIGN_TOKENS.colors.brandPrimary,
                            transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
                          }}
                        />
                      }
                      sx={{
                        minHeight: 58,
                        px: 2.5,
                        py: 0.75,
                        '& .MuiAccordionSummary-content': { my: 1.25 },
                      }}
                    >
                      <Typography variant="subtitle1" sx={{ fontWeight: 600, color: DESIGN_TOKENS.colors.inkPrimary }}>
                        {faq.q}
                      </Typography>
                    </AccordionSummary>
                    <AccordionDetails sx={{ px: 2.5, pb: 2.5, pt: 0 }}>
                      <Typography variant="body1" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                        {faq.a}
                      </Typography>
                    </AccordionDetails>
                  </Accordion>
                ))}
              </Stack>
            </Grid>
          </Grid>

          {/* Full-width symmetric row for live guidance / published notices */}
          <WellbeingGuidesSection />
        </Container>
      </Box>
    </Box>
  );
}
