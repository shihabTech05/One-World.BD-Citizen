import React, { useState } from 'react';
import {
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
  ArrowOutward as ArrowOutwardIcon,
  AssignmentTurnedInOutlined as AssignmentTurnedInOutlinedIcon,
  BadgeOutlined as BadgeOutlinedIcon,
  DescriptionOutlined as DescriptionOutlinedIcon,
  HealthAndSafetyOutlined as HealthAndSafetyOutlinedIcon,
  MenuBookOutlined as MenuBookOutlinedIcon,
  PublicOutlined as PublicOutlinedIcon,
  ShieldOutlined as ShieldOutlinedIcon,
  SupportAgentOutlined as SupportAgentOutlinedIcon,
  VerifiedOutlined as VerifiedOutlinedIcon,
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

const PALETTE = {
  obsidian: '#09141C',
  night: '#0D1B24',
  stage: '#0E202B',
  alabaster: '#F6F4EF',
  alabasterRule: '#D9D3C7',
  white: '#FFFFFF',
  whiteRule: '#E2E7EA',
  ink: '#122029',
  slate: '#4E616D',
  brass: '#E5AE61',
  brassDeep: '#B87624',
  teal: '#1E5F74',
  tealHover: '#287791',
  chalk: '#F5F7F9',
  chalkMuted: '#B8C6D0',
} as const;

const GUIDE_ICONS = [
  <AssignmentTurnedInOutlinedIcon key="prep" sx={{ fontSize: 20 }} aria-hidden="true" />,
  <ShieldOutlinedIcon key="rights" sx={{ fontSize: 20 }} aria-hidden="true" />,
  <HealthAndSafetyOutlinedIcon key="safety" sx={{ fontSize: 20 }} aria-hidden="true" />,
  <SupportAgentOutlinedIcon key="support" sx={{ fontSize: 20 }} aria-hidden="true" />,
];

function StageDiagram({ stepIndex }: { readonly stepIndex: number }) {
  if (stepIndex === 0) {
    // Office Intake: minimalist architectural colonnade archway
    return (
      <svg viewBox="0 0 280 156" width="100%" height="156" fill="none" aria-hidden="true">
        <line x1="20" y1="132" x2="260" y2="132" stroke="#E5AE61" strokeWidth="1.25" strokeOpacity="0.85" />
        <line x1="40" y1="32" x2="240" y2="32" stroke="rgba(245,247,249,0.38)" strokeWidth="1" />
        <path d="M40 32 L140 12 L240 32" stroke="rgba(245,247,249,0.55)" strokeWidth="1.2" />
        {[58, 92, 188, 222].map((x) => (
          <line key={x} x1={x} y1="32" x2={x} y2="132" stroke="rgba(245,247,249,0.4)" strokeWidth="1.2" />
        ))}
        <path d="M112 132 V78 A28 28 0 0 1 168 78 V132" stroke="#E5AE61" strokeWidth="1.5" />
        <rect x="128" y="88" width="24" height="44" stroke="rgba(75,163,189,0.75)" strokeWidth="1" />
        <circle cx="140" cy="48" r="3" fill="#E5AE61" />
      </svg>
    );
  }
  if (stepIndex === 1) {
    // Filing & Access: embossed dossier + geometric key mark
    return (
      <svg viewBox="0 0 280 156" width="100%" height="156" fill="none" aria-hidden="true">
        <rect x="64" y="24" width="106" height="114" rx="2" stroke="rgba(245,247,249,0.5)" strokeWidth="1.2" />
        <line x1="80" y1="48" x2="148" y2="48" stroke="#E5AE61" strokeWidth="1.4" />
        <line x1="80" y1="66" x2="152" y2="66" stroke="rgba(245,247,249,0.34)" strokeWidth="1" />
        <line x1="80" y1="80" x2="136" y2="80" stroke="rgba(245,247,249,0.34)" strokeWidth="1" />
        <line x1="80" y1="94" x2="144" y2="94" stroke="rgba(245,247,249,0.34)" strokeWidth="1" />
        <circle cx="188" cy="76" r="26" fill="#0E202B" stroke="#E5AE61" strokeWidth="1.5" />
        <circle cx="188" cy="76" r="8" stroke="rgba(245,247,249,0.8)" strokeWidth="1.25" />
        <path d="M188 102 V128 H200 M188 118 H196" stroke="#E5AE61" strokeWidth="1.5" strokeLinecap="square" />
        <line x1="28" y1="138" x2="252" y2="138" stroke="rgba(245,247,249,0.18)" strokeWidth="1" />
      </svg>
    );
  }
  if (stepIndex === 2) {
    // Verification: Dhaka <-> Belgrade meridian arc
    return (
      <svg viewBox="0 0 280 156" width="100%" height="156" fill="none" aria-hidden="true">
        <line x1="24" y1="112" x2="256" y2="112" stroke="rgba(245,247,249,0.22)" strokeWidth="1" />
        <path d="M56 112 Q140 20 224 112" stroke="#E5AE61" strokeWidth="1.5" strokeDasharray="4 4" />
        <path d="M56 112 Q140 52 224 112" stroke="rgba(75,163,189,0.65)" strokeWidth="1.2" />
        <circle cx="140" cy="66" r="22" stroke="rgba(245,247,249,0.22)" strokeWidth="1" />
        <circle cx="140" cy="66" r="10" stroke="#E5AE61" strokeWidth="1.2" />
        <circle cx="140" cy="66" r="2.5" fill="#E5AE61" />
        <circle cx="56" cy="112" r="5" fill="#0E202B" stroke="rgba(245,247,249,0.9)" strokeWidth="1.5" />
        <circle cx="224" cy="112" r="5" fill="#0E202B" stroke="#E5AE61" strokeWidth="1.5" />
        <text x="56" y="132" textAnchor="middle" fill="#B8C6D0" fontSize="10" fontFamily="monospace" letterSpacing="2">DAC</text>
        <text x="224" y="132" textAnchor="middle" fill="#E5AE61" fontSize="10" fontFamily="monospace" letterSpacing="2">BEG</text>
      </svg>
    );
  }
  // Report Release: official framed dossier with seal
  return (
    <svg viewBox="0 0 280 156" width="100%" height="156" fill="none" aria-hidden="true">
      <rect x="78" y="18" width="124" height="122" rx="2" stroke="rgba(245,247,249,0.55)" strokeWidth="1.2" />
      <rect x="86" y="26" width="108" height="106" stroke="rgba(245,247,249,0.16)" strokeWidth="1" />
      <line x1="100" y1="48" x2="180" y2="48" stroke="rgba(245,247,249,0.38)" strokeWidth="1" />
      <line x1="100" y1="62" x2="168" y2="62" stroke="rgba(245,247,249,0.28)" strokeWidth="1" />
      <line x1="100" y1="76" x2="152" y2="76" stroke="rgba(245,247,249,0.28)" strokeWidth="1" />
      <circle cx="140" cy="102" r="18" stroke="#E5AE61" strokeWidth="1.5" />
      <path d="M132 102 L138 108 L150 96" stroke="#E5AE61" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="36" y1="140" x2="244" y2="140" stroke="rgba(229,174,97,0.45)" strokeWidth="1" />
    </svg>
  );
}

function WellbeingGuidesSection() {
  const { dict, language } = useLocalization();
  const { data: articles = [], isLoading, error, refetch } = useQuery({
    queryKey: citizenQueryKeys.publicWellbeing(language),
    queryFn: ({ signal }) => citizenApi.getWellbeingContent(signal, language),
  });

  // Asymmetric magazine spans for 4 items: 7/5 on row 1, 5/7 on row 2
  const getColSpan = (index: number, total: number) => {
    if (total === 4) {
      return index === 0 || index === 3 ? 7 : 5;
    }
    if (total === 2) {
      return 6;
    }
    return 4;
  };

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{
          alignItems: { xs: 'flex-start', sm: 'flex-end' },
          justifyContent: 'space-between',
          pb: 3.5,
          mb: 4,
          borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
        }}
      >
        <Box sx={{ maxWidth: 620 }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mb: 1.5 }}>
            <Box sx={{ width: 28, height: '1px', backgroundColor: PALETTE.brass }} aria-hidden="true" />
            <Typography
              component="span"
              sx={{
                fontFamily: DESIGN_TOKENS.typography.monoFont,
                fontSize: '0.75rem',
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: PALETTE.brass,
              }}
            >
              {dict.nav.wellbeing}
            </Typography>
          </Stack>
          <Typography
            variant="h2"
            sx={{
              fontSize: { xs: '1.75rem', md: '2.25rem' },
              fontWeight: 700,
              color: PALETTE.chalk,
              letterSpacing: '-0.028em',
              lineHeight: 1.12,
              textWrap: 'balance',
            }}
          >
            {dict.publicHome.wellbeingTeaserTitle}
          </Typography>
          <Typography
            variant="body1"
            sx={{
              mt: 1.25,
              fontSize: '0.975rem',
              lineHeight: 1.6,
              color: PALETTE.chalkMuted,
            }}
          >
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
            gap: 1,
            minHeight: 44,
            px: 2.25,
            border: '1px solid rgba(229, 174, 97, 0.48)',
            borderRadius: '4px',
            fontSize: '0.875rem',
            fontWeight: 600,
            color: PALETTE.brass,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            transition: 'background-color 180ms ease, border-color 180ms ease, color 180ms ease',
            '&:hover': {
              backgroundColor: PALETTE.brass,
              borderColor: PALETTE.brass,
              color: PALETTE.obsidian,
            },
          }}
        >
          <span>{dict.publicHome.wellbeingTeaserCta}</span>
          <ArrowForwardIcon sx={{ fontSize: 16 }} aria-hidden="true" />
        </MuiLink>
      </Stack>

      {isLoading ? (
        <Box sx={{ '& .MuiSkeleton-root': { backgroundColor: 'rgba(255, 255, 255, 0.08)' } }}>
          <LoadingSkeleton rows={2} />
        </Box>
      ) : error ? (
        <Box
          sx={{
            p: 3,
            borderRadius: '6px',
            backgroundColor: '#FFFFFF',
          }}
        >
          <ErrorState message={formatUserFacingApiError(error, dict)} onRetry={() => refetch()} />
        </Box>
      ) : articles.length === 0 ? (
        <Typography variant="body2" sx={{ fontSize: '0.925rem', color: PALETTE.chalkMuted }}>
          {dict.common.noData}
        </Typography>
      ) : (
        <Grid container spacing={2.5} sx={{ alignItems: 'stretch' }}>
          {articles.map((article, idx) => {
            const mdSpan = getColSpan(idx, articles.length);
            const isLead = mdSpan === 7;
            const numLabel = toLocaleDigits(idx + 1, language).padStart(2, '0');
            return (
              <Grid key={article.articleId} size={{ xs: 12, md: mdSpan }}>
                <Box
                  component={RouterLink}
                  to="/wellbeing"
                  sx={{
                    position: 'relative',
                    height: '100%',
                    minHeight: { xs: 184, md: 224 },
                    p: { xs: 3, md: 3.5 },
                    borderRadius: '4px',
                    backgroundColor: isLead ? 'rgba(255, 255, 255, 0.045)' : 'rgba(255, 255, 255, 0.024)',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    display: 'flex',
                    flexDirection: 'column',
                    textDecoration: 'none',
                    transition:
                      'border-color 220ms cubic-bezier(0.16, 1, 0.3, 1), background-color 220ms ease, transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                    '&:hover': {
                      borderColor: 'rgba(229, 174, 97, 0.65)',
                      backgroundColor: 'rgba(255, 255, 255, 0.065)',
                      transform: 'translateY(-2px)',
                      '& .ow-guide-arrow': {
                        transform: 'translate(3px, -3px)',
                        color: PALETTE.brass,
                      },
                    },
                    '&:focus-visible': {
                      outline: `2px solid ${PALETTE.brass}`,
                      outlineOffset: 3,
                    },
                  }}
                >
                  <Stack
                    direction="row"
                    sx={{ alignItems: 'flex-start', justifyContent: 'space-between', mb: 3.5 }}
                  >
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                      <Typography
                        className="tabular-nums"
                        sx={{
                          fontFamily: DESIGN_TOKENS.typography.monoFont,
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          letterSpacing: '0.08em',
                          color: PALETTE.brass,
                        }}
                      >
                        {numLabel}
                      </Typography>
                      <Box
                        sx={{
                          width: 16,
                          height: '1px',
                          backgroundColor: 'rgba(229, 174, 97, 0.4)',
                        }}
                        aria-hidden="true"
                      />
                      <Box sx={{ color: 'rgba(245, 247, 249, 0.72)', display: 'flex' }}>
                        {GUIDE_ICONS[idx % GUIDE_ICONS.length]}
                      </Box>
                    </Stack>

                    <ArrowOutwardIcon
                      className="ow-guide-arrow"
                      aria-hidden="true"
                      sx={{
                        fontSize: 19,
                        color: 'rgba(245, 247, 249, 0.46)',
                        transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1), color 200ms ease',
                      }}
                    />
                  </Stack>

                  <Box>
                    <Typography
                      variant="h3"
                      sx={{
                        fontSize: isLead ? { xs: '1.2rem', md: '1.38rem' } : { xs: '1.12rem', md: '1.22rem' },
                        fontWeight: 600,
                        color: PALETTE.chalk,
                        letterSpacing: '-0.018em',
                        lineHeight: 1.28,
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
                      sx={{
                        fontSize: '0.925rem',
                        lineHeight: 1.62,
                        color: PALETTE.chalkMuted,
                        maxWidth: isLead ? 540 : 420,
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
  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);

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

  const processSteps = [
    {
      num: '01',
      title: dict.publicHome.step1Title.replace(/^[0-9\u09E6-\u09EF]+\.\s*/, ''),
      desc: dict.publicHome.step1Desc,
    },
    {
      num: '02',
      title: dict.publicHome.step2Title.replace(/^[0-9\u09E6-\u09EF]+\.\s*/, ''),
      desc: dict.publicHome.step2Desc,
    },
    {
      num: '03',
      title: dict.publicHome.step3Title.replace(/^[0-9\u09E6-\u09EF]+\.\s*/, ''),
      desc: dict.publicHome.step3Desc,
    },
    {
      num: '04',
      title: dict.publicHome.step4Title.replace(/^[0-9\u09E6-\u09EF]+\.\s*/, ''),
      desc: dict.publicHome.step4Desc,
    },
  ];

  const activeStep = processSteps[activeStepIndex] ?? processSteps[0];

  const requiredDocuments = [
    {
      text: dict.publicHome.eligItem1,
      icon: <MenuBookOutlinedIcon sx={{ fontSize: 21 }} aria-hidden="true" />,
    },
    {
      text: dict.publicHome.eligItem2,
      icon: <BadgeOutlinedIcon sx={{ fontSize: 21 }} aria-hidden="true" />,
    },
    {
      text: dict.publicHome.eligItem3,
      icon: <DescriptionOutlinedIcon sx={{ fontSize: 21 }} aria-hidden="true" />,
    },
    {
      text: dict.publicHome.eligItem4,
      icon: <VerifiedOutlinedIcon sx={{ fontSize: 21 }} aria-hidden="true" />,
    },
  ];

  const trustHighlights = [
    dict.publicHome.trustPoint1Value,
    dict.publicHome.trustPoint2Value,
    dict.publicHome.trustPoint3Value,
    dict.publicHome.trustPoint4Value,
  ];

  return (
    <Box sx={{ backgroundColor: PALETTE.obsidian }}>
      {/* 1. Full-Bleed Architectural Split Hero */}
      <Box
        id="overview"
        sx={{
          position: 'relative',
          minHeight: { xs: 'auto', md: 'min(calc(100svh - 68px), 780px)' },
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: PALETTE.obsidian,
          overflow: 'hidden',
        }}
      >
        {/* Background photography layer */}
        <Box
          component="img"
          src={BRAND_ASSETS.heroCorridorArch}
          alt={dict.publicHome.heroImageAlt}
          referrerPolicy="no-referrer"
          sx={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: { xs: '62% center', md: 'center center' },
            display: 'block',
            filter: 'saturate(0.95) contrast(1.04)',
          }}
        />

        {/* Calibrated directional + bottom scrims preserving glowing brass corridor on right */}
        <Box
          aria-hidden="true"
          sx={{
            position: 'absolute',
            inset: 0,
            background: {
              xs: 'linear-gradient(180deg, rgba(9,20,28,0.88) 0%, rgba(9,20,28,0.78) 56%, rgba(9,20,28,0.94) 100%)',
              md: 'linear-gradient(90deg, rgba(9,20,28,0.94) 0%, rgba(9,20,28,0.84) 40%, rgba(9,20,28,0.34) 76%, rgba(9,20,28,0.22) 100%)',
            },
          }}
        />
        <Box
          aria-hidden="true"
          sx={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(0deg, rgba(9,20,28,0.92) 0%, rgba(9,20,28,0.18) 28%, rgba(9,20,28,0) 60%)',
          }}
        />

        {/* Hero main content */}
        <Container
          maxWidth="lg"
          sx={{
            position: 'relative',
            zIndex: 2,
            pt: { xs: 6.5, sm: 8, md: 10 },
            pb: { xs: 5, md: 7 },
            my: 'auto',
          }}
        >
          <Box sx={{ maxWidth: { xs: '100%', md: 650 } }} className="ow-fade-rise">
            {/* Unboxed editorial kicker with hairline brass rule */}
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2.75 }}>
              <Box sx={{ width: 32, height: '1.5px', backgroundColor: PALETTE.brass, flexShrink: 0 }} aria-hidden="true" />
              <Typography
                component="span"
                sx={{
                  fontSize: { xs: '0.78rem', sm: '0.82rem' },
                  fontWeight: 500,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: 'rgba(245, 247, 249, 0.86)',
                  lineHeight: 1.35,
                }}
              >
                {dict.brand.tagline}
              </Typography>
            </Stack>

            <Typography
              variant="h1"
              sx={{
                fontSize: { xs: '2.2rem', sm: '3rem', md: '3.75rem' },
                fontWeight: 700,
                lineHeight: 1.06,
                letterSpacing: '-0.036em',
                textWrap: 'balance',
                color: PALETTE.chalk,
                mb: 2.5,
              }}
            >
              {dict.publicHome.heroTitle}
            </Typography>

            <Typography
              variant="body1"
              sx={{
                mb: 4,
                maxWidth: 490,
                fontSize: { xs: '0.98rem', md: '1.08rem' },
                lineHeight: 1.62,
                color: 'rgba(226, 234, 240, 0.88)',
              }}
            >
              {dict.publicHome.heroSubtitle}
            </Typography>

            {/* Unified architectural Destination Action Dock */}
            <Box
              sx={{
                maxWidth: 500,
                p: 0.75,
                borderRadius: '6px',
                backgroundColor: 'rgba(255, 255, 255, 0.96)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                boxShadow: '0 24px 60px -20px rgba(0, 0, 0, 0.65)',
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                alignItems: 'stretch',
                gap: 0.75,
              }}
            >
              <FormControl fullWidth sx={{ flex: 1, minWidth: 0 }}>
                <InputLabel
                  id="country-selection-label"
                  sx={{
                    position: 'absolute',
                    width: '1px',
                    height: '1px',
                    overflow: 'hidden',
                    clip: 'rect(0 0 0 0)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {dict.publicHome.countrySelectionLabel}
                </InputLabel>
                <Select
                  labelId="country-selection-label"
                  id="country-selection"
                  value={selectedCountry}
                  aria-label={dict.publicHome.countrySelectionLabel}
                  onChange={(e) =>
                    handleCountryChange(
                      (e.target.value as SupportedDestinationCode) || DEFAULT_DESTINATION_COUNTRY
                    )
                  }
                  startAdornment={
                    <PublicOutlinedIcon
                      sx={{ mr: 1.15, fontSize: 19, color: PALETTE.teal, flexShrink: 0 }}
                      aria-hidden="true"
                    />
                  }
                  sx={{
                    minHeight: 48,
                    backgroundColor: 'transparent',
                    fontSize: '0.95rem',
                    fontWeight: 600,
                    color: PALETTE.ink,
                    '& .MuiOutlinedInput-notchedOutline': {
                      border: 'none',
                    },
                    '& .MuiSelect-select': {
                      py: 1.25,
                      pl: 1.5,
                    },
                    '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                      border: `1.5px solid ${PALETTE.teal}`,
                      borderRadius: '4px',
                    },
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
                  minHeight: 48,
                  minWidth: { sm: 174 },
                  px: 3,
                  borderRadius: '4px',
                  backgroundColor: PALETTE.teal,
                  fontSize: '0.94rem',
                  fontWeight: 600,
                  letterSpacing: '0.01em',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  boxShadow: 'none',
                  '&:hover': {
                    backgroundColor: PALETTE.tealHover,
                    boxShadow: 'none',
                  },
                }}
              >
                {dict.publicHome.applicationActionLabel}
              </Button>
            </Box>

            <Box sx={{ mt: 2.25 }}>
              <MuiLink
                component={RouterLink}
                to="/auth/activate"
                onClick={(e) => {
                  e.preventDefault();
                  openAuthModal('activate');
                }}
                underline="none"
                sx={{
                  minHeight: 44,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.75,
                  fontSize: '0.9rem',
                  fontWeight: 500,
                  color: PALETTE.brass,
                  transition: 'color 160ms ease, gap 180ms ease',
                  '&:hover': {
                    color: '#F5CB8B',
                    gap: 1.15,
                  },
                  '&:focus-visible': {
                    outline: `2px solid ${PALETTE.brass}`,
                    outlineOffset: 3,
                    borderRadius: '2px',
                  },
                }}
              >
                <Box component="span">{dict.publicHome.heroClaimLink}</Box>
                <ArrowForwardIcon sx={{ fontSize: 16 }} aria-hidden="true" />
              </MuiLink>
            </Box>
          </Box>
        </Container>

        {/* Bottom Architectural Corridor Route Strip */}
        <Box
          sx={{
            position: 'relative',
            zIndex: 2,
            borderTop: '1px solid rgba(255, 255, 255, 0.14)',
            backgroundColor: 'rgba(9, 20, 28, 0.56)',
            backdropFilter: 'blur(10px)',
          }}
        >
          <Container maxWidth="lg">
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={{ xs: 1.5, md: 3 }}
              sx={{
                py: { xs: 2, md: 2.25 },
                alignItems: { xs: 'flex-start', md: 'center' },
                justifyContent: 'space-between',
              }}
            >
              {/* Minimalist Corridor Route Line */}
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
                <Typography
                  sx={{
                    fontFamily: DESIGN_TOKENS.typography.monoFont,
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    letterSpacing: '0.14em',
                    color: PALETTE.chalk,
                  }}
                >
                  DAC
                </Typography>
                <Box
                  aria-hidden="true"
                  sx={{
                    width: 44,
                    height: '1px',
                    background: `linear-gradient(90deg, rgba(255,255,255,0.45) 0%, ${PALETTE.brass} 100%)`,
                  }}
                />
                <Typography
                  sx={{
                    fontFamily: DESIGN_TOKENS.typography.monoFont,
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    letterSpacing: '0.14em',
                    color: PALETTE.brass,
                  }}
                >
                  BEG
                </Typography>
              </Stack>

              <Stack
                direction="row"
                spacing={{ xs: 2, md: 3.5 }}
                useFlexGap
                sx={{ flexWrap: 'wrap', alignItems: 'center' }}
              >
                {trustHighlights.map((point) => (
                  <Typography
                    key={point}
                    component="span"
                    sx={{
                      fontSize: '0.84rem',
                      fontWeight: 500,
                      color: 'rgba(226, 234, 240, 0.82)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {point}
                  </Typography>
                ))}
              </Stack>
            </Stack>
          </Container>
        </Box>
      </Box>

      {/* 2. Interactive Architectural Process Stage (Warm Alabaster) */}
      <Box
        id="how-it-works"
        sx={{
          scrollMarginTop: { xs: 64, md: 72 },
          backgroundColor: PALETTE.alabaster,
          color: PALETTE.ink,
          py: { xs: 7, md: 10 },
          borderBottom: `1px solid ${PALETTE.alabasterRule}`,
        }}
      >
        <Container maxWidth="lg">
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2}
            sx={{
              alignItems: { xs: 'flex-start', md: 'flex-end' },
              justifyContent: 'space-between',
              mb: { xs: 4.5, md: 6 },
            }}
          >
            <Box>
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mb: 1.25 }}>
                <Box sx={{ width: 28, height: '1.5px', backgroundColor: PALETTE.brassDeep }} aria-hidden="true" />
                <Typography
                  component="span"
                  sx={{
                    fontFamily: DESIGN_TOKENS.typography.monoFont,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    letterSpacing: '0.12em',
                    color: PALETTE.brassDeep,
                  }}
                >
                  {toLocaleDigits(1, language).padStart(2, '0')} — {toLocaleDigits(4, language).padStart(2, '0')}
                </Typography>
              </Stack>
              <Typography
                variant="h2"
                sx={{
                  fontSize: { xs: '1.75rem', md: '2.35rem' },
                  fontWeight: 700,
                  letterSpacing: '-0.03em',
                  lineHeight: 1.12,
                  color: PALETTE.ink,
                }}
              >
                {dict.publicHome.servicesTitle}
              </Typography>
            </Box>
            <Typography
              variant="body1"
              sx={{
                fontSize: '0.96rem',
                color: PALETTE.slate,
                maxWidth: 440,
                lineHeight: 1.55,
                textWrap: 'balance',
              }}
            >
              {dict.publicHome.servicesSubtitle}
            </Typography>
          </Stack>

          <Grid container spacing={{ xs: 4, md: 6 }} sx={{ alignItems: 'flex-start' }}>
            {/* Left: Interactive Chapter Ledger */}
            <Grid size={{ xs: 12, lg: 7 }}>
              <Box sx={{ borderTop: `1px solid ${PALETTE.alabasterRule}` }}>
                {processSteps.map((step, index) => {
                  const isActive = index === activeStepIndex;
                  const localizedNum = toLocaleDigits(index + 1, language).padStart(2, '0');
                  return (
                    <Box
                      key={step.num}
                      component="button"
                      type="button"
                      onClick={() => setActiveStepIndex(index)}
                      onMouseEnter={() => setActiveStepIndex(index)}
                      onFocus={() => setActiveStepIndex(index)}
                      aria-pressed={isActive}
                      sx={{
                        position: 'relative',
                        width: '100%',
                        textAlign: 'left',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: { xs: 2, sm: 3.5 },
                        py: { xs: 2.75, md: 3.25 },
                        px: { xs: 0.5, sm: 1.5 },
                        background: 'transparent',
                        border: 'none',
                        borderBottom: `1px solid ${PALETTE.alabasterRule}`,
                        cursor: 'pointer',
                        transition: 'background-color 180ms ease',
                        '&::after': {
                          content: '""',
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          bottom: '-1px',
                          height: '2px',
                          backgroundColor: PALETTE.brassDeep,
                          transform: isActive ? 'scaleX(1)' : 'scaleX(0)',
                          transformOrigin: 'left center',
                          transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
                        },
                        '&:hover': {
                          backgroundColor: 'rgba(18, 32, 41, 0.025)',
                        },
                        '&:focus-visible': {
                          outline: `2px solid ${PALETTE.teal}`,
                          outlineOffset: -2,
                        },
                      }}
                    >
                      <Typography
                        className="tabular-nums"
                        sx={{
                          fontFamily: DESIGN_TOKENS.typography.monoFont,
                          fontSize: { xs: '0.88rem', sm: '0.96rem' },
                          fontWeight: 600,
                          color: isActive ? PALETTE.brassDeep : PALETTE.slate,
                          pt: 0.35,
                          flexShrink: 0,
                          transition: 'color 180ms ease',
                        }}
                      >
                        {localizedNum}
                      </Typography>

                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography
                          variant="h3"
                          sx={{
                            fontSize: { xs: '1.08rem', sm: '1.22rem' },
                            fontWeight: isActive ? 700 : 600,
                            letterSpacing: '-0.015em',
                            lineHeight: 1.3,
                            color: isActive ? PALETTE.ink : '#2D414D',
                            mb: 0.65,
                            transition: 'color 180ms ease',
                          }}
                        >
                          {step.title}
                        </Typography>
                        <Typography
                          variant="body2"
                          sx={{
                            fontSize: '0.925rem',
                            lineHeight: 1.6,
                            color: PALETTE.slate,
                            maxWidth: 480,
                          }}
                        >
                          {step.desc}
                        </Typography>
                      </Box>

                      <ArrowForwardIcon
                        aria-hidden="true"
                        sx={{
                          fontSize: 18,
                          mt: 0.5,
                          color: isActive ? PALETTE.brassDeep : 'rgba(78, 97, 109, 0.36)',
                          transform: isActive ? 'translateX(4px)' : 'translateX(0)',
                          transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1), color 180ms ease',
                          flexShrink: 0,
                        }}
                      />
                    </Box>
                  );
                })}
              </Box>
            </Grid>

            {/* Right: Sculptural Sticky Dark Stage */}
            <Grid size={{ xs: 12, lg: 5 }}>
              <Box
                sx={{
                  position: { lg: 'sticky' },
                  top: { lg: 96 },
                  borderRadius: '4px',
                  backgroundColor: PALETTE.stage,
                  color: PALETTE.chalk,
                  p: { xs: 3, sm: 4 },
                  borderTop: `2px solid ${PALETTE.brass}`,
                  boxShadow: '0 28px 60px -30px rgba(9, 20, 28, 0.48)',
                }}
              >
                <Stack
                  direction="row"
                  sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2.5 }}
                >
                  <Typography
                    className="tabular-nums"
                    data-testid="process-stage-counter"
                    sx={{
                      fontFamily: DESIGN_TOKENS.typography.monoFont,
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      letterSpacing: '0.1em',
                      color: PALETTE.brass,
                    }}
                  >
                    {toLocaleDigits(activeStepIndex + 1, language).padStart(2, '0')} / {toLocaleDigits(4, language).padStart(2, '0')}
                  </Typography>
                  <Typography
                    sx={{
                      fontFamily: DESIGN_TOKENS.typography.monoFont,
                      fontSize: '0.72rem',
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: 'rgba(245, 247, 249, 0.56)',
                    }}
                  >
                    DAC ↔ BEG
                  </Typography>
                </Stack>

                <Box
                  sx={{
                    py: 2,
                    mb: 2.5,
                    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                  }}
                >
                  <StageDiagram stepIndex={activeStepIndex} />
                </Box>

                <Typography
                  variant="h3"
                  data-testid="process-stage-title"
                  sx={{
                    fontSize: '1.3rem',
                    fontWeight: 600,
                    letterSpacing: '-0.02em',
                    color: PALETTE.chalk,
                    mb: 1,
                  }}
                >
                  {activeStep.title}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    fontSize: '0.94rem',
                    lineHeight: 1.62,
                    color: PALETTE.chalkMuted,
                    mb: 3,
                    minHeight: { sm: 50 },
                  }}
                >
                  {activeStep.desc}
                </Typography>

                {/* Minimal horizontal step rail */}
                <Stack direction="row" spacing={1} role="group" aria-label={dict.publicHome.servicesTitle}>
                  {processSteps.map((step, idx) => (
                    <Box
                      key={step.num}
                      component="button"
                      type="button"
                      aria-label={step.title}
                      aria-pressed={idx === activeStepIndex}
                      onClick={() => setActiveStepIndex(idx)}
                      sx={{
                        flex: 1,
                        minHeight: 44,
                        py: 2,
                        px: 0,
                        border: 'none',
                        backgroundColor: 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        '&:focus-visible': {
                          outline: `2px solid ${PALETTE.brass}`,
                          outlineOffset: 2,
                          borderRadius: '2px',
                        },
                      }}
                    >
                      <Box
                        component="span"
                        aria-hidden="true"
                        sx={{
                          width: '100%',
                          height: 3,
                          borderRadius: '1px',
                          backgroundColor:
                            idx === activeStepIndex ? PALETTE.brass : 'rgba(255, 255, 255, 0.22)',
                          transition: 'background-color 200ms ease',
                        }}
                      />
                    </Box>
                  ))}
                </Stack>
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* 3. Asymmetric Editorial Dossier Ledger (Gallery White) */}
      <Box
        id="eligibility"
        sx={{
          scrollMarginTop: { xs: 64, md: 72 },
          backgroundColor: PALETTE.white,
          color: PALETTE.ink,
          py: { xs: 7, md: 10 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 7 }} sx={{ alignItems: 'center' }}>
            <Grid size={{ xs: 12, md: 5 }}>
              <Box component="figure" sx={{ m: 0 }}>
                <Box
                  sx={{
                    width: '100%',
                    aspectRatio: '4 / 3',
                    borderRadius: '4px',
                    overflow: 'hidden',
                    backgroundColor: '#16242E',
                    boxShadow: '0 26px 54px -28px rgba(9, 20, 28, 0.3)',
                  }}
                >
                  <Box
                    component="img"
                    src={BRAND_ASSETS.dossierOfficeDesk}
                    alt={dict.publicHome.officeImageAlt}
                    referrerPolicy="no-referrer"
                    sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </Box>
                <Stack
                  component="figcaption"
                  direction="row"
                  sx={{
                    mt: 1.75,
                    pt: 1.25,
                    borderTop: `1px solid ${PALETTE.whiteRule}`,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: '0.8rem',
                      fontWeight: 500,
                      color: PALETTE.slate,
                    }}
                  >
                    {dict.publicHome.eligibilityChecklistLabel}
                  </Typography>
                  <Typography
                    className="tabular-nums"
                    sx={{
                      fontFamily: DESIGN_TOKENS.typography.monoFont,
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      color: PALETTE.brassDeep,
                    }}
                  >
                    {toLocaleDigits(4, language).padStart(2, '0')}
                  </Typography>
                </Stack>
              </Box>
            </Grid>

            <Grid size={{ xs: 12, md: 7 }}>
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mb: 1.25 }}>
                <Box sx={{ width: 28, height: '1.5px', backgroundColor: PALETTE.teal }} aria-hidden="true" />
                <Typography
                  component="span"
                  sx={{
                    fontFamily: DESIGN_TOKENS.typography.monoFont,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: PALETTE.teal,
                  }}
                >
                  {dict.publicHome.eligibilityChecklistLabel}
                </Typography>
              </Stack>

              <Typography
                variant="h2"
                sx={{
                  fontSize: { xs: '1.75rem', md: '2.25rem' },
                  fontWeight: 700,
                  letterSpacing: '-0.03em',
                  lineHeight: 1.12,
                  color: PALETTE.ink,
                }}
              >
                {dict.publicHome.eligibilityTitle}
              </Typography>
              <Typography
                variant="body1"
                sx={{ mt: 1, mb: 4, fontSize: '0.96rem', color: PALETTE.slate, lineHeight: 1.58 }}
              >
                {dict.publicHome.eligibilitySubtitle}
              </Typography>

              <Box sx={{ borderTop: `1px solid ${PALETTE.whiteRule}` }}>
                {requiredDocuments.map((item, idx) => (
                  <Stack
                    key={item.text}
                    direction="row"
                    spacing={{ xs: 2, sm: 3 }}
                    sx={{
                      py: 2.5,
                      borderBottom: `1px solid ${PALETTE.whiteRule}`,
                      alignItems: 'center',
                      transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                      '&:hover': {
                        transform: 'translateX(4px)',
                      },
                    }}
                  >
                    <Typography
                      className="tabular-nums"
                      sx={{
                        fontFamily: DESIGN_TOKENS.typography.monoFont,
                        fontSize: '0.84rem',
                        fontWeight: 600,
                        color: PALETTE.brassDeep,
                        flexShrink: 0,
                      }}
                    >
                      {toLocaleDigits(idx + 1, language).padStart(2, '0')}
                    </Typography>

                    <Typography
                      variant="body1"
                      sx={{
                        flex: 1,
                        fontSize: '0.96rem',
                        fontWeight: 500,
                        lineHeight: 1.5,
                        color: PALETTE.ink,
                      }}
                    >
                      {item.text}
                    </Typography>

                    <Box sx={{ color: PALETTE.teal, display: 'flex', flexShrink: 0 }}>
                      {item.icon}
                    </Box>
                  </Stack>
                ))}
              </Box>
            </Grid>
          </Grid>
        </Container>
      </Box>

      {/* 4. High-Contrast Night Magazine Grid: Applicant Guidance */}
      <Box
        id="wellbeing"
        sx={{
          scrollMarginTop: { xs: 64, md: 72 },
          backgroundColor: PALETTE.night,
          color: PALETTE.chalk,
          py: { xs: 7, md: 10 },
        }}
      >
        <Container maxWidth="lg">
          <WellbeingGuidesSection />

          {/* Closing Decision Anchor */}
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={3}
            sx={{
              mt: { xs: 6, md: 8 },
              pt: { xs: 4, md: 5 },
              borderTop: '1px solid rgba(255, 255, 255, 0.12)',
              alignItems: { xs: 'flex-start', md: 'center' },
              justifyContent: 'space-between',
            }}
          >
            <Box sx={{ maxWidth: 520 }}>
              <Typography
                variant="h3"
                sx={{
                  fontSize: { xs: '1.35rem', md: '1.6rem' },
                  fontWeight: 600,
                  letterSpacing: '-0.02em',
                  color: PALETTE.chalk,
                  mb: 0.75,
                }}
              >
                {dict.publicHome.accountSplitTitle}
              </Typography>
              <Typography variant="body2" sx={{ fontSize: '0.925rem', color: PALETTE.chalkMuted, lineHeight: 1.55 }}>
                {dict.publicHome.indCardDesc}
              </Typography>
            </Box>

            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              sx={{ width: { xs: '100%', sm: 'auto' }, flexShrink: 0 }}
            >
              {isAuthenticated ? (
                <Button
                  component={RouterLink}
                  to={getDefaultPortalHome(user)}
                  variant="contained"
                  size="large"
                  endIcon={<ArrowForwardIcon />}
                  sx={{
                    minHeight: 48,
                    px: 3.25,
                    borderRadius: '4px',
                    backgroundColor: PALETTE.teal,
                    '&:hover': { backgroundColor: PALETTE.tealHover },
                    whiteSpace: 'nowrap',
                  }}
                >
                  {dict.nav.portal}
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    variant="contained"
                    size="large"
                    endIcon={<ArrowForwardIcon />}
                    sx={{
                      minHeight: 48,
                      px: 3.25,
                      borderRadius: '4px',
                      backgroundColor: PALETTE.teal,
                      boxShadow: 'none',
                      '&:hover': { backgroundColor: PALETTE.tealHover, boxShadow: 'none' },
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {dict.publicHome.heroPrimaryCta}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => openAuthModal('activate')}
                    variant="outlined"
                    size="large"
                    sx={{
                      minHeight: 48,
                      px: 3,
                      borderRadius: '4px',
                      borderColor: 'rgba(255, 255, 255, 0.28)',
                      color: PALETTE.chalk,
                      '&:hover': {
                        borderColor: PALETTE.brass,
                        backgroundColor: 'rgba(229, 174, 97, 0.08)',
                        color: PALETTE.brass,
                      },
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {dict.publicHome.heroSecondaryCta}
                  </Button>
                </>
              )}
            </Stack>
          </Stack>
        </Container>
      </Box>
    </Box>
  );
}
