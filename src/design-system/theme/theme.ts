import { createTheme } from '@mui/material/styles';
import type { LanguageCode } from '../../api/contracts/types';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { ResponsiveDialogTransition } from '../components/ResponsiveDialogTransition';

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
        light: '#4C84A4',
        contrastText: '#FFFFFF',
      },
      secondary: {
        main: DESIGN_TOKENS.colors.brandSecondary,
        dark: DESIGN_TOKENS.colors.brandPrimaryHover,
        light: '#649490',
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
      borderRadius: DESIGN_TOKENS.radius.lg,
    },
    typography: {
      fontFamily: activeFont,
      h1: {
        fontFamily: activeFont,
        fontWeight: 700,
        fontSize: '1.75rem',
        letterSpacing: isBengali || isSerbian ? '0em' : '-0.02em',
        lineHeight: isBengali ? '2.25rem' : '2.25rem',
      },
      h2: {
        fontFamily: activeFont,
        fontWeight: 700,
        fontSize: '1.375rem',
        letterSpacing: isBengali || isSerbian ? '0em' : '-0.015em',
        lineHeight: '1.875rem',
      },
      h3: {
        fontFamily: activeFont,
        fontWeight: 600,
        fontSize: '1.125rem',
        letterSpacing: isBengali || isSerbian ? '0em' : '-0.01em',
        lineHeight: '1.625rem',
      },
      h4: {
        fontFamily: activeFont,
        fontWeight: 600,
        fontSize: '1.125rem',
        lineHeight: '1.625rem',
      },
      h5: {
        fontFamily: activeFont,
        fontWeight: 600,
        fontSize: '1.0625rem',
        lineHeight: '1.5rem',
      },
      h6: {
        fontFamily: activeFont,
        fontWeight: 600,
        fontSize: '1.0625rem',
        lineHeight: '1.5rem',
      },
      subtitle1: {
        fontFamily: activeFont,
        fontWeight: 600,
        fontSize: '1rem',
        lineHeight: '1.5rem',
      },
      subtitle2: {
        fontFamily: activeFont,
        fontWeight: 600,
        fontSize: '0.875rem',
        lineHeight: '1.25rem',
      },
      body1: {
        fontFamily: activeFont,
        fontSize: '1rem',
        lineHeight: isBengali ? '1.65rem' : '1.5rem',
      },
      body2: {
        fontFamily: activeFont,
        fontSize: '0.875rem',
        lineHeight: isBengali ? '1.375rem' : '1.25rem',
      },
      button: {
        fontFamily: activeFont,
        fontWeight: 600,
        fontSize: '0.9375rem',
        textTransform: 'none',
        letterSpacing: '0em',
      },
      caption: {
        fontFamily: activeFont,
        fontSize: '0.875rem',
        lineHeight: '1.25rem',
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: DESIGN_TOKENS.colors.canvas,
            color: DESIGN_TOKENS.colors.inkPrimary,
            fontFamily: activeFont,
            fontSize: '1rem',
          },
        },
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true,
        },
        styleOverrides: {
          root: {
            borderRadius: DESIGN_TOKENS.radius.lg,
            minHeight: DESIGN_TOKENS.controls.buttonMinHeight,
            minWidth: DESIGN_TOKENS.controls.touchTargetMin,
            paddingLeft: 18,
            paddingRight: 18,
            fontSize: '0.9375rem',
            whiteSpace: 'nowrap',
            flexShrink: 0,
            transition:
              'transform 160ms cubic-bezier(0.16, 1, 0.3, 1), background-color 160ms ease, border-color 160ms ease, color 160ms ease, box-shadow 180ms ease',
            '&:active:not(:disabled)': {
              transform: 'scale(0.985)',
            },
            '&:focus-visible': {
              outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
              outlineOffset: 2,
            },
          },
          contained: {
            '&.MuiButton-containedPrimary': {
              backgroundColor: DESIGN_TOKENS.colors.brandPrimary,
              '&:hover': {
                backgroundColor: DESIGN_TOKENS.colors.brandPrimaryHover,
                boxShadow: '0 8px 18px -6px rgba(53, 107, 138, 0.30)',
              },
            },
          },
          sizeLarge: {
            minHeight: DESIGN_TOKENS.controls.buttonLargeHeight,
            paddingLeft: 24,
            paddingRight: 24,
            fontSize: '1rem',
          },
          sizeSmall: {
            minHeight: DESIGN_TOKENS.controls.buttonMinHeight,
            paddingLeft: 14,
            paddingRight: 14,
            fontSize: '0.875rem',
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
      MuiIconButton: {
        styleOverrides: {
          root: {
            minWidth: DESIGN_TOKENS.controls.touchTargetMin,
            minHeight: DESIGN_TOKENS.controls.touchTargetMin,
            transition: 'background-color 160ms ease, transform 160ms cubic-bezier(0.16, 1, 0.3, 1)',
            '&:active:not(:disabled)': {
              transform: 'scale(0.96)',
            },
            '&:focus-visible': {
              outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
              outlineOffset: 2,
            },
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            minHeight: DESIGN_TOKENS.controls.touchTargetMin,
            transition: 'background-color 150ms ease, color 150ms ease',
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: {
          root: {
            minHeight: DESIGN_TOKENS.controls.touchTargetMin,
            fontSize: '0.9375rem',
            transition: 'background-color 140ms ease',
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
            transition:
              'transform 200ms cubic-bezier(0.16, 1, 0.3, 1), border-color 200ms ease, box-shadow 200ms ease',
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
            fontSize: '1rem',
            '&:not(.MuiInputBase-multiline)': {
              minHeight: DESIGN_TOKENS.controls.inputMinHeight,
            },
            '&.MuiInputBase-sizeSmall:not(.MuiInputBase-multiline)': {
              minHeight: 48,
            },
            '& .MuiOutlinedInput-input:not(textarea)': {
              paddingTop: 12,
              paddingBottom: 12,
            },
            '& .MuiSelect-select': {
              paddingTop: 12,
              paddingBottom: 12,
              minHeight: 'unset',
            },
            '& fieldset': {
              borderColor: DESIGN_TOKENS.colors.borderStrong,
            },
            '&:hover fieldset': {
              borderColor: DESIGN_TOKENS.colors.inkSecondary,
            },
            '&.Mui-focused fieldset': {
              borderColor: DESIGN_TOKENS.colors.focusRing,
              borderWidth: 2,
            },
          },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            color: DESIGN_TOKENS.colors.inkSecondary,
            fontSize: '1rem',
            '&.Mui-focused': {
              color: DESIGN_TOKENS.colors.brandPrimary,
            },
          },
        },
      },
      MuiFormHelperText: {
        styleOverrides: {
          root: {
            fontSize: '0.875rem',
            lineHeight: 1.45,
            marginTop: 6,
          },
        },
      },
      MuiFormControlLabel: {
        styleOverrides: {
          root: {
            minHeight: DESIGN_TOKENS.controls.touchTargetMin,
          },
          label: {
            fontSize: '1rem',
          },
        },
      },
      MuiCheckbox: {
        styleOverrides: {
          root: {
            padding: 10,
          },
        },
      },
      MuiRadio: {
        styleOverrides: {
          root: {
            padding: 10,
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
              fontSize: '0.875rem',
              lineHeight: 1.4,
              borderBottom: `1px solid ${DESIGN_TOKENS.colors.border}`,
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            fontSize: '1rem',
            lineHeight: '1.5rem',
            borderBottom: `1px solid ${DESIGN_TOKENS.colors.border}`,
            paddingTop: 14,
            paddingBottom: 14,
          },
        },
      },
      MuiDialog: {
        defaultProps: {
          slots: {
            transition: ResponsiveDialogTransition,
          },
        },
        styleOverrides: {
          container: ({ theme }) => ({
            [theme.breakpoints.down('sm')]: {
              alignItems: 'flex-end',
              justifyContent: 'center',
            },
          }),
          paper: ({ theme }) => ({
            borderRadius: DESIGN_TOKENS.radius.lg,
            border: `1px solid ${DESIGN_TOKENS.colors.border}`,
            [theme.breakpoints.down('sm')]: {
              margin: 0,
              width: '100%',
              maxWidth: '100%',
              height: 'auto',
              maxHeight: 'calc(100dvh - 16px)',
              borderTopLeftRadius: DESIGN_TOKENS.radius.lg,
              borderTopRightRadius: DESIGN_TOKENS.radius.lg,
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              borderBottom: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              '&.MuiDialog-paperWidthXs, &.MuiDialog-paperWidthSm, &.MuiDialog-paperWidthMd, &.MuiDialog-paperWidthLg, &.MuiDialog-paperWidthXl, &.MuiDialog-paperFullWidth, &.MuiDialog-paperFullScreen': {
                margin: 0,
                width: '100%',
                maxWidth: '100%',
                height: 'auto',
                maxHeight: 'calc(100dvh - 16px)',
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
              },
            },
          }),
          paperFullWidth: ({ theme }) => ({
            [theme.breakpoints.down('sm')]: {
              width: '100%',
              maxWidth: '100%',
              margin: 0,
            },
          }),
        },
      },
      MuiDialogActions: {
        styleOverrides: {
          root: ({ theme }) => ({
            [theme.breakpoints.down('sm')]: {
              padding: '12px 16px',
              paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
              gap: 8,
              flexWrap: 'wrap',
              '& > button': {
                width: '100%',
                marginLeft: '0 !important',
              },
            },
          }),
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: DESIGN_TOKENS.radius.md,
            border: `1px solid ${DESIGN_TOKENS.colors.border}`,
            fontSize: '0.875rem',
          },
        },
      },
      MuiStepLabel: {
        styleOverrides: {
          label: {
            fontWeight: 500,
            fontSize: '0.875rem',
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
