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
  CheckCircleOutlined as CheckCircleOutlineIcon,
  ExpandMore as ExpandMoreIcon,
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

  const mdCols = articles.length === 2 || articles.length === 4 ? 6 : 4;

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 3.5, md: 5 } }}>
      <PageHeader
        compact
        title={dict.wellbeing.title}
        subtitle={dict.wellbeing.subtitle}
        breadcrumbs={[{ label: dict.nav.home, to: '/' }, { label: dict.nav.wellbeing }]}
      />

      <Typography
        variant="body2"
        color="text.secondary"
        sx={{
          mb: 3,
          px: 2,
          py: 1.25,
          borderRadius: '10px',
          backgroundColor: '#F4F7FA',
          border: '1px solid #E4E9ED',
          fontSize: '0.85rem',
        }}
      >
        {dict.wellbeing.disclaimer}
      </Typography>

      <Box
        sx={{
          mb: 4,
          borderRadius: '14px',
          overflow: 'hidden',
          border: '1px solid rgba(15, 23, 42, 0.08)',
          maxHeight: 260,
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
            height: { xs: 180, md: 240 },
            objectFit: 'cover',
            display: 'block',
          }}
        />
      </Box>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={formatUserFacingApiError(error, dict)} onRetry={() => refetch()} />
      ) : (
        <Box sx={{ mb: 5 }}>
          {showBackendEnglishNotice && (
            <Alert severity="info" sx={{ mb: 2.5 }}>
              {dict.common.backendContentEnglishNotice}
            </Alert>
          )}
          {articles.length === 0 ? (
            <Card
              variant="outlined"
              sx={{
                borderRadius: '14px',
                borderColor: '#E4E9ED',
                boxShadow: 'none',
              }}
            >
              <CardContent sx={{ py: 5, px: 3, textAlign: 'center' }}>
                <Typography variant="body1" color="text.secondary">
                  {dict.common.noData}
                </Typography>
              </CardContent>
            </Card>
          ) : (
            <Grid container spacing={2} sx={{ alignItems: 'stretch' }}>
            {articles.map((article) => (
              <Grid key={article.articleId} size={{ xs: 12, md: mdCols }}>
                <Card
                  variant="outlined"
                  sx={{
                    height: '100%',
                    borderRadius: '14px',
                    borderColor: '#E4E9ED',
                    boxShadow: 'none',
                  }}
                >
                  <CardContent
                    sx={{
                      p: { xs: 2.25, sm: 2.75 },
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: 'baseline', justifyContent: 'space-between', mb: 0.75 }}
                    >
                      <Typography variant="h6" sx={{ fontWeight: 700, fontSize: '1rem', lineHeight: 1.3 }}>
                        {selectLocalizedText(language, {
                          en: article.titleEn,
                          bn: article.titleBn,
                          sr: article.titleSr,
                        })}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem', whiteSpace: 'nowrap', flexShrink: 0 }}>
                        {formatDateTime(article.updatedAt, language)}
                      </Typography>
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2, lineHeight: 1.55, fontSize: '0.875rem' }}>
                      {selectLocalizedText(language, {
                        en: article.summaryEn,
                        bn: article.summaryBn,
                        sr: article.summarySr,
                      })}
                    </Typography>
                    <Stack spacing={0.85} sx={{ mt: 'auto', pt: 1.75, borderTop: '1px solid #F0F3F6' }}>
                      {selectLocalizedStringList(language, {
                        en: article.pointsEn,
                        bn: article.pointsBn,
                        sr: article.pointsSr,
                      }).map((pt) => (
                        <Stack key={pt} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                          <CheckCircleOutlineIcon
                            sx={{ fontSize: 16, color: DESIGN_TOKENS.colors.brandPrimary, mt: 0.25, flexShrink: 0 }}
                            aria-hidden="true"
                          />
                          <Typography variant="body2" sx={{ fontSize: '0.85rem', lineHeight: 1.45 }}>
                            {pt}
                          </Typography>
                        </Stack>
                      ))}
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
          )}
        </Box>
      )}

      <Box sx={{ maxWidth: 820 }}>
        <Typography
          variant="h2"
          sx={{ fontSize: { xs: '1.35rem', md: '1.625rem' }, fontWeight: 700, letterSpacing: '-0.02em', mb: 2 }}
        >
          {dict.wellbeing.faqTitle}
        </Typography>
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
              elevation={0}
              disableGutters
              sx={{
                backgroundColor: 'transparent',
                borderBottom: idx < faqs.length - 1 ? '1px solid #EEF2F5' : 'none',
                '&::before': { display: 'none' },
              }}
            >
              <AccordionSummary
                expandIcon={<ExpandMoreIcon sx={{ color: DESIGN_TOKENS.colors.inkSecondary, fontSize: 20 }} />}
                sx={{ minHeight: 52, px: 2.5 }}
              >
                <Typography variant="subtitle1" sx={{ fontSize: '0.9375rem', fontWeight: 600 }}>
                  {faq.q}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ px: 2.5, pb: 2.25, pt: 0 }}>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                  {faq.a}
                </Typography>
              </AccordionDetails>
            </Accordion>
          ))}
        </Box>
      </Box>
    </Container>
  );
}
