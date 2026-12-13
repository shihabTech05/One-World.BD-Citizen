import { createTheme } from '@mui/material/styles';
import { DESIGN_TOKENS } from '../tokens/tokens';

export function createCitizenTheme(language: 'en' | 'bn') {
  const isBengali = language === 'bn';
  const displayFont = isBengali
    ? '"Noto Sans Bengali", "Plus Jakarta Sans", sans-serif'
    : DESIGN_TOKENS.typography.displayFont;
  const bodyFont = isBengali
    ? '"Noto Sans Bengali", "Public Sans", sans-serif'
    : DESIGN_TOKENS.typography.bodyFont;

  return createTheme({
    palette: {
      mode: 'light',
      primary: {
        main: DESIGN_TOKENS.colors.brandPrimary,
        dark: DESIGN_TOKENS.colors.brandPrimaryDark,
        light: '#2D8A6B',
        contrastText: '#FFFFFF',
      },
      secondary: {
        main: DESIGN_TOKENS.colors.brandSecondary,
        dark: '#142944',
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
      fontFamily: bodyFont,
      h1: {
        fontFamily: displayFont,
        fontWeight: 700,
        letterSpacing: isBengali ? '0em' : '-0.025em',
        lineHeight: isBengali ? 1.32 : 1.14,
      },
      h2: {
        fontFamily: displayFont,
        fontWeight: 700,
        letterSpacing: isBengali ? '0em' : '-0.02em',
        lineHeight: isBengali ? 1.35 : 1.2,
      },
      h3: {
        fontFamily: displayFont,
        fontWeight: 600,
        letterSpacing: isBengali ? '0em' : '-0.015em',
        lineHeight: isBengali ? 1.4 : 1.25,
      },
      h4: {
        fontFamily: displayFont,
        fontWeight: 600,
        lineHeight: isBengali ? 1.42 : 1.3,
      },
      h5: {
        fontFamily: displayFont,
        fontWeight: 600,
        lineHeight: isBengali ? 1.45 : 1.35,
      },
      h6: {
        fontFamily: displayFont,
        fontWeight: 600,
        lineHeight: isBengali ? 1.45 : 1.4,
      },
      subtitle1: {
        fontFamily: bodyFont,
        fontWeight: 600,
        lineHeight: isBengali ? 1.65 : 1.5,
      },
      subtitle2: {
        fontFamily: bodyFont,
        fontWeight: 600,
        fontSize: '0.875rem',
        lineHeight: isBengali ? 1.6 : 1.45,
      },
      body1: {
        fontFamily: bodyFont,
        fontSize: '0.96875rem',
        lineHeight: isBengali ? 1.72 : 1.6,
      },
      body2: {
        fontFamily: bodyFont,
        fontSize: '0.875rem',
        lineHeight: isBengali ? 1.68 : 1.55,
      },
      button: {
        fontFamily: displayFont,
        fontWeight: 600,
        textTransform: 'none',
        letterSpacing: '0em',
      },
      caption: {
        fontFamily: bodyFont,
        fontSize: '0.78rem',
        lineHeight: isBengali ? 1.55 : 1.4,
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: DESIGN_TOKENS.colors.canvas,
            color: DESIGN_TOKENS.colors.inkPrimary,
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
            paddingLeft: 18,
            paddingRight: 18,
            whiteSpace: 'nowrap',
            flexShrink: 0,
            transition: 'background-color 150ms cubic-bezier(0.16, 1, 0.3, 1), border-color 150ms ease, color 150ms ease',
            '&:focus-visible': {
              outline: `2px solid ${DESIGN_TOKENS.colors.brandPrimary}`,
              outlineOffset: 2,
            },
          },
          sizeLarge: {
            minHeight: 46,
            paddingLeft: 24,
            paddingRight: 24,
          },
          sizeSmall: {
            minHeight: 34,
            paddingLeft: 12,
            paddingRight: 12,
          },
          outlined: {
            borderColor: DESIGN_TOKENS.colors.borderStrong,
            '&:hover': {
              borderColor: DESIGN_TOKENS.colors.inkPrimary,
              backgroundColor: DESIGN_TOKENS.colors.surfaceSubtle,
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
              borderBottom: `1px solid ${DESIGN_TOKENS.colors.border}`,
              whiteSpace: 'nowrap',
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
