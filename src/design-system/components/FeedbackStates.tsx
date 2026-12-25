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
  compact = false,
}: {
  title: string;
  subtitle?: string;
  breadcrumbs?: readonly BreadcrumbItem[];
  actions?: React.ReactNode;
  compact?: boolean;
}) {
  const { dict } = useLocalization();
  return (
    <Box sx={{ mb: compact ? { xs: 1.75, md: 2.75 } : 3.5 }}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumbs
          aria-label={dict.nav.breadcrumbLabel}
          sx={{
            mb: compact ? { xs: 0.75, md: 1 } : 1.25,
            fontSize: '0.875rem',
            '& .MuiBreadcrumbs-ol': { flexWrap: 'wrap', rowGap: 0.25, alignItems: 'center' },
          }}
        >
          {breadcrumbs.map((crumb, idx) =>
            crumb.to && idx < breadcrumbs.length - 1 ? (
              <MuiLink
                key={crumb.label}
                component={RouterLink}
                to={crumb.to}
                underline="hover"
                color="text.secondary"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: { xs: 44, sm: 'auto' },
                  fontWeight: 500,
                  fontSize: '0.875rem',
                }}
              >
                {crumb.label}
              </MuiLink>
            ) : (
              <Typography
                key={crumb.label}
                aria-current="page"
                color="text.primary"
                sx={{ fontSize: '0.875rem', fontWeight: 600 }}
              >
                {crumb.label}
              </Typography>
            )
          )}
        </Breadcrumbs>
      )}
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={compact ? { xs: 1, sm: 2 } : 2}
        sx={{ alignItems: { xs: 'flex-start', sm: 'flex-end' }, justifyContent: 'space-between' }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography
            variant="h2"
            component="h1"
            sx={{
              fontSize: compact
                ? { xs: '1.375rem', sm: '1.625rem', md: '2rem' }
                : { xs: '1.75rem', md: '2.125rem' },
              textWrap: 'balance',
            }}
          >
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: compact ? 0.35 : 0.75, maxWidth: 740 }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        {actions && (
          <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap', flexShrink: 0 }}>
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
  stepNumber,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  stepNumber?: string;
}) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1.5}
      sx={{
        alignItems: { xs: 'flex-start', sm: 'center' },
        justifyContent: 'space-between',
        mb: 2.5,
        pb: 1.5,
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
        {stepNumber && (
          <Box
            aria-hidden="true"
            sx={{
              px: 1.25,
              py: 0.5,
              borderRadius: 1.5,
              backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
              color: DESIGN_TOKENS.colors.brandPrimary,
              fontWeight: 700,
              fontSize: '0.875rem',
              flexShrink: 0,
            }}
          >
            {stepNumber}
          </Box>
        )}
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" component="h2" sx={{ fontSize: '1.125rem', fontWeight: 700 }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.35 }}>
              {subtitle}
            </Typography>
          )}
        </Box>
      </Stack>
      {action}
    </Stack>
  );
}

export function MetricCard({
  label,
  value,
  helper,
  emphasis = 'default',
  icon,
}: {
  label: string;
  value: number | string;
  helper?: string;
  emphasis?: 'default' | 'primary' | 'warning' | 'success';
  icon?: React.ReactNode;
}) {
  const { language } = useLocalization();
  const palette =
    emphasis === 'primary'
      ? { color: DESIGN_TOKENS.colors.brandPrimary, bg: '#EBF3F7' }
      : emphasis === 'warning'
        ? { color: DESIGN_TOKENS.colors.statusWarning, bg: '#FAF3E8' }
        : emphasis === 'success'
          ? { color: DESIGN_TOKENS.colors.statusSuccess, bg: '#EAF5F0' }
          : { color: DESIGN_TOKENS.colors.inkPrimary, bg: '#F2F5F7' };

  return (
    <Box
      sx={{
        height: '100%',
        p: { xs: 2, sm: 2.5 },
        borderRadius: '16px',
        backgroundColor: '#FFFFFF',
        border: '1px solid #E4E9ED',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 1.25,
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, fontSize: '0.875rem' }}>
          {label}
        </Typography>
        {icon && (
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: '10px',
              backgroundColor: palette.bg,
              color: palette.color,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {icon}
          </Box>
        )}
      </Stack>
      <Box>
        <Typography
          variant="h4"
          className="tabular-nums"
          sx={{
            fontWeight: 700,
            fontSize: { xs: '1.625rem', sm: '1.875rem' },
            lineHeight: 1.15,
            color: palette.color,
          }}
        >
          {typeof value === 'number' ? toLocaleDigits(value, language) : value}
        </Typography>
        {helper && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {helper}
          </Typography>
        )}
      </Box>
    </Box>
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
