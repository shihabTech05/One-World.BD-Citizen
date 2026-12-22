import React from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Card,
  CardContent,
  Container,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import {
  AssignmentTurnedInOutlined as AssignmentTurnedInOutlinedIcon,
  CheckCircleOutlined as CheckCircleOutlineIcon,
  ExpandMore as ExpandMoreIcon,
  GavelOutlined as GavelOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
} from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { formatUserFacingApiError } from '../../api/contracts/runtimeValidators';
import { citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useLocalization } from '../../localization/i18n';
import { BRAND_ASSETS } from '../../app/configuration/env';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { formatDateTime } from '../../utilities/format';
import {
  isSerbianMissingBackendTranslation,
  selectLocalizedStringList,
  selectLocalizedText,
} from '../../utilities/localizeRecord';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

const GUIDE_ICONS = [
  <VerifiedUserOutlinedIcon key="shield" sx={{ fontSize: 20, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
  <AssignmentTurnedInOutlinedIcon key="assign" sx={{ fontSize: 20, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
  <GavelOutlinedIcon key="gavel" sx={{ fontSize: 20, color: DESIGN_TOKENS.colors.brandPrimary }} aria-hidden="true" />,
];

export function WellbeingPage() {
  const { dict, language } = useLocalization();

  const { data: articles = [], isLoading, error, refetch } = useQuery({
    queryKey: citizenQueryKeys.publicWellbeing(language),
    queryFn: ({ signal }) => citizenApi.getWellbeingContent(signal, language),
  });

  const showBackendEnglishNotice =
    articles.length > 0 &&
    articles.some((article) => isSerbianMissingBackendTranslation(language, article.titleSr));

  const faqs = [
    { q: dict.wellbeing.faq1Q, a: dict.wellbeing.faq1A },
    { q: dict.wellbeing.faq2Q, a: dict.wellbeing.faq2A },
    { q: dict.wellbeing.faq3Q, a: dict.wellbeing.faq3A },
    { q: dict.wellbeing.faq4Q, a: dict.wellbeing.faq4A },
  ];

  const mdCols = articles.length === 2 ? 6 : 4;

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <PageHeader
        title={dict.wellbeing.title}
        subtitle={dict.wellbeing.subtitle}
        breadcrumbs={[{ label: dict.nav.home, to: '/' }, { label: dict.nav.wellbeing }]}
      />

      <Alert severity="info" sx={{ mb: 4, borderRadius: '10px' }}>
        {dict.wellbeing.disclaimer}
      </Alert>

      <Box
        sx={{
          mb: 5,
          borderRadius: '14px',
          overflow: 'hidden',
          border: '1px solid',
          borderColor: 'divider',
          boxShadow: '0 16px 36px -22px rgba(23, 43, 54, 0.22)',
          maxHeight: 340,
          backgroundColor: DESIGN_TOKENS.colors.brandPrimaryLight,
          '&:hover img': { transform: 'scale(1.02)' },
        }}
      >
        <Box
          component="img"
          src={BRAND_ASSETS.wellbeingBanner}
          alt={dict.publicHome.wellbeingImageAlt}
          referrerPolicy="no-referrer"
          sx={{
            width: '100%',
            height: { xs: 200, md: 320 },
            objectFit: 'cover',
            display: 'block',
            transition: 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        />
      </Box>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={formatUserFacingApiError(error, dict)} onRetry={() => refetch()} />
      ) : (
        <Box sx={{ mb: 6 }}>
          {showBackendEnglishNotice && (
            <Alert severity="info" sx={{ mb: 2.5 }}>
              {dict.common.backendContentEnglishNotice}
            </Alert>
          )}
          <Grid container spacing={2.5} sx={{ alignItems: 'stretch' }}>
            {articles.map((article, idx) => (
              <Grid key={article.articleId} size={{ xs: 12, md: mdCols }}>
                <Card
                  variant="outlined"
                  sx={{
                    height: '100%',
                    borderRadius: '12px',
                    '&:hover': {
                      transform: 'translateY(-3px)',
                      borderColor: DESIGN_TOKENS.colors.brandPrimary,
                      boxShadow: '0 14px 32px -16px rgba(53, 107, 138, 0.18)',
                    },
                  }}
                >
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
                      sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}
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
                        }}
                      >
                        {GUIDE_ICONS[idx % GUIDE_ICONS.length]}
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.8125rem' }}>
                        {formatDateTime(article.updatedAt, language)}
                      </Typography>
                    </Stack>
                    <Typography variant="h6" sx={{ mb: 1, fontWeight: 700, fontSize: '1.0625rem' }}>
                      {selectLocalizedText(language, {
                        en: article.titleEn,
                        bn: article.titleBn,
                        sr: article.titleSr,
                      })}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2, lineHeight: 1.65 }}>
                      {selectLocalizedText(language, {
                        en: article.summaryEn,
                        bn: article.summaryBn,
                        sr: article.summarySr,
                      })}
                    </Typography>
                    <Stack spacing={1.25} sx={{ mt: 'auto' }}>
                      {selectLocalizedStringList(language, {
                        en: article.pointsEn,
                        bn: article.pointsBn,
                        sr: article.pointsSr,
                      }).map((pt) => (
                        <Stack key={pt} direction="row" spacing={1.25} sx={{ alignItems: 'flex-start' }}>
                          <CheckCircleOutlineIcon
                            sx={{ fontSize: 18, color: DESIGN_TOKENS.colors.brandPrimary, mt: 0.3, flexShrink: 0 }}
                            aria-hidden="true"
                          />
                          <Typography variant="body2">{pt}</Typography>
                        </Stack>
                      ))}
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Box>
      )}

      <Box sx={{ maxWidth: 880 }}>
        <Typography
          variant="h2"
          sx={{ fontSize: { xs: '1.5rem', md: '1.85rem' }, fontWeight: 700, mb: 2.5 }}
        >
          {dict.wellbeing.faqTitle}
        </Typography>
        <Stack spacing={1.5}>
          {faqs.map((faq) => (
            <Accordion
              key={faq.q}
              variant="outlined"
              disableGutters
              sx={{
                borderRadius: '10px !important',
                borderColor: DESIGN_TOKENS.colors.border,
                overflow: 'hidden',
                '&::before': { display: 'none' },
                transition: 'border-color 180ms ease, box-shadow 180ms ease',
                '&:hover': { borderColor: DESIGN_TOKENS.colors.borderStrong },
                '&.Mui-expanded': {
                  borderColor: DESIGN_TOKENS.colors.brandPrimary,
                  boxShadow: '0 8px 24px -14px rgba(53, 107, 138, 0.16)',
                },
              }}
            >
              <AccordionSummary
                expandIcon={<ExpandMoreIcon sx={{ color: DESIGN_TOKENS.colors.brandPrimary }} />}
                sx={{ minHeight: 56, px: 2.5 }}
              >
                <Typography variant="subtitle1" sx={{ fontSize: '1rem', fontWeight: 600 }}>
                  {faq.q}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ px: 2.5, pb: 2.5 }}>
                <Typography variant="body1" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                  {faq.a}
                </Typography>
              </AccordionDetails>
            </Accordion>
          ))}
        </Stack>
      </Box>
    </Container>
  );
}
