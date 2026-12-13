import React from 'react';
import {
  Alert,
  Box,
  Breadcrumbs,
  Button,
  Card,
  CardContent,
  Link as MuiLink,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import { InboxOutlined as InboxOutlinedIcon } from '@mui/icons-material';
import { ErrorOutlined as ErrorOutlineIcon } from '@mui/icons-material';
import { CheckCircleOutlined as CheckCircleOutlineIcon } from '@mui/icons-material';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import { Link as RouterLink } from 'react-router-dom';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { toLocaleDigits } from '../../utilities/format';

export interface BreadcrumbItem {
  readonly label: string;
  readonly to?: string;
}

export function PageHeader({
  title,
  subtitle,
  breadcrumbs,
  actions,
}: {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly BreadcrumbItem[];
  actions?: React.ReactNode;
}) {
  return (
    <Box sx={{ mb: 3.5 }}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumbs aria-label="breadcrumb" sx={{ mb: 1.25, fontSize: '0.82rem' }}>
          {breadcrumbs.map((crumb, idx) =>
            crumb.to && idx < breadcrumbs.length - 1 ? (
              <MuiLink
                key={crumb.label}
                component={RouterLink}
                to={crumb.to}
                underline="hover"
                color="text.secondary"
                sx={{ fontWeight: 500 }}
              >
                {crumb.label}
              </MuiLink>
            ) : (
              <Typography key={crumb.label} color="text.primary" sx={{ fontSize: '0.82rem', fontWeight: 600 }}>
                {crumb.label}
              </Typography>
            )
          )}
        </Breadcrumbs>
      )}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
       sx={{ alignItems: { xs: 'flex-start', sm: 'flex-end' }, justifyContent: "space-between" }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.5rem', md: '1.85rem' }, textWrap: 'balance' }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75, maxWidth: 740 }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        {actions && (
          <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: "wrap",  shrink: 0 }}>
            {actions}
          </Stack>
        )}
      </Stack>
    </Box>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1}
      sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: "space-between",  mb: 2 }}
    >
      <Box>
        <Typography variant="h6" component="h2" sx={{ fontSize: '1.05rem' }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {action}
    </Stack>
  );
}

export function MetricCard({
  label,
  value,
  helper,
  emphasis = 'default',
}: {
  label: string;
  value: number | string;
  helper?: string;
  emphasis?: 'default' | 'primary' | 'warning' | 'success';
}) {
  const { language } = useLocalization();
  const valueColor =
    emphasis === 'primary'
      ? DESIGN_TOKENS.colors.brandPrimary
      : emphasis === 'warning'
        ? DESIGN_TOKENS.colors.statusWarning
        : emphasis === 'success'
          ? DESIGN_TOKENS.colors.statusSuccess
          : DESIGN_TOKENS.colors.inkPrimary;

  return (
    <Card variant="outlined" sx={{ height: '100%' }}>
      <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
          {label}
        </Typography>
        <Typography
          variant="h4"
          className="tabular-nums"
          sx={{
            mt: 1,
            fontFamily: DESIGN_TOKENS.typography.monoFont,
            fontWeight: 700,
            fontSize: '1.75rem',
            color: valueColor,
          }}
        >
          {typeof value === 'number' ? toLocaleDigits(value, language) : value}
        </Typography>
        {helper && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {helper}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Card variant="outlined">
      <CardContent sx={{ p: 3 }}>
        <Stack spacing={1.75}>
          <Skeleton variant="text" width="38%" height={28} />
          {Array.from({ length: rows }).map((_, index) => (
            <Skeleton key={index} variant="rounded" height={44} />
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card variant="outlined">
      <CardContent sx={{ py: 6, px: 3, textAlign: 'center' }}>
        <InboxOutlinedIcon sx={{ fontSize: 40, color: 'text.secondary', mb: 1.5 }} aria-hidden="true" />
        <Typography variant="h6" gutterBottom>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460, mx: 'auto', mb: action ? 2.5 : 0 }}>
          {description}
        </Typography>
        {action}
      </CardContent>
    </Card>
  );
}

export function ErrorState({
  title,
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  const { dict } = useLocalization();
  return (
    <Card variant="outlined">
      <CardContent sx={{ p: 3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: "space-between" }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
            <ErrorOutlineIcon color="error" sx={{ mt: 0.25 }} aria-hidden="true" />
            <Box>
              <Typography variant="subtitle1" color="error.main">
                {title ?? dict.common.somethingWentWrong}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                {message}
              </Typography>
            </Box>
          </Stack>
          {onRetry && (
            <Button variant="outlined" startIcon={<RefreshIcon />} onClick={onRetry}>
              {dict.common.retry}
            </Button>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

export function SuccessState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Alert
      severity="success"
      icon={<CheckCircleOutlineIcon />}
      sx={{
        p: 2,
        alignItems: 'center',
        backgroundColor: DESIGN_TOKENS.colors.statusSuccessBg,
        borderColor: DESIGN_TOKENS.colors.statusSuccessBorder,
      }}
      action={action}
    >
      <Typography variant="subtitle2" sx={{ color: DESIGN_TOKENS.colors.statusSuccess }}>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {description}
      </Typography>
    </Alert>
  );
}
