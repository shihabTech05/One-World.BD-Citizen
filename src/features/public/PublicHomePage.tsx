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
  CheckCircleOutlined as CheckCircleOutlineIcon,
  ExpandMore as ExpandMoreIcon,
  PublicOutlined as PublicOutlinedIcon,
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
              fontSize: { xs: '1.35rem', md: '1.625rem' },
              fontWeight: 700,
              color: DESIGN_TOKENS.colors.inkPrimary,
              letterSpacing: '-0.02em',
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
            fontSize: '0.875rem',
            fontWeight: 600,
            color: DESIGN_TOKENS.colors.brandPrimary,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            '& svg': { transition: 'transform 160ms ease' },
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
          {articles.map((article) => {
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
                    borderRadius: '14px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E4E9ED',
                    display: 'flex',
                    flexDirection: 'column',
                    transition: 'border-color 180ms ease, box-shadow 180ms ease',
                    '&:hover': {
                      borderColor: '#C5D3DE',
                      boxShadow: '0 8px 24px -18px rgba(15, 23, 42, 0.16)',
                    },
                  }}
                >
                  <Typography
                    variant="h6"
                    sx={{
                      fontSize: '1rem',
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
                      mt: 0.75,
                      lineHeight: 1.55,
                      fontSize: '0.875rem',
                    }}
                  >
                    {selectLocalizedText(language, {
                      en: article.summaryEn,
                      bn: article.summaryBn,
                      sr: article.summarySr,
                    })}
                  </Typography>
                  {points.length > 0 && (
                    <Stack
                      spacing={0.75}
                      sx={{
                        mt: 2,
                        pt: 1.75,
                        borderTop: '1px solid #F0F3F6',
                      }}
                    >
                      {points.slice(0, 2).map((point) => (
                        <Stack key={point} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                          <CheckCircleOutlineIcon
                            sx={{
                              fontSize: 15,
                              color: DESIGN_TOKENS.colors.brandPrimary,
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
      {/* Clean Editorial Hero — fits cleanly above the fold with zero nested box clutter */}
      <Box
        id="overview"
        sx={{
          backgroundColor: '#FFFFFF',
          borderBottom: '1px solid #EAEEF2',
          py: { xs: 4, sm: 5.5, md: 7.5 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 3.5, md: 6 }} sx={{ alignItems: 'center' }}>
            <Grid size={{ xs: 12, lg: 6 }} className="ow-fade-rise">
              <Typography
                variant="body2"
                sx={{
                  color: DESIGN_TOKENS.colors.brandPrimary,
                  fontWeight: 600,
                  fontSize: '0.8125rem',
                  letterSpacing: '0.01em',
                  mb: 1.5,
                }}
              >
                {dict.brand.tagline}
              </Typography>

              <Typography
                variant="h1"
                sx={{
                  fontSize: { xs: '1.85rem', sm: '2.35rem', md: '2.85rem' },
                  fontWeight: 700,
                  lineHeight: 1.12,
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
                  maxWidth: 480,
                  fontSize: { xs: '0.975rem', md: '1.05rem' },
                  lineHeight: 1.55,
                }}
              >
                {dict.publicHome.heroSubtitle}
              </Typography>

              {/* Direct Country Selection + Application Action Row — zero box-in-box clutter */}
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.25}
                sx={{ maxWidth: 480, alignItems: { xs: 'stretch', sm: 'stretch' } }}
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
                      borderRadius: '10px',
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
                    borderRadius: '10px',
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
                  width: '100%',
                  aspectRatio: '16 / 10',
                  borderRadius: '16px',
                  overflow: 'hidden',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  boxShadow: '0 22px 44px -26px rgba(15, 23, 42, 0.24)',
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
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Compact 4-Step Process Rail — single unified hairline surface */}
      <Box
        id="how-it-works"
        sx={{
          backgroundColor: '#F7F9FA',
          borderBottom: '1px solid #EAEEF2',
          py: { xs: 4.5, md: 6 },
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
                fontSize: { xs: '1.35rem', md: '1.625rem' },
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: DESIGN_TOKENS.colors.inkPrimary,
              }}
            >
              {dict.publicHome.servicesTitle}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {dict.publicHome.servicesSubtitle}
            </Typography>
          </Stack>

          <Box
            sx={{
              backgroundColor: '#FFFFFF',
              borderRadius: '14px',
              border: '1px solid #E4E9ED',
              overflow: 'hidden',
            }}
          >
            <Grid container>
              {steps.map((step, index) => (
                <Grid
                  key={step.num}
                  size={{ xs: 12, sm: 6, lg: 3 }}
                  sx={{
                    p: { xs: 2.25, md: 2.75 },
                    borderBottom: {
                      xs: index < 3 ? '1px solid #EEF2F5' : 'none',
                      sm: index < 2 ? '1px solid #EEF2F5' : 'none',
                      lg: 'none',
                    },
                    borderRight: {
                      sm: index % 2 === 0 ? '1px solid #EEF2F5' : 'none',
                      lg: index < 3 ? '1px solid #EEF2F5' : 'none',
                    },
                  }}
                >
                  <Typography
                    aria-hidden="true"
                    className="tabular-nums"
                    sx={{
                      fontFamily: DESIGN_TOKENS.typography.monoFont,
                      fontWeight: 700,
                      fontSize: '0.75rem',
                      color: DESIGN_TOKENS.colors.brandPrimary,
                      mb: 1,
                    }}
                  >
                    {toLocaleDigits(index + 1, language).padStart(2, '0')}
                  </Typography>
                  <Typography
                    variant="subtitle1"
                    sx={{
                      fontSize: '0.9625rem',
                      fontWeight: 700,
                      lineHeight: 1.3,
                      color: DESIGN_TOKENS.colors.inkPrimary,
                      mb: 0.65,
                    }}
                  >
                    {step.title.replace(/^[0-9\u09E6-\u09EF]+\.\s*/, '')}
                  </Typography>
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ lineHeight: 1.5, fontSize: '0.85rem' }}
                  >
                    {step.desc}
                  </Typography>
                </Grid>
              ))}
            </Grid>
          </Box>
        </Container>
      </Box>

      {/* Required Documents — clean photo + hairline checklist (zero nested boxes) */}
      <Box
        id="eligibility"
        sx={{
          backgroundColor: '#FFFFFF',
          borderBottom: '1px solid #EAEEF2',
          py: { xs: 4.5, md: 6.5 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 3.5, md: 6 }} sx={{ alignItems: 'center' }}>
            <Grid size={{ xs: 12, md: 5 }}>
              <Box
                sx={{
                  width: '100%',
                  aspectRatio: '4 / 3',
                  borderRadius: '14px',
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
                  fontSize: { xs: '1.35rem', md: '1.625rem' },
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  color: DESIGN_TOKENS.colors.inkPrimary,
                }}
              >
                {dict.publicHome.eligibilityTitle}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2.5 }}>
                {dict.publicHome.eligibilitySubtitle}
              </Typography>

              <Box sx={{ borderTop: '1px solid #EEF2F5' }}>
                {eligibilityItems.map((text) => (
                  <Stack
                    key={text}
                    direction="row"
                    spacing={1.5}
                    sx={{
                      alignItems: 'center',
                      py: 1.65,
                      borderBottom: '1px solid #EEF2F5',
                    }}
                  >
                    <CheckCircleOutlineIcon
                      sx={{ fontSize: 19, color: DESIGN_TOKENS.colors.brandPrimary, flexShrink: 0 }}
                      aria-hidden="true"
                    />
                    <Typography variant="body1" sx={{ fontSize: '0.9375rem', lineHeight: 1.45, color: DESIGN_TOKENS.colors.inkPrimary }}>
                      {text}
                    </Typography>
                  </Stack>
                ))}
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* Guidance & FAQ — zero duplicate sections, balanced 2x2 grid + hairline accordions */}
      <Box
        id="wellbeing"
        sx={{
          backgroundColor: '#F7F9FA',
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
              borderTop: '1px solid #E4E9ED',
            }}
          >
            <Grid container spacing={{ xs: 3, lg: 5 }} sx={{ alignItems: 'flex-start' }}>
              <Grid size={{ xs: 12, lg: 4 }}>
                <Typography
                  variant="h2"
                  sx={{
                    fontSize: { xs: '1.35rem', md: '1.625rem' },
                    fontWeight: 700,
                    letterSpacing: '-0.02em',
                    color: DESIGN_TOKENS.colors.inkPrimary,
                  }}
                >
                  {dict.publicHome.faqTitle}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, lineHeight: 1.55 }}>
                  {dict.publicHome.faqSubtitle}
                </Typography>
              </Grid>

              <Grid size={{ xs: 12, lg: 8 }}>
                <Box
                  sx={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '14px',
                    border: '1px solid #E4E9ED',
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
