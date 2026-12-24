import React from 'react';
import {
  Box,
  Button,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  ArrowForward as ArrowForwardIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import type { AuthModalMode, AuthModalOptions } from './authModalState';

export type { AuthModalMode, AuthModalOptions };

export interface EmbeddedAuthProps {
  readonly embeddedInModal?: boolean;
  readonly onBack?: () => void;
  readonly onClose?: () => void;
  readonly onAuthSuccessClose?: () => void;
  readonly onSwitchMode?: (mode: AuthModalMode, options?: AuthModalOptions) => void;
  readonly initialIdentifier?: string;
}

export interface AuthModalShellProps {
  readonly title: string;
  readonly titleId: string;
  readonly formId?: string;
  readonly submitLabel?: string;
  readonly submitDisabled?: boolean;
  readonly submitReady?: boolean;
  readonly onSubmitClick?: () => void;
  readonly onBack?: () => void;
  readonly onClose?: () => void;
  readonly children: React.ReactNode;
}

/**
 * Shared modal frame aligned with the reference layout:
 * - Crisp white dialog card with Back (<-) and Close (x) icon buttons
 * - Thin hairline divider under header, scrollable responsive body
 * - Pinned footer bar with thin divider and one full-width primary CTA button + trailing arrow
 */
export function AuthModalShell({
  title,
  titleId,
  formId,
  submitLabel,
  submitDisabled = false,
  submitReady = false,
  onSubmitClick,
  onBack,
  onClose,
  children,
}: AuthModalShellProps) {
  const { dict } = useLocalization();

  const headerIconButtonSx = {
    width: { xs: 44, sm: 40 },
    height: { xs: 44, sm: 40 },
    minWidth: { xs: 44, sm: 40 },
    minHeight: { xs: 44, sm: 40 },
    borderRadius: `${DESIGN_TOKENS.radius.lg}px`,
    border: '1px solid',
    borderColor: DESIGN_TOKENS.colors.border,
    backgroundColor: DESIGN_TOKENS.colors.surface,
    color: DESIGN_TOKENS.colors.inkPrimary,
    flexShrink: 0,
    transition: 'background-color 150ms ease, border-color 150ms ease',
    '&:hover': {
      backgroundColor: DESIGN_TOKENS.colors.canvas,
      borderColor: DESIGN_TOKENS.colors.borderStrong,
    },
    '&:focus-visible': {
      outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
      outlineOffset: 2,
    },
  } as const;

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: 'auto',
        maxHeight: { xs: 'calc(100dvh - 16px)', sm: 'calc(100dvh - 40px)' },
        minHeight: 0,
        backgroundColor: DESIGN_TOKENS.colors.surface,
      }}
    >
      {/* Mobile bottom-sheet grab affordance */}
      <Box
        aria-hidden="true"
        sx={{
          display: { xs: 'flex', sm: 'none' },
          justifyContent: 'center',
          pt: 1.25,
          pb: 0.25,
          flexShrink: 0,
        }}
      >
        <Box
          sx={{
            width: 38,
            height: 4,
            borderRadius: 99,
            backgroundColor: DESIGN_TOKENS.colors.borderStrong,
          }}
        />
      </Box>

      {/* Header Bar */}
      <Stack
        direction="row"
        spacing={1.5}
        sx={{
          px: { xs: 2.25, sm: 3.25 },
          pt: { xs: 1.25, sm: 2.25 },
          pb: { xs: 1.5, sm: 2 },
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid',
          borderColor: DESIGN_TOKENS.colors.border,
          flexShrink: 0,
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
          {onBack ? (
            <IconButton
              type="button"
              onClick={onBack}
              aria-label={dict.auth.modalBackLabel}
              sx={headerIconButtonSx}
            >
              <ArrowBackIcon sx={{ fontSize: 20 }} />
            </IconButton>
          ) : null}
          <Typography
            id={titleId}
            variant="h6"
            component="h2"
            sx={{
              fontSize: { xs: '1.0625rem', sm: '1.1875rem' },
              fontWeight: 700,
              color: DESIGN_TOKENS.colors.inkPrimary,
              letterSpacing: '-0.015em',
              lineHeight: 1.3,
              minWidth: 0,
              overflowWrap: 'anywhere',
            }}
          >
            {title}
          </Typography>
        </Stack>

        <IconButton
          type="button"
          onClick={onClose}
          aria-label={dict.auth.modalCloseLabel}
          sx={headerIconButtonSx}
        >
          <CloseIcon sx={{ fontSize: 20 }} />
        </IconButton>
      </Stack>

      {/* Scrollable Body */}
      <Box
        sx={{
          px: { xs: 2.25, sm: 3.25 },
          py: { xs: 2.25, sm: 2.75 },
          overflowY: 'auto',
          flex: '1 1 auto',
          minHeight: 0,
        }}
      >
        {children}
      </Box>

      {/* Pinned Footer CTA Bar */}
      {submitLabel ? (
        <Box
          sx={{
            px: { xs: 2.25, sm: 3.25 },
            pt: { xs: 1.5, sm: 2 },
            pb: { xs: 'max(18px, env(safe-area-inset-bottom))', sm: 2.25 },
            borderTop: '1px solid',
            borderColor: DESIGN_TOKENS.colors.border,
            backgroundColor: DESIGN_TOKENS.colors.surface,
            flexShrink: 0,
          }}
        >
          <Button
            type={formId ? 'submit' : 'button'}
            form={formId}
            onClick={
              formId
                ? undefined
                : (event) => {
                    // A navigation callback can mount a form before the browser runs its default action.
                    event.preventDefault();
                    onSubmitClick?.();
                  }
            }
            fullWidth
            disabled={submitDisabled}
            endIcon={<ArrowForwardIcon sx={{ fontSize: 19, flexShrink: 0 }} />}
            sx={{
              minHeight: 48,
              py: 1.15,
              px: 2.5,
              borderRadius: `${DESIGN_TOKENS.radius.lg}px`,
              fontSize: '0.9625rem',
              fontWeight: 600,
              lineHeight: 1.3,
              whiteSpace: 'normal',
              textAlign: 'center',
              textTransform: 'none',
              boxShadow: submitDisabled
                ? 'none'
                : submitReady
                  ? '0 4px 14px rgba(47, 108, 143, 0.22)'
                  : 'none',
              border: '1px solid',
              borderColor: submitDisabled
                ? DESIGN_TOKENS.colors.borderStrong
                : DESIGN_TOKENS.colors.brandPrimary,
              backgroundColor: submitDisabled
                ? DESIGN_TOKENS.colors.surfaceSubtle
                : DESIGN_TOKENS.colors.brandPrimary,
              color: submitDisabled ? DESIGN_TOKENS.colors.inkSecondary : '#FFFFFF',
              transition: 'background-color 150ms ease, box-shadow 150ms ease, transform 120ms ease',
              '&:hover': {
                boxShadow: '0 6px 18px rgba(47, 108, 143, 0.26)',
                backgroundColor: DESIGN_TOKENS.colors.brandPrimaryHover,
                borderColor: DESIGN_TOKENS.colors.brandPrimaryHover,
                color: '#FFFFFF',
              },
              '&:active': {
                transform: 'scale(0.99)',
              },
              '&.Mui-disabled': {
                borderColor: DESIGN_TOKENS.colors.borderStrong,
                backgroundColor: DESIGN_TOKENS.colors.surfaceSubtle,
                color: DESIGN_TOKENS.colors.inkSecondary,
                opacity: 0.72,
              },
            }}
          >
            {submitLabel}
          </Button>
        </Box>
      ) : null}
    </Box>
  );
}
