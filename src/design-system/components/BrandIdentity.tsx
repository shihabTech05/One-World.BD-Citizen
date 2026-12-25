import React from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import bangladeshEmblemSvg from '../../assets/emblems/bangladesh-national-emblem.svg';
import serbiaCoatOfArmsSvg from '../../assets/emblems/serbia-coat-of-arms.svg';
import { useLocalization } from '../../localization/i18n';
import { DESIGN_TOKENS } from '../tokens/tokens';

export type BrandIdentityVariant = 'header' | 'sidebar' | 'auth' | 'document';

export interface BrandIdentityProps {
  readonly variant?: BrandIdentityVariant;
  readonly to?: string;
  readonly subtitle?: string;
  readonly tone?: 'light' | 'dark';
}

const VARIANT_DIMENSIONS: Readonly<
  Record<
    BrandIdentityVariant,
    {
      readonly emblemHeightXs: number;
      readonly emblemHeightMd: number;
      readonly dividerHeightXs: number;
      readonly dividerHeightMd: number;
      readonly titleSizeXs: string;
      readonly titleSizeMd: string;
      readonly gapXs: number;
      readonly gapMd: number;
    }
  >
> = {
  header: {
    emblemHeightXs: 21,
    emblemHeightMd: 32,
    dividerHeightXs: 18,
    dividerHeightMd: 26,
    titleSizeXs: '0.86rem',
    titleSizeMd: '1.125rem',
    gapXs: 0.55,
    gapMd: 1.25,
  },
  sidebar: {
    emblemHeightXs: 26,
    emblemHeightMd: 28,
    dividerHeightXs: 20,
    dividerHeightMd: 22,
    titleSizeXs: '0.98rem',
    titleSizeMd: '1.02rem',
    gapXs: 0.85,
    gapMd: 1,
  },
  auth: {
    emblemHeightXs: 30,
    emblemHeightMd: 34,
    dividerHeightXs: 24,
    dividerHeightMd: 28,
    titleSizeXs: '1.08rem',
    titleSizeMd: '1.18rem',
    gapXs: 1,
    gapMd: 1.25,
  },
  document: {
    emblemHeightXs: 26,
    emblemHeightMd: 30,
    dividerHeightXs: 20,
    dividerHeightMd: 24,
    titleSizeXs: '0.95rem',
    titleSizeMd: '1.05rem',
    gapXs: 0.85,
    gapMd: 1,
  },
};

export const BRAND_EMBLEM_ASSETS = {
  bangladesh: bangladeshEmblemSvg,
  serbia: serbiaCoatOfArmsSvg,
} as const;

export const BRAND_EMBLEM_PROVENANCE = {
  bangladesh: {
    localPath: 'src/assets/emblems/bangladesh-national-emblem.svg',
    officialName: 'National Emblem of Bangladesh',
    provenance: 'Public-domain official national emblem SVG bundled locally (zero external hotlinks)',
    naturalViewBox: '0 0 132.29167 132.29167',
    preservesOriginalColorsAndRatio: true,
  },
  serbia: {
    localPath: 'src/assets/emblems/serbia-coat-of-arms.svg',
    officialName: 'Coat of Arms of the Republic of Serbia',
    provenance: 'Public-domain official state coat of arms SVG bundled locally (zero external hotlinks)',
    naturalViewBox: '0 0 214.1 423.75',
    preservesOriginalColorsAndRatio: true,
  },
} as const;

/**
 * Shared Sohojkor-style institutional brand lockup:
 * Bangladesh national emblem | Serbian coat of arms | One World.BD
 * Preserves original heraldic proportions and colors from locally bundled SVG assets.
 */
export function BrandIdentity({ variant = 'header', to, subtitle, tone = 'light' }: BrandIdentityProps) {
  const { dict } = useLocalization();
  const dims = VARIANT_DIMENSIONS[variant];
  const isDark = tone === 'dark';

  const dividerSx = {
    width: '1px',
    height: { xs: dims.dividerHeightXs, md: dims.dividerHeightMd },
    backgroundColor: isDark ? 'rgba(255, 255, 255, 0.24)' : DESIGN_TOKENS.colors.borderStrong,
    flexShrink: 0,
  };

  const lockup = (
    <Stack
      direction="row"
      sx={{
        alignItems: 'center',
        gap: { xs: dims.gapXs, md: dims.gapMd },
        minWidth: 0,
        maxWidth: '100%',
      }}
    >
      <Box
        component="img"
        src={bangladeshEmblemSvg}
        alt={dict.brand.bangladeshEmblemAlt}
        sx={{
          height: { xs: dims.emblemHeightXs, md: dims.emblemHeightMd },
          width: 'auto',
          maxWidth: { xs: 30, md: 38 },
          objectFit: 'contain',
          display: 'block',
          flexShrink: 0,
        }}
      />
      <Box aria-hidden="true" sx={dividerSx} />
      <Box
        component="img"
        src={serbiaCoatOfArmsSvg}
        alt={dict.brand.serbiaEmblemAlt}
        sx={{
          height: { xs: dims.emblemHeightXs, md: dims.emblemHeightMd },
          width: 'auto',
          maxWidth: { xs: 24, md: 30 },
          objectFit: 'contain',
          display: 'block',
          flexShrink: 0,
        }}
      />
      <Box aria-hidden="true" sx={dividerSx} />
      <Box sx={{ minWidth: 0 }}>
        <Typography
          component="span"
          sx={{
            display: 'block',
            fontWeight: 700,
            fontSize: { xs: dims.titleSizeXs, md: dims.titleSizeMd },
            lineHeight: 1.2,
            letterSpacing: '-0.015em',
            color: isDark ? '#F8FAFC' : DESIGN_TOKENS.colors.brandPrimary,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {dict.brand.name}
        </Typography>
        {subtitle && (
          <Typography
            variant="caption"
            noWrap
            sx={{
              display: 'block',
              mt: 0.25,
              lineHeight: 1.25,
              color: isDark ? 'rgba(226, 232, 240, 0.78)' : 'text.secondary',
            }}
          >
            {subtitle}
          </Typography>
        )}
      </Box>
    </Stack>
  );

  if (to) {
    return (
      <Box
        component={RouterLink}
        to={to}
        aria-label={dict.brand.platformLogoLabel}
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          minHeight: { xs: 44, sm: 'auto' },
          textDecoration: 'none',
          borderRadius: 1,
          minWidth: 0,
          maxWidth: '100%',
          '&:focus-visible': {
            outline: `2px solid ${isDark ? '#E5AE61' : DESIGN_TOKENS.colors.brandPrimary}`,
            outlineOffset: 3,
          },
        }}
      >
        {lockup}
      </Box>
    );
  }

  return (
    <Box
      role="img"
      aria-label={dict.brand.platformLogoLabel}
      sx={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
    >
      {lockup}
    </Box>
  );
}
