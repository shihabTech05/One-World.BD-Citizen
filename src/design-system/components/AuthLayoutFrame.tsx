import React from 'react';
import { Box, Card, CardContent, Container, Grid, Stack, Typography } from '@mui/material';
import { CheckCircleOutlined as CheckCircleOutlineIcon } from '@mui/icons-material';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { BrandIdentity } from './BrandIdentity';
import { useLocalization } from '../../localization/i18n';

export interface AuthLayoutFrameProps {
  readonly title: string;
  readonly subtitle: string;
  readonly children: React.ReactNode;
  readonly wide?: boolean;
}

/**
 * Shared institutional framing for Authentication screens (Login, Register, Recovery, Activate/Claim).
 * Keeps auth flows visually unified with the public portal and Figma layout proportions while
 * collapsing cleanly to a single column on mobile viewports.
 */
export function AuthLayoutFrame({
  title,
  subtitle,
  children,
  wide = false,
}: AuthLayoutFrameProps) {
  const { dict } = useLocalization();

  const trustHighlights = [
    `${dict.publicHome.trustPoint1Label}: ${dict.publicHome.trustPoint1Value}`,
    `${dict.publicHome.trustPoint2Label}: ${dict.publicHome.trustPoint2Value}`,
    `${dict.publicHome.trustPoint3Label}: ${dict.publicHome.trustPoint3Value}`,
  ];

  return (
    <Box
      sx={{
        py: { xs: 4, md: 7 },
        backgroundColor: DESIGN_TOKENS.colors.canvas,
      }}
    >
      <Container maxWidth={wide ? 'lg' : 'md'}>
        <Grid container spacing={{ xs: 3, md: 4 }} sx={{ alignItems: 'stretch' }}>
          {/* Left Institutional Summary Rail (Desktop) */}
          <Grid
            size={{ xs: 12, md: 5 }}
            sx={{ display: { xs: 'none', md: 'flex' } }}
          >
            <Box
              sx={{
                width: '100%',
                p: 4,
                borderRadius: `${DESIGN_TOKENS.radius.xl}px`,
                backgroundColor: DESIGN_TOKENS.colors.heroSurface,
                border: '1px solid',
                borderColor: DESIGN_TOKENS.colors.border,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 4,
              }}
            >
              <Stack spacing={3}>
                <BrandIdentity variant="auth" to="/" />
                <Box>
                  <Typography
                    variant="h4"
                    component="p"
                    sx={{
                      fontSize: '1.5rem',
                      fontWeight: 700,
                      color: DESIGN_TOKENS.colors.inkPrimary,
                      lineHeight: 1.3,
                      mb: 1.5,
                    }}
                  >
                    {dict.brand.tagline}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
                    {dict.publicHome.heroSubtitle}
                  </Typography>
                </Box>
                <Stack spacing={1.75} sx={{ pt: 1 }}>
                  {trustHighlights.map((item) => (
                    <Stack key={item} direction="row" spacing={1.25} sx={{ alignItems: 'flex-start' }}>
                      <CheckCircleOutlineIcon
                        sx={{
                          color: DESIGN_TOKENS.colors.brandPrimary,
                          fontSize: 20,
                          mt: 0.2,
                          flexShrink: 0,
                        }}
                        aria-hidden="true"
                      />
                      <Typography variant="body2" sx={{ color: DESIGN_TOKENS.colors.inkPrimary, fontWeight: 500 }}>
                        {item}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Stack>

              <Box
                sx={{
                  pt: 2.5,
                  borderTop: '1px solid',
                  borderColor: DESIGN_TOKENS.colors.borderStrong,
                }}
              >
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                  {dict.brand.disclaimer}
                </Typography>
              </Box>
            </Box>
          </Grid>

          {/* Right Form Surface */}
          <Grid size={{ xs: 12, md: 7 }}>
            <Card
              variant="outlined"
              sx={{
                height: '100%',
                borderRadius: `${DESIGN_TOKENS.radius.xl}px`,
              }}
            >
              <CardContent sx={{ p: { xs: 3, sm: 4.5 }, '&:last-child': { pb: { xs: 3, sm: 4.5 } } }}>
                <Box sx={{ display: { xs: 'block', md: 'none' }, mb: 2.5 }}>
                  <BrandIdentity variant="auth" to="/" />
                </Box>
                <Typography
                  variant="h2"
                  component="h1"
                  sx={{
                    fontSize: { xs: '1.65rem', md: '1.9rem' },
                    fontWeight: 700,
                    mb: 1,
                    textWrap: 'balance',
                  }}
                >
                  {title}
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
                  {subtitle}
                </Typography>
                {children}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Container>
    </Box>
  );
}
