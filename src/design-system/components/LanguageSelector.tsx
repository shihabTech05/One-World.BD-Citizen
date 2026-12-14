import React, { useState } from 'react';
import {
  Box,
  Button,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import {
  Check as CheckIcon,
  KeyboardArrowDown as KeyboardArrowDownIcon,
  LanguageOutlined as LanguageOutlinedIcon,
} from '@mui/icons-material';
import type { LanguageCode } from '../../api/contracts/types';
import { useLocalization } from '../../localization/i18n';
import { SUPPORTED_LANGUAGES } from '../../localization/i18next';
import { DESIGN_TOKENS } from '../tokens/tokens';

export interface LanguageSelectorProps {
  readonly variant?: 'compact' | 'drawer';
  readonly onSelected?: (lang: LanguageCode) => void;
}

/**
 * Shared three-language selector (English | বাংলা | Српски) synced with i18next,
 * persisted across sessions, and safe to switch mid-form without losing state.
 */
export function LanguageSelector({ variant = 'compact', onSelected }: LanguageSelectorProps) {
  const { language, setLanguage, dict } = useLocalization();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl);

  const activeMeta =
    SUPPORTED_LANGUAGES.find((item) => item.code === language) ?? SUPPORTED_LANGUAGES[0];

  const handleSelect = (code: LanguageCode) => {
    setLanguage(code);
    setAnchorEl(null);
    onSelected?.(code);
  };

  if (variant === 'drawer') {
    return (
      <Stack spacing={1}>
        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
          {dict.language.selectorLabel}
        </Typography>
        <Stack direction="row" spacing={1}>
          {SUPPORTED_LANGUAGES.map((item) => {
            const isSelected = item.code === language;
            return (
              <Button
                key={item.code}
                type="button"
                size="small"
                fullWidth
                variant={isSelected ? 'contained' : 'outlined'}
                aria-pressed={isSelected}
                onClick={() => handleSelect(item.code)}
                sx={{
                  minHeight: DESIGN_TOKENS.controls.buttonMinHeight,
                  px: 1,
                  minWidth: 0,
                  fontSize: '0.875rem',
                  fontWeight: isSelected ? 700 : 500,
                }}
              >
                {item.nativeLabel}
              </Button>
            );
          })}
        </Stack>
      </Stack>
    );
  }

  return (
    <>
      <Button
        type="button"
        variant="outlined"
        size="small"
        id="owbd-language-selector-btn"
        aria-label={dict.language.selectorLabel}
        aria-haspopup="menu"
        aria-expanded={open ? 'true' : undefined}
        aria-controls={open ? 'owbd-language-selector-menu' : undefined}
        startIcon={<LanguageOutlinedIcon fontSize="small" />}
        endIcon={<KeyboardArrowDownIcon fontSize="small" />}
        onClick={(e) => setAnchorEl(e.currentTarget)}
        sx={{
          minHeight: DESIGN_TOKENS.controls.buttonMinHeight,
          minWidth: 0,
          px: { xs: 1, sm: 1.75 },
          borderColor: DESIGN_TOKENS.colors.borderStrong,
          color: DESIGN_TOKENS.colors.brandPrimary,
          backgroundColor: DESIGN_TOKENS.colors.surface,
          fontWeight: 600,
          fontSize: '0.875rem',
          '& .MuiButton-startIcon': { mr: { xs: 0.5, sm: 1 } },
          '& .MuiButton-endIcon': { ml: { xs: 0.25, sm: 0.5 } },
          '&:hover': {
            borderColor: DESIGN_TOKENS.colors.brandPrimary,
            backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
          },
        }}
      >
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
          {activeMeta.nativeLabel}
        </Box>
        <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>
          {activeMeta.shortCode}
        </Box>
      </Button>
      <Menu
        id="owbd-language-selector-menu"
        anchorEl={anchorEl}
        open={open}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.75,
              minWidth: 164,
              border: '1px solid',
              borderColor: DESIGN_TOKENS.colors.border,
            },
          },
        }}
      >
        {SUPPORTED_LANGUAGES.map((item) => {
          const isSelected = item.code === language;
          return (
            <MenuItem
              key={item.code}
              selected={isSelected}
              onClick={() => handleSelect(item.code)}
              sx={{
                py: 1,
                '&.Mui-selected': {
                  backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
                  color: DESIGN_TOKENS.colors.brandPrimary,
                  fontWeight: 700,
                },
              }}
            >
              <ListItemText
                primary={item.nativeLabel}
                slotProps={{
                  primary: {
                    sx: {
                      fontSize: '0.9rem',
                      fontWeight: isSelected ? 700 : 500,
                    },
                  },
                }}
              />
              {isSelected && (
                <ListItemIcon sx={{ minWidth: 'auto', ml: 1.5, color: DESIGN_TOKENS.colors.brandPrimary }}>
                  <CheckIcon fontSize="small" />
                </ListItemIcon>
              )}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}
