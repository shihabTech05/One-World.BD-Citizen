import { createTheme } from '@mui/material/styles';
import type { LanguageCode } from '../../api/contracts/types';
import { DESIGN_TOKENS } from '../tokens/tokens';

export function resolveFontFamilyForLanguage(language: LanguageCode): string {
  switch (language) {
    case 'bn':
      return DESIGN_TOKENS.typography.bengaliFont;
    case 'sr':
      return DESIGN_TOKENS.typography.serbianFont;
    default:
      return DESIGN_TOKENS.typography.englishFont;
  }
}

export function createCitizenTheme(language: LanguageCode) {
  const isBengali = language === 'bn';
  const isSerbian = language === 'sr';
  const activeFont = resolveFontFamilyForLanguage(language);

  return createTheme({
    palette: {
      mode: 'light',
      primary: {
        main: DESIGN_TOKENS.colors.brandPrimary,
        dark: DESIGN_TOKENS.colors.brandPrimaryHover,
        light: '#2A63A3',
        contrastText: '#FFFFFF',
      },
      secondary: {
        main: DESIGN_TOKENS.colors.brandSecondary,
        dark: DESIGN_TOKENS.colors.brandPrimaryHover,
        light: '#335884',
        contrastText: '#FFFFFF',
      },
      background: {
        default: DESIGN_TOKENS.colors.canvas,
        paper: DESIGN_TOKENS.colors.surface,
      },
      text: {
        primary: DESIGN_TOKENS.colors.inkPrimary,
        secondary: DESIGN_TOKENS.colors.inkSecondary,
      },
      divider: DESIGN_TOKENS.colors.border,
      action: {
        selected: DESIGN_TOKENS.colors.brandPrimarySelected,
        hover: DESIGN_TOKENS.colors.surfaceSubtle,
      },
      success: {
        main: DESIGN_TOKENS.colors.statusSuccess,
      },
      warning: {
        main: DESIGN_TOKENS.colors.statusWarning,
      },
      error: {
        main: DESIGN_TOKENS.colors.statusError,
      },
      info: {
        main: DESIGN_TOKENS.colors.statusInfo,
      },
    },
    shape: {
      borderRadius: DESIGN_TOKENS.radius.md,
    },
    typography: {
      fontFamily: activeFont,
      h1: {
        fontFamily: activeFont,
        fontWeight: 700,
        letterSpacing: isBengali || isSerbian ? '0em' : '-0.02em',
        lineHeight: isBengali ? 1.32 : 1.16,
      },
      h2: {
        fontFamily: activeFont,
        fontWeight: 700,
        letterSpacing: isBengali || isSerbian ? '0em' : '-0.015em',
        lineHeight: isBengali ? 1.35 : 1.22,
      },
      h3: {
        fontFamily: activeFont,
        fontWeight: 600,
        letterSpacing: isBengali || isSerbian ? '0em' : '-0.01em',
        lineHeight: isBengali ? 1.4 : 1.26,
      },
      h4: {
        fontFamily: activeFont,
        fontWeight: 600,
        lineHeight: isBengali ? 1.42 : 1.3,
      },
      h5: {
        fontFamily: activeFont,
        fontWeight: 600,
        lineHeight: isBengali ? 1.45 : 1.35,
      },
      h6: {
        fontFamily: activeFont,
        fontWeight: 600,
        lineHeight: isBengali ? 1.45 : 1.4,
      },
      subtitle1: {
        fontFamily: activeFont,
        fontWeight: 600,
        lineHeight: isBengali ? 1.65 : 1.5,
      },
      subtitle2: {
        fontFamily: activeFont,
        fontWeight: 600,
        fontSize: '0.875rem',
        lineHeight: isBengali ? 1.6 : 1.45,
      },
      body1: {
        fontFamily: activeFont,
        fontSize: '0.96875rem',
        lineHeight: isBengali ? 1.72 : 1.6,
      },
      body2: {
        fontFamily: activeFont,
        fontSize: '0.875rem',
        lineHeight: isBengali ? 1.68 : 1.55,
      },
      button: {
        fontFamily: activeFont,
        fontWeight: 600,
        textTransform: 'none',
        letterSpacing: '0em',
      },
      caption: {
        fontFamily: activeFont,
        fontSize: '0.78rem',
        lineHeight: isBengali ? 1.55 : 1.42,
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: DESIGN_TOKENS.colors.canvas,
            color: DESIGN_TOKENS.colors.inkPrimary,
            fontFamily: activeFont,
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            borderRadius: DESIGN_TOKENS.radius.md,
            minHeight: 40,
            paddingLeft: 16,
            paddingRight: 16,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            transition: 'background-color 150ms cubic-bezier(0.16, 1, 0.3, 1), border-color 150ms ease, color 150ms ease',
            '&:focus-visible': {
              outline: `2px solid ${DESIGN_TOKENS.colors.brandPrimary}`,
              outlineOffset: 2,
            },
          },
          contained: {
            '&.MuiButton-containedPrimary': {
              backgroundColor: DESIGN_TOKENS.colors.brandPrimary,
              '&:hover': {
                backgroundColor: DESIGN_TOKENS.colors.brandPrimaryHover,
              },
            },
          },
          sizeLarge: {
            minHeight: 48,
            paddingLeft: 24,
            paddingRight: 24,
          },
          sizeSmall: {
            minHeight: 36,
            paddingLeft: 12,
            paddingRight: 12,
          },
          outlined: {
            borderColor: DESIGN_TOKENS.colors.borderStrong,
            '&:hover': {
              borderColor: DESIGN_TOKENS.colors.brandPrimary,
              backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
            },
          },
        },
      },
      MuiPaper: {
        defaultProps: {
          elevation: 0,
        },
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            borderRadius: DESIGN_TOKENS.radius.lg,
          },
          outlined: {
            borderColor: DESIGN_TOKENS.colors.border,
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            borderRadius: 0,
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            borderRadius: 0,
          },
        },
      },
      MuiCard: {
        defaultProps: {
          variant: 'outlined',
        },
        styleOverrides: {
          root: {
            borderColor: DESIGN_TOKENS.colors.border,
            borderRadius: DESIGN_TOKENS.radius.lg,
            backgroundColor: DESIGN_TOKENS.colors.surface,
          },
        },
      },
      MuiTextField: {
        defaultProps: {
          variant: 'outlined',
          size: 'medium',
          fullWidth: true,
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: DESIGN_TOKENS.radius.md,
            backgroundColor: DESIGN_TOKENS.colors.surface,
            '& fieldset': {
              borderColor: DESIGN_TOKENS.colors.borderStrong,
            },
            '&:hover fieldset': {
              borderColor: DESIGN_TOKENS.colors.inkSecondary,
            },
            '&.Mui-focused fieldset': {
              borderColor: DESIGN_TOKENS.colors.brandPrimary,
              borderWidth: 2,
            },
          },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            color: DESIGN_TOKENS.colors.inkSecondary,
            '&.Mui-focused': {
              color: DESIGN_TOKENS.colors.brandPrimary,
            },
          },
        },
      },
      MuiTableHead: {
        styleOverrides: {
          root: {
            backgroundColor: DESIGN_TOKENS.colors.surfaceSubtle,
            '& .MuiTableCell-head': {
              fontWeight: 600,
              color: DESIGN_TOKENS.colors.inkSecondary,
              fontSize: '0.8125rem',
              lineHeight: 1.35,
              borderBottom: `1px solid ${DESIGN_TOKENS.colors.border}`,
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderBottom: `1px solid ${DESIGN_TOKENS.colors.border}`,
            paddingTop: 12,
            paddingBottom: 12,
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: DESIGN_TOKENS.radius.lg,
            border: `1px solid ${DESIGN_TOKENS.colors.border}`,
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: DESIGN_TOKENS.radius.md,
            border: `1px solid ${DESIGN_TOKENS.colors.border}`,
          },
        },
      },
      MuiStepLabel: {
        styleOverrides: {
          label: {
            fontWeight: 500,
            '&.Mui-active': {
              fontWeight: 700,
              color: DESIGN_TOKENS.colors.inkPrimary,
            },
            '&.Mui-completed': {
              fontWeight: 600,
              color: DESIGN_TOKENS.colors.brandPrimary,
            },
          },
        },
      },
      MuiLink: {
        styleOverrides: {
          root: {
            textUnderlineOffset: '3px',
          },
        },
      },
    },
  });
}
