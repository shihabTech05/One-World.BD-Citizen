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
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { formatDateTime } from '../../utilities/format';
import {
  isSerbianMissingBackendTranslation,
  selectLocalizedText,
} from '../../utilities/localizeRecord';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

export function NotificationsPage() {
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const notifQuery = useQuery({
    queryKey: citizenQueryKeys.notifications(queryScope),
    queryFn: ({ signal }) => citizenApi.listNotifications(accessToken, signal),
    enabled: Boolean(accessToken),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => citizenApi.markNotificationRead(accessToken, id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.notifications(queryScope) }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => citizenApi.markAllNotificationsRead(accessToken),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.notifications(queryScope) }),
  });

  const notifications = notifQuery.data ?? [];
  const filtered =
    filter === 'UNREAD' ? notifications.filter((n) => !n.read) : notifications;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const dashboardHome =
    user?.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual';

  return (
    <Box>
      <PageHeader
        title={dict.notifications.title}
        subtitle={dict.notifications.subtitle}
        breadcrumbs={[
          { label: dict.nav.portal, to: dashboardHome },
          { label: dict.nav.notifications },
        ]}
        actions={
          unreadCount > 0 ? (
            <Button
              variant="outlined"
              startIcon={<DoneAllIcon />}
              disabled={markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
            >
              {dict.notifications.markAllRead}
            </Button>
          ) : undefined
        }
      />

      <Stack direction="row" spacing={1.25} useFlexGap sx={{ mb: 2.5, flexWrap: 'wrap' }}>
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
          {dict.notifications.filterUnread}
        </Button>
      </Stack>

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
          {filtered.some((item) => isSerbianMissingBackendTranslation(language, item.titleSr)) && (
            <Alert severity="info">{dict.common.backendContentEnglishNotice}</Alert>
          )}
          <Card variant="outlined">
            <Stack divider={<Divider />}>
              {filtered.map((item) => (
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
                          {selectLocalizedText(language, {
                            en: item.titleEn,
                            bn: item.titleBn,
                            sr: item.titleSr,
                          })}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" className="tabular-nums">
                          · {formatDateTime(item.createdAt, language, true)}
                        </Typography>
                      </Stack>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {selectLocalizedText(language, {
                          en: item.bodyEn,
                          bn: item.bodyBn,
                          sr: item.bodySr,
                        })}
                      </Typography>
                    </Box>
                    <Stack direction="row" spacing={1} useFlexGap sx={{ flexShrink: 0, flexWrap: 'wrap' }}>
                      {!item.read && (
                        <Button
                          size="small"
                          variant="text"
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
                            if (!item.read) markReadMutation.mutate(item.notificationId);
                            navigate(item.actionPath!);
                          }}
                        >
                          {dict.common.open}
                        </Button>
                      )}
                    </Stack>
                  </Stack>
                </CardContent>
              ))}
            </Stack>
          </Card>
        </Stack>
      )}
    </Box>
  );
}
