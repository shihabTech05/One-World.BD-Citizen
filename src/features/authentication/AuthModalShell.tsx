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
import type { AccountType } from '../../api/contracts/types';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';

export type AuthModalMode = 'login' | 'register' | 'activate' | 'recovery';

export interface AuthModalOptions {
  readonly accountType?: AccountType;
  readonly verifyEmail?: string;
  readonly verifyStep?: boolean;
}

export interface EmbeddedAuthProps {
  readonly embeddedInModal?: boolean;
  readonly onBack?: () => void;
  readonly onClose?: () => void;
  readonly onSwitchMode?: (mode: AuthModalMode, options?: AuthModalOptions) => void;
  readonly initialAccountType?: AccountType;
  readonly initialVerifyEmail?: string;
  readonly initialVerifyStep?: boolean;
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
  readonly footerExtra?: React.ReactNode;
  readonly children: React.ReactNode;
}

/**
 * Shared modal frame aligned with the reference layout:
 * - Crisp white rounded card with square-rounded Back (←) and Close (×) icon buttons
 * - Bottom hairline divider under header, scrollable spacious body
 * - Pinned footer bar with top hairline divider and full-width rounded CTA button + trailing arrow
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
  footerExtra,
  children,
}: AuthModalShellProps) {
  const { dict } = useLocalization();

  const headerIconButtonSx = {
    width: 40,
    height: 40,
    minWidth: 40,
    minHeight: 40,
    borderRadius: '10px',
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
      outline: `2px solid ${DESIGN_TOKENS.colors.brandPrimary}`,
      outlineOffset: 2,
    },
  } as const;

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        maxHeight: 'calc(100dvh - 32px)',
        backgroundColor: DESIGN_TOKENS.colors.surface,
      }}
    >
      {/* Reference Header Bar */}
      <Stack
        direction="row"
        spacing={2}
        sx={{
          px: { xs: 2.5, sm: 3.5 },
          py: 2.25,
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid',
          borderColor: DESIGN_TOKENS.colors.border,
          flexShrink: 0,
        }}
      >
        <Stack direction="row" spacing={1.75} sx={{ alignItems: 'center', minWidth: 0 }}>
          <IconButton
            type="button"
            onClick={onBack ?? onClose}
            aria-label={dict.auth.modalBackLabel}
            sx={headerIconButtonSx}
          >
            <ArrowBackIcon sx={{ fontSize: 20 }} />
          </IconButton>
          <Typography
            id={titleId}
            variant="h6"
            component="h2"
            sx={{
              fontSize: { xs: '1.05rem', sm: '1.1875rem' },
              fontWeight: 700,
              color: DESIGN_TOKENS.colors.inkPrimary,
              letterSpacing: '-0.015em',
              lineHeight: 1.3,
              textWrap: 'balance',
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
          px: { xs: 2.5, sm: 3.5 },
          py: { xs: 2.5, sm: 3 },
          overflowY: 'auto',
          flex: 1,
        }}
      >
        {children}
      </Box>

      {/* Pinned Footer CTA Bar */}
      {(submitLabel || footerExtra) && (
        <Box
          sx={{
            px: { xs: 2.5, sm: 3.5 },
            py: 2.25,
            borderTop: '1px solid',
            borderColor: DESIGN_TOKENS.colors.border,
            backgroundColor: DESIGN_TOKENS.colors.surface,
            flexShrink: 0,
          }}
        >
          {submitLabel ? (
            <Button
              type={formId ? 'submit' : 'button'}
              form={formId}
              onClick={formId ? undefined : onSubmitClick}
              fullWidth
              disabled={submitDisabled}
              endIcon={<ArrowForwardIcon sx={{ fontSize: 19 }} />}
              sx={{
                minHeight: 50,
                borderRadius: '12px',
                fontSize: '0.975rem',
                fontWeight: 600,
                textTransform: 'none',
                boxShadow: 'none',
                border: '1.5px solid',
                borderColor: submitDisabled
                  ? DESIGN_TOKENS.colors.borderStrong
                  : DESIGN_TOKENS.colors.brandPrimary,
                backgroundColor: submitDisabled
                  ? DESIGN_TOKENS.colors.surfaceSubtle
                  : submitReady
                    ? DESIGN_TOKENS.colors.brandPrimary
                    : DESIGN_TOKENS.colors.brandPrimaryLight,
                color: submitDisabled
                  ? DESIGN_TOKENS.colors.inkSecondary
                  : submitReady
                    ? '#FFFFFF'
                    : DESIGN_TOKENS.colors.brandPrimary,
                transition: 'background-color 150ms ease, color 150ms ease, border-color 150ms ease',
                '&:hover': {
                  boxShadow: 'none',
                  backgroundColor: submitReady
                    ? DESIGN_TOKENS.colors.brandPrimaryDark
                    : DESIGN_TOKENS.colors.brandPrimary,
                  borderColor: submitReady
                    ? DESIGN_TOKENS.colors.brandPrimaryDark
                    : DESIGN_TOKENS.colors.brandPrimary,
                  color: '#FFFFFF',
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
          ) : null}
          {footerExtra}
        </Box>
      )}
    </Box>
  );
}
