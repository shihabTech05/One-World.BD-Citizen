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

/**
 * Reusable live Wellbeing & Safe Migration Guidance section backed by A61 (getWellbeingContent).
 * Embedded directly inside the one-page public website and also reused by standalone WellbeingPage.
 */
export function WellbeingGuidesSection({ embedded = false }: { embedded?: boolean }) {
  const { dict, language } = useLocalization();

  const { data: articles = [], isLoading, error, refetch } = useQuery({
    queryKey: citizenQueryKeys.publicWellbeing(language),
    queryFn: ({ signal }) => citizenApi.getWellbeingContent(signal, language),
  });

  const showBackendEnglishNotice =
    articles.length > 0 &&
    articles.some((article) => isSerbianMissingBackendTranslation(language, article.titleSr));

  return (
    <Box>
      <Alert severity="info" sx={{ mb: embedded ? 3 : 4 }}>
        {dict.wellbeing.disclaimer}
      </Alert>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={formatUserFacingApiError(error, dict)} onRetry={() => refetch()} />
      ) : (
        <Box>
          {showBackendEnglishNotice && (
            <Alert severity="info" sx={{ mb: 2.5 }}>
              {dict.common.backendContentEnglishNotice}
            </Alert>
          )}
          <Grid container spacing={3}>
            {articles.map((article) => (
              <Grid key={article.articleId} size={{ xs: 12, md: 6 }}>
                <Card
                  variant="outlined"
                  sx={{
                    height: '100%',
                    borderRadius: `${DESIGN_TOKENS.radius.xl}px`,
                    backgroundColor: DESIGN_TOKENS.colors.surface,
                  }}
                >
                  <CardContent sx={{ p: 3 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                      {formatDateTime(article.updatedAt, language)}
                    </Typography>
                    <Typography variant="h6" sx={{ mb: 1, fontWeight: 700 }}>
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
                    <Stack spacing={1.25}>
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
                          <Typography variant="body2" sx={{ lineHeight: 1.6 }}>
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
        </Box>
      )}
    </Box>
  );
}

export function WellbeingPage() {
  const { dict } = useLocalization();

  const faqs = [
    { q: dict.wellbeing.faq1Q, a: dict.wellbeing.faq1A },
    { q: dict.wellbeing.faq2Q, a: dict.wellbeing.faq2A },
    { q: dict.wellbeing.faq3Q, a: dict.wellbeing.faq3A },
    { q: dict.wellbeing.faq4Q, a: dict.wellbeing.faq4A },
  ];

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 } }}>
      <PageHeader
        title={dict.wellbeing.title}
        subtitle={dict.wellbeing.subtitle}
        breadcrumbs={[{ label: dict.nav.home, to: '/' }, { label: dict.nav.wellbeing }]}
      />

      <Box
        sx={{
          mb: 5,
          borderRadius: 3,
          overflow: 'hidden',
          border: '1px solid',
          borderColor: 'divider',
          maxHeight: 340,
          backgroundColor: DESIGN_TOKENS.colors.border,
        }}
      >
        <Box
          component="img"
          src={BRAND_ASSETS.wellbeingBanner}
          alt={dict.publicHome.wellbeingImageAlt}
          referrerPolicy="no-referrer"
          sx={{ width: '100%', height: { xs: 200, md: 320 }, objectFit: 'cover', display: 'block' }}
        />
      </Box>

      <Box sx={{ mb: 6 }}>
        <WellbeingGuidesSection />
      </Box>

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
                borderRadius: `${DESIGN_TOKENS.radius.lg}px !important`,
                overflow: 'hidden',
                '&::before': { display: 'none' },
              }}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ minHeight: 56, px: 2.5 }}>
                <Typography variant="subtitle1" sx={{ fontSize: '1rem', fontWeight: 600 }}>
                  {faq.q}
                </Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ px: 2.5, pb: 2.5 }}>
                <Typography variant="body1" color="text.secondary">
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
