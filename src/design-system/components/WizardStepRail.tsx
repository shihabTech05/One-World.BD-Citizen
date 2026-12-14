import React, { useState } from 'react';
import {
  Box,
  Button,
  ButtonBase,
  Card,
  CardContent,
  Collapse,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import {
  Check as CheckIcon,
  ErrorOutlineOutlined as ErrorOutlineIcon,
  ExpandLess as ExpandLessIcon,
  ExpandMore as ExpandMoreIcon,
} from '@mui/icons-material';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { toLocaleDigits } from '../../utilities/format';

export interface WizardStepItem {
  readonly id: string;
  readonly label: string;
  readonly completed: boolean;
  readonly active: boolean;
  readonly disabled: boolean;
  readonly hasError?: boolean;
}

export interface WizardStepRailProps {
  readonly steps: readonly WizardStepItem[];
  readonly activeStep: number;
  readonly onSelectStep: (index: number) => void;
}

/**
 * Figma-aligned vertical step navigation rail for the desktop application wizard (240-280px sticky rail)
 * plus compact responsive progress header on tablet/mobile viewports with 0px horizontal overflow.
 */
export function WizardStepRail({
  steps,
  activeStep,
  onSelectStep,
}: WizardStepRailProps) {
  const { dict, language } = useLocalization();
  const [mobileListOpen, setMobileListOpen] = useState(false);

  const totalSteps = steps.length;
  const activeStepItem = steps[activeStep] ?? steps[0];
  const progressValue = totalSteps > 0 ? Math.round(((activeStep + 1) / totalSteps) * 100) : 0;

  const renderStepItems = (onItemClick?: () => void) => (
    <Stack spacing={0.5} component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {steps.map((step, idx) => {
        const isLast = idx === totalSteps - 1;
        const stepNumberText = toLocaleDigits(idx + 1, language).padStart(2, '0');
        const indicatorBg = step.hasError
          ? DESIGN_TOKENS.colors.statusError
          : step.active
            ? DESIGN_TOKENS.colors.brandPrimary
            : step.completed
              ? DESIGN_TOKENS.colors.brandPrimary
              : DESIGN_TOKENS.colors.surface;
        const indicatorColor =
          step.hasError || step.active || step.completed
            ? '#FFFFFF'
            : DESIGN_TOKENS.colors.inkSecondary;
        const indicatorBorder = step.hasError
          ? DESIGN_TOKENS.colors.statusError
          : step.active || step.completed
            ? DESIGN_TOKENS.colors.brandPrimary
            : DESIGN_TOKENS.colors.borderStrong;

        return (
          <Box key={step.id} component="li" sx={{ position: 'relative' }}>
            <ButtonBase
              type="button"
              disabled={step.disabled}
              aria-current={step.active ? 'step' : undefined}
              onClick={() => {
                if (!step.disabled) {
                  onSelectStep(idx);
                  onItemClick?.();
                }
              }}
              sx={{
                width: '100%',
                minHeight: 52,
                px: 1.5,
                py: 1.25,
                borderRadius: `${DESIGN_TOKENS.radius.md}px`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-start',
                gap: 1.5,
                textAlign: 'left',
                backgroundColor: step.active
                  ? DESIGN_TOKENS.colors.brandPrimarySelected
                  : 'transparent',
                opacity: step.disabled ? 0.58 : 1,
                transition: 'background-color 150ms ease',
                '&:hover': !step.disabled
                  ? {
                      backgroundColor: step.active
                        ? DESIGN_TOKENS.colors.brandPrimarySelected
                        : DESIGN_TOKENS.colors.canvas,
                    }
                  : undefined,
                '&:focus-visible': {
                  outline: `2px solid ${DESIGN_TOKENS.colors.brandPrimary}`,
                  outlineOffset: 2,
                },
              }}
            >
              <Box
                sx={{
                  position: 'relative',
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: indicatorBg,
                  color: indicatorColor,
                  border: `1.5px solid ${indicatorBorder}`,
                  fontWeight: 700,
                  fontSize: '0.875rem',
                  flexShrink: 0,
                  zIndex: 1,
                }}
              >
                {step.hasError ? (
                  <ErrorOutlineIcon sx={{ fontSize: 18 }} />
                ) : step.completed && !step.active ? (
                  <CheckIcon sx={{ fontSize: 18 }} />
                ) : (
                  stepNumberText
                )}
              </Box>
              <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                <Typography
                  variant="body2"
                  sx={{
                    fontWeight: step.active ? 700 : step.completed ? 600 : 500,
                    color: step.hasError
                      ? DESIGN_TOKENS.colors.statusError
                      : step.active
                        ? DESIGN_TOKENS.colors.brandPrimary
                        : DESIGN_TOKENS.colors.inkPrimary,
                    lineHeight: 1.35,
                  }}
                >
                  {step.label}
                </Typography>
              </Box>
            </ButtonBase>

            {!isLast && (
              <Box
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  left: 27,
                  top: 44,
                  bottom: -6,
                  width: '2px',
                  backgroundColor: step.completed
                    ? DESIGN_TOKENS.colors.brandPrimary
                    : DESIGN_TOKENS.colors.border,
                  zIndex: 0,
                }}
              />
            )}
          </Box>
        );
      })}
    </Stack>
  );

  return (
    <>
      {/* Mobile & Tablet Compact Progress Bar */}
      <Card variant="outlined" sx={{ display: { xs: 'block', lg: 'none' }, mb: 0.5 }}>
        <CardContent sx={{ px: { xs: 1.5, sm: 2 }, py: { xs: 1.25, sm: 1.75 }, '&:last-child': { pb: { xs: 1.25, sm: 1.75 } } }}>
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}
          >
            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              <Typography variant="body2" color="primary.main" sx={{ fontWeight: 700, fontSize: '0.875rem', lineHeight: 1.2 }}>
                {toLocaleDigits(activeStep + 1, language)} / {toLocaleDigits(totalSteps, language)}
              </Typography>
              <Typography
                variant="subtitle1"
                sx={{
                  fontWeight: 700,
                  lineHeight: 1.25,
                  fontSize: '0.9375rem',
                  overflowWrap: 'anywhere',
                }}
              >
                {activeStepItem?.label}
              </Typography>
            </Box>
            <Button
              type="button"
              variant="outlined"
              size="small"
              aria-expanded={mobileListOpen}
              endIcon={mobileListOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              onClick={() => setMobileListOpen((prev) => !prev)}
              sx={{ px: 1.25, flexShrink: 0 }}
            >
              {dict.wizard.stepsOverviewLabel}
            </Button>
          </Stack>
          <LinearProgress
            variant="determinate"
            value={progressValue}
            aria-label={dict.wizard.progressBarLabel}
            sx={{
              height: 6,
              borderRadius: 3,
              backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
            }}
          />
          <Collapse in={mobileListOpen}>
            <Box sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
              {renderStepItems(() => setMobileListOpen(false))}
            </Box>
          </Collapse>
        </CardContent>
      </Card>

      {/* Desktop Sticky Vertical Stepper Rail */}
      <Card
        variant="outlined"
        sx={{
          display: { xs: 'none', lg: 'block' },
          width: DESIGN_TOKENS.spacing.wizardRailWidth,
          flexShrink: 0,
          position: 'sticky',
          top: DESIGN_TOKENS.spacing.headerHeight + 24,
          alignSelf: 'flex-start',
        }}
      >
        <CardContent sx={{ p: 2.25, '&:last-child': { pb: 2.25 } }}>
          <Box sx={{ px: 1, pb: 2, mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
              <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                {dict.wizard.stepsOverviewLabel}
              </Typography>
              <Typography variant="body2" color="primary.main" sx={{ fontWeight: 700 }}>
                {toLocaleDigits(activeStep + 1, language)} / {toLocaleDigits(totalSteps, language)}
              </Typography>
            </Stack>
            <LinearProgress
              variant="determinate"
              value={progressValue}
              aria-label={dict.wizard.progressBarLabel}
              sx={{
                height: 6,
                borderRadius: 3,
                backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
              }}
            />
          </Box>
          {renderStepItems()}
        </CardContent>
      </Card>
    </>
  );
}
