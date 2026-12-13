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
import { ExpandMore as ExpandMoreIcon } from '@mui/icons-material';
import { CheckCircleOutlined as CheckCircleOutlineIcon } from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { useLocalization } from '../../localization/i18n';
import { BRAND_ASSETS } from '../../app/configuration/env';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { formatDateTime } from '../../utilities/format';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

export function WellbeingPage() {
  const { dict, language } = useLocalization();

  const { data: articles = [], isLoading, error, refetch } = useQuery({
    queryKey: ['public-wellbeing'],
    queryFn: ({ signal }) => citizenApi.getWellbeingContent(signal),
  });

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

      <Alert severity="info" sx={{ mb: 4 }}>
        {dict.wellbeing.disclaimer}
      </Alert>

      <Box
        sx={{
          mb: 5,
          borderRadius: 3,
          overflow: 'hidden',
          border: '1px solid',
          borderColor: 'divider',
          maxHeight: 340,
          backgroundColor: '#E2E8F0',
        }}
      >
        <Box
          component="img"
          src={BRAND_ASSETS.wellbeingBanner}
          alt="Applicant reviewing employment preparation checklist"
          referrerPolicy="no-referrer"
          sx={{ width: '100%', height: { xs: 200, md: 320 }, objectFit: 'cover', display: 'block' }}
        />
      </Box>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <Grid container spacing={3} sx={{ mb: 6 }}>
          {articles.map((article) => (
            <Grid key={article.articleId} size={{ xs: 12, md: 6 }}>
              <Card variant="outlined" sx={{ height: '100%' }}>
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                    {formatDateTime(article.updatedAt, language)}
                  </Typography>
                  <Typography variant="h6" sx={{ mb: 1 }}>
                    {language === 'bn' ? article.titleBn : article.titleEn}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    {language === 'bn' ? article.summaryBn : article.summaryEn}
                  </Typography>
                  <Stack spacing={1.25}>
                    {(language === 'bn' ? article.pointsBn : article.pointsEn).map((pt) => (
                      <Stack key={pt} direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
                        <CheckCircleOutlineIcon
                          sx={{ fontSize: 18, color: DESIGN_TOKENS.colors.brandPrimary, mt: 0.3, flexShrink: 0 }}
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
      )}

      <Box sx={{ maxWidth: 880 }}>
        <Typography variant="h4" sx={{ fontSize: '1.45rem', mb: 2.5 }}>
          {dict.wellbeing.faqTitle}
        </Typography>
        <Stack spacing={1.5}>
          {faqs.map((faq) => (
            <Accordion key={faq.q} variant="outlined" disableGutters>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="subtitle1" sx={{ fontSize: '0.98rem' }}>
                  {faq.q}
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                <Typography variant="body2" color="text.secondary">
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
