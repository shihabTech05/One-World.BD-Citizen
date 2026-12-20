import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import { DoneAll as DoneAllIcon } from '@mui/icons-material';
import { ArrowForward as ArrowForwardIcon } from '@mui/icons-material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { formatUserFacingApiError } from '../../api/contracts/runtimeValidators';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { sanitizeNotificationActionPath } from '../../app/configuration/sessionRules';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { CitizenTextField } from '../../design-system/components/FormControls';
import { formatDateTime } from '../../utilities/format';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

export function NotificationsPage() {
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [unavailableNotice, setUnavailableNotice] = useState(false);

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const notifQuery = useQuery({
    queryKey: citizenQueryKeys.notifications(queryScope, language),
    queryFn: ({ signal }) => citizenApi.listNotifications(accessToken, signal, language),
    enabled: Boolean(accessToken),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => citizenApi.markNotificationRead(accessToken, id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.notifications(queryScope) }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => citizenApi.markAllNotificationsRead(accessToken, language),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.notifications(queryScope) }),
  });

  const notifications = notifQuery.data ?? [];
  const unreadCount = notifications.filter((n) => !n.read).length;

  const filtered = useMemo(() => {
    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00.000Z`) : Number.NaN;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59.999Z`) : Number.NaN;
    return notifications.filter((n) => {
      if (filter === 'UNREAD' && n.read) return false;
      if (Number.isFinite(fromMs) || Number.isFinite(toMs)) {
        const ms = Date.parse(n.createdAt);
        if (!Number.isFinite(ms)) return false;
        if (Number.isFinite(fromMs) && ms < fromMs) return false;
        if (Number.isFinite(toMs) && ms > toMs) return false;
      }
      return true;
    });
  }, [notifications, filter, dateFrom, dateTo]);

  return (
    <Box>
      <PageHeader
        title={dict.notifications.title}
        subtitle={dict.notifications.subtitle}
        breadcrumbs={[
          { label: dict.nav.portal, to: '/portal/individual' },
          { label: dict.nav.notifications },
        ]}
        actions={
          unreadCount > 0 ? (
            <Button
              variant="outlined"
              startIcon={<DoneAllIcon />}
              disabled={markAllMutation.isPending || markReadMutation.isPending}
              onClick={() => markAllMutation.mutate()}
            >
              {dict.notifications.markAllRead}
            </Button>
          ) : undefined
        }
      />

      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.5}
        useFlexGap
        sx={{ mb: 2.5, alignItems: { xs: 'stretch', md: 'center' }, flexWrap: 'wrap' }}
      >
        <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Button
            variant={filter === 'ALL' ? 'contained' : 'outlined'}
            onClick={() => setFilter('ALL')}
          >
            {dict.notifications.filterAll}
          </Button>
          <Button
            variant={filter === 'UNREAD' ? 'contained' : 'outlined'}
            onClick={() => setFilter('UNREAD')}
          >
            {dict.notifications.filterUnread} ({unreadCount})
          </Button>
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ ml: { md: 'auto' } }}>
          <CitizenTextField
            id="notifications-filter-from"
            label={dict.notifications.filterDateFrom}
            type="date"
            size="small"
            fullWidth={false}
            value={dateFrom}
            onValueChange={setDateFrom}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <CitizenTextField
            id="notifications-filter-to"
            label={dict.notifications.filterDateTo}
            type="date"
            size="small"
            fullWidth={false}
            value={dateTo}
            onValueChange={setDateTo}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          {(dateFrom || dateTo) && (
            <Button
              variant="text"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
            >
              {dict.common.clearFilters}
            </Button>
          )}
        </Stack>
      </Stack>

      {unavailableNotice && (
        <Alert severity="info" sx={{ mb: 2 }} onClose={() => setUnavailableNotice(false)}>
          {dict.notifications.unavailableTargetNotice}
        </Alert>
      )}

      {(markReadMutation.error || markAllMutation.error) && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {formatUserFacingApiError(markReadMutation.error || markAllMutation.error, dict)}
        </Alert>
      )}
      {notifQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : notifQuery.error ? (
        <ErrorState
          message={formatUserFacingApiError(notifQuery.error, dict)}
          onRetry={() => notifQuery.refetch()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState title={dict.notifications.emptyTitle} description={dict.notifications.emptyDesc} />
      ) : (
        <Stack spacing={2}>
          {filtered.some((item) => item.englishFallback) && (
            <Alert severity="info">{dict.common.backendContentEnglishNotice}</Alert>
          )}
          <Card variant="outlined">
            <Stack divider={<Divider />}>
              {filtered.map((item) => {
                const safeTarget = sanitizeNotificationActionPath(item.actionPath, user);
                return (
                  <CardContent
                    key={item.notificationId}
                    sx={{
                      p: { xs: 2.5, sm: 3 },
                      backgroundColor: item.read ? 'background.paper' : DESIGN_TOKENS.colors.brandPrimaryLight,
                    }}
                  >
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1.5}
                      sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                          <Typography variant="subtitle1" sx={{ fontWeight: item.read ? 600 : 700, fontSize: '1rem' }}>
                            {item.title}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" className="tabular-nums">
                            · {formatDateTime(item.createdAt, language, true)}
                          </Typography>
                        </Stack>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                          {item.body}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={1} useFlexGap sx={{ flexShrink: 0, flexWrap: 'wrap' }}>
                        {!item.read && (
                          <Button
                            size="small"
                            variant="text"
                            disabled={markReadMutation.isPending || markAllMutation.isPending}
                            onClick={() => markReadMutation.mutate(item.notificationId)}
                          >
                            {dict.notifications.markRead}
                          </Button>
                        )}
                        {item.actionPath && (
                          <Button
                            size="small"
                            variant="outlined"
                            endIcon={<ArrowForwardIcon />}
                            onClick={() => {
                              if (!safeTarget) {
                                setUnavailableNotice(true);
                                return;
                              }
                              setUnavailableNotice(false);
                              if (!item.read) markReadMutation.mutate(item.notificationId);
                              navigate(safeTarget);
                            }}
                          >
                            {dict.common.open}
                          </Button>
                        )}
                      </Stack>
                    </Stack>
                  </CardContent>
                );
              })}
            </Stack>
          </Card>
        </Stack>
      )}
    </Box>
  );
}
