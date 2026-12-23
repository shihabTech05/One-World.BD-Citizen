import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Collapse,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import {
  ArrowForward as ArrowForwardIcon,
  CalendarMonthOutlined as CalendarMonthOutlinedIcon,
  DoneAll as DoneAllIcon,
} from '@mui/icons-material';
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
import { formatDateTime, toLocaleDigits } from '../../utilities/format';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

export function NotificationsPage() {
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const [showDates, setShowDates] = useState(false);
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
        compact
        title={dict.notifications.title}
        actions={
          unreadCount > 0 ? (
            <Button
              size="small"
              variant="outlined"
              startIcon={<DoneAllIcon sx={{ fontSize: 18 }} />}
              disabled={markAllMutation.isPending || markReadMutation.isPending}
              onClick={() => markAllMutation.mutate()}
              sx={{ borderRadius: '10px' }}
            >
              {dict.notifications.markAllRead}
            </Button>
          ) : undefined
        }
      />

      {/* Clean segmented toggle + collapsible date filters */}
      <Stack spacing={1.5} sx={{ mb: 2.5 }}>
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Stack
            direction="row"
            spacing={0.5}
            sx={{ p: 0.5, borderRadius: '12px', backgroundColor: '#E9EEF2', display: 'inline-flex' }}
          >
            {([
              { key: 'ALL', label: dict.notifications.filterAll },
              { key: 'UNREAD', label: `${dict.notifications.filterUnread} (${toLocaleDigits(unreadCount, language)})` },
            ] as const).map((tab) => (
              <ButtonBase
                key={tab.key}
                aria-pressed={filter === tab.key}
                onClick={() => setFilter(tab.key)}
                sx={{
                  px: 2,
                  py: 0.85,
                  minHeight: 44,
                  borderRadius: '9px',
                  fontSize: '0.875rem',
                  fontWeight: filter === tab.key ? 700 : 500,
                  backgroundColor: filter === tab.key ? '#FFFFFF' : 'transparent',
                  color: filter === tab.key ? DESIGN_TOKENS.colors.inkPrimary : DESIGN_TOKENS.colors.inkSecondary,
                  boxShadow: filter === tab.key ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                  '&:focus-visible': {
                    outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                    outlineOffset: 2,
                  },
                }}
              >
                {tab.label}
              </ButtonBase>
            ))}
          </Stack>

          <Button
            size="small"
            variant={showDates || Boolean(dateFrom || dateTo) ? 'contained' : 'text'}
            startIcon={<CalendarMonthOutlinedIcon sx={{ fontSize: 18 }} />}
            aria-expanded={showDates}
            onClick={() => setShowDates((prev) => !prev)}
            sx={{ borderRadius: '10px', minHeight: 44 }}
          >
            {dict.common.filter}
          </Button>
        </Stack>

        <Collapse in={showDates}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ pt: 0.5 }}>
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
        </Collapse>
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
        (() => {
          const isFilteredEmpty = notifications.length > 0 && (filter !== 'ALL' || Boolean(dateFrom || dateTo));
          return (
            <EmptyState
              title={isFilteredEmpty ? dict.notifications.filteredEmptyTitle : dict.notifications.emptyTitle}
              description={isFilteredEmpty ? dict.notifications.filteredEmptyDesc : dict.notifications.emptyDesc}
              action={
                isFilteredEmpty ? (
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() => {
                      setFilter('ALL');
                      setDateFrom('');
                      setDateTo('');
                    }}
                  >
                    {dict.common.clearFilters}
                  </Button>
                ) : undefined
              }
            />
          );
        })()
      ) : (
        <Stack spacing={2}>
          {filtered.some((item) => item.englishFallback) && (
            <Alert severity="info">{dict.common.backendContentEnglishNotice}</Alert>
          )}
          <Box
            sx={{
              backgroundColor: '#FFFFFF',
              borderRadius: '18px',
              border: '1px solid #E4E9ED',
              overflow: 'hidden',
            }}
          >
            <Stack divider={<Divider sx={{ borderColor: '#EEF2F5' }} />}>
              {filtered.map((item) => {
                const safeTarget = sanitizeNotificationActionPath(item.actionPath, user);
                return (
                  <Box
                    key={item.notificationId}
                    sx={{
                      p: { xs: 2, sm: 2.5 },
                      backgroundColor: item.read ? '#FFFFFF' : '#F2F7FA',
                    }}
                  >
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={1.5}
                      sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
                    >
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
                          <Typography variant="subtitle1" sx={{ fontWeight: item.read ? 600 : 700, fontSize: '0.95rem' }}>
                            {item.title}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            className="tabular-nums"
                            sx={{
                              flexBasis: { xs: '100%', sm: 'auto' },
                              '& .desktop-dot': { display: { xs: 'none', sm: 'inline' } },
                            }}
                          >
                            <Box component="span" className="desktop-dot">· </Box>
                            {formatDateTime(item.createdAt, language, true)}
                          </Typography>
                        </Stack>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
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
                            sx={{ minHeight: 40, whiteSpace: 'normal', textAlign: 'left' }}
                          >
                            {dict.notifications.markRead}
                          </Button>
                        )}
                        {item.actionPath && (
                          <Button
                            size="small"
                            variant="outlined"
                            endIcon={<ArrowForwardIcon sx={{ fontSize: 16 }} />}
                            sx={{ borderRadius: '10px', minHeight: 40, whiteSpace: 'normal' }}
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
                  </Box>
                );
              })}
            </Stack>
          </Box>
        </Stack>
      )}
    </Box>
  );
}
