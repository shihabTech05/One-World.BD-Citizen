import React from 'react';
import { Box, Typography } from '@mui/material';
import { CheckCircleOutlined as CheckCircleOutlineIcon } from '@mui/icons-material';
import { ErrorOutlined as ErrorOutlineIcon } from '@mui/icons-material';
import { Schedule as ScheduleIcon } from '@mui/icons-material';
import { InfoOutlined as InfoOutlinedIcon } from '@mui/icons-material';
import { EditNote as EditNoteIcon } from '@mui/icons-material';
import { Block as BlockIcon } from '@mui/icons-material';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { useLocalization } from '../../localization/i18n';

export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

const STATUS_TONE_MAP: Record<string, StatusTone> = {
  DRAFT: 'neutral',
  SUBMITTED_PENDING_PAYMENT: 'warning',
  PAID_PENDING_ACTIVATION: 'info',
  BD_OFFICE_INTAKE: 'info',
  EVIDENCE_REQUESTED: 'error',
  REOPENED_FOR_CORRECTION: 'warning',
  SERBIA_OFFICE_PROCESSING: 'info',
  REPORT_RELEASED: 'success',
  CANCELLED: 'neutral',
  UNPAID: 'warning',
  ORDER_CREATED: 'info',
  PAID: 'success',
  FAILED: 'error',
  EXPIRED: 'error',
  RELEASED: 'success',
  SUPERSEDED: 'neutral',
  WITHDRAWN: 'error',
  REVOKED: 'error',
  MISSING: 'neutral',
  UPLOADED: 'info',
  VERIFIED: 'success',
  REJECTED_RESUBMIT_REQUIRED: 'error',
  UNCLAIMED: 'warning',
  PENDING_VERIFICATION: 'info',
  CLAIMED: 'success',
  OPEN: 'error',
  SUBMITTED: 'info',
  RESOLVED: 'success',
};

const TONE_STYLES: Record<StatusTone, { color: string; bg: string; border: string }> = {
  success: {
    color: DESIGN_TOKENS.colors.statusSuccess,
    bg: DESIGN_TOKENS.colors.statusSuccessBg,
    border: DESIGN_TOKENS.colors.statusSuccessBorder,
  },
  warning: {
    color: DESIGN_TOKENS.colors.statusWarning,
    bg: DESIGN_TOKENS.colors.statusWarningBg,
    border: DESIGN_TOKENS.colors.statusWarningBorder,
  },
  error: {
    color: DESIGN_TOKENS.colors.statusError,
    bg: DESIGN_TOKENS.colors.statusErrorBg,
    border: DESIGN_TOKENS.colors.statusErrorBorder,
  },
  info: {
    color: DESIGN_TOKENS.colors.statusInfo,
    bg: DESIGN_TOKENS.colors.statusInfoBg,
    border: DESIGN_TOKENS.colors.statusInfoBorder,
  },
  neutral: {
    color: DESIGN_TOKENS.colors.statusNeutral,
    bg: DESIGN_TOKENS.colors.statusNeutralBg,
    border: DESIGN_TOKENS.colors.border,
  },
};

function getToneIcon(statusKey: string, tone: StatusTone) {
  if (statusKey === 'DRAFT') return <EditNoteIcon sx={{ fontSize: 16 }} aria-hidden="true" />;
  if (statusKey === 'CANCELLED' || statusKey === 'REVOKED' || statusKey === 'WITHDRAWN') {
    return <BlockIcon sx={{ fontSize: 16 }} aria-hidden="true" />;
  }
  switch (tone) {
    case 'success':
      return <CheckCircleOutlineIcon sx={{ fontSize: 16 }} aria-hidden="true" />;
    case 'warning':
      return <ScheduleIcon sx={{ fontSize: 16 }} aria-hidden="true" />;
    case 'error':
      return <ErrorOutlineIcon sx={{ fontSize: 16 }} aria-hidden="true" />;
    case 'info':
      return <InfoOutlinedIcon sx={{ fontSize: 16 }} aria-hidden="true" />;
    default:
      return <InfoOutlinedIcon sx={{ fontSize: 16 }} aria-hidden="true" />;
  }
}

export function StatusChip({ status }: { status: string }) {
  const { dict, t } = useLocalization();
  const isKnownStatus =
    typeof status === 'string' &&
    Object.prototype.hasOwnProperty.call(dict.status, status);
  const tone = isKnownStatus ? (STATUS_TONE_MAP[status] ?? 'neutral') : 'neutral';
  const style = TONE_STYLES[tone];
  const label = isKnownStatus ? t(`status.${status}`) : dict.common.statusUnavailable;

  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1.35,
        py: 0.45,
        borderRadius: `${DESIGN_TOKENS.radius.sm}px`,
        backgroundColor: style.bg,
        border: `1px solid ${style.border}`,
        color: style.color,
        whiteSpace: 'nowrap',
        flexShrink: 0,
        verticalAlign: 'middle',
      }}
    >
      {getToneIcon(status, tone)}
      <Typography
        component="span"
        sx={{
          fontSize: '0.875rem',
          fontWeight: 600,
          lineHeight: 1.25,
          color: 'inherit',
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}
