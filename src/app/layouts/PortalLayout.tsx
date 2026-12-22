import React, { useMemo, useState } from 'react';
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  ButtonBase,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  DashboardOutlined as DashboardOutlinedIcon,
  DashboardRounded as DashboardRoundedIcon,
  DescriptionOutlined as DescriptionOutlinedIcon,
  DescriptionRounded as DescriptionRoundedIcon,
  LogoutOutlined as LogoutOutlinedIcon,
  Menu as MenuIcon,
  MenuOpen as MenuOpenIcon,
  ManageAccountsOutlined as ManageAccountsOutlinedIcon,
  ManageAccountsRounded as ManageAccountsRoundedIcon,
  NotificationsNoneOutlined as NotificationsNoneOutlinedIcon,
  NotificationsRounded as NotificationsRoundedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
  VerifiedUserRounded as VerifiedUserRoundedIcon,
  VolunteerActivismOutlined as VolunteerActivismOutlinedIcon,
} from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { CitizenPermission } from '../../api/contracts/types';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { BrandIdentity } from '../../design-system/components/BrandIdentity';
import { LanguageSelector } from '../../design-system/components/LanguageSelector';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { selectDisplayName } from '../../utilities/localizeRecord';
import { buildQueryScope, citizenQueryKeys } from '../configuration/queryKeys';
import { hasAccountPermission } from '../configuration/sessionRules';
import { useAuth } from '../providers/AuthProvider';

const SIDEBAR_EXPANDED = 276;
const SIDEBAR_COLLAPSED = 68;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PortalLayout() {
  const { user, accessToken, sessionGeneration, signOut } = useAuth();
  const { dict, language } = useLocalization();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const { data: notifications = [] } = useQuery({
    queryKey: citizenQueryKeys.notifications(queryScope, language),
    queryFn: ({ signal }) => citizenApi.listNotifications(accessToken, signal, language),
    enabled: Boolean(accessToken),
  });

  const unreadCount = notifications.filter((n) => !n.read).length;
  const displayName = user
    ? selectDisplayName(language, user.fullNameEn, user.fullNameBn)
    : '';
  const initials = getInitials(displayName);

  const rawNavLinks: Array<{
    label: string;
    mobileLabel?: string;
    to: string;
    icon: React.ReactNode;
    activeIcon: React.ReactNode;
    badge?: number;
    permission?: CitizenPermission;
  }> = [
    {
      label: dict.nav.dashboard,
      to: '/portal/individual',
      icon: <DashboardOutlinedIcon fontSize="small" />,
      activeIcon: <DashboardRoundedIcon fontSize="small" />,
    },
    {
      label: dict.nav.applications,
      mobileLabel: dict.dashboard.metricTotal,
      to: '/portal/applications',
      icon: <DescriptionOutlinedIcon fontSize="small" />,
      activeIcon: <DescriptionRoundedIcon fontSize="small" />,
    },
    {
      label: dict.nav.reports,
      to: '/portal/reports',
      icon: <VerifiedUserOutlinedIcon fontSize="small" />,
      activeIcon: <VerifiedUserRoundedIcon fontSize="small" />,
      permission: 'VIEW_VERIFICATION_REPORTS',
    },
    {
      label: dict.nav.notifications,
      to: '/portal/notifications',
      icon: <NotificationsNoneOutlinedIcon fontSize="small" />,
      activeIcon: <NotificationsRoundedIcon fontSize="small" />,
      badge: unreadCount,
    },
    {
      label: dict.nav.profile,
      to: '/portal/profile',
      icon: <ManageAccountsOutlinedIcon fontSize="small" />,
      activeIcon: <ManageAccountsRoundedIcon fontSize="small" />,
    },
  ];

  const navLinks = rawNavLinks.filter(
    (item) => !item.permission || hasAccountPermission(user, item.permission)
  );

  const isPathActive = (to: string) =>
    location.pathname === to ||
    (to === '/portal/applications' && location.pathname.startsWith('/portal/applications/'));

  const activeNavLabel =
    navLinks.find((item) => isPathActive(item.to))?.label ?? dict.nav.portal;

  const handleSignOut = async () => {
    const result = await signOut();
    navigate(result.serverRevoked ? '/auth/login' : '/auth/login?logout=partial', {
      replace: true,
      state: null,
    });
  };

  const sidebarWidth = sidebarCollapsed ? SIDEBAR_COLLAPSED : SIDEBAR_EXPANDED;

  return (
    <Box
      sx={{
        display: 'flex',
        minHeight: '100dvh',
        backgroundColor: '#F3F6F8',
      }}
    >
      {/* Desktop collapsible navigation rail */}
      <Box
        component="nav"
        aria-label={dict.nav.portalNavLabel}
        sx={{
          display: { xs: 'none', lg: 'flex' },
          flexDirection: 'column',
          width: sidebarWidth,
          flexShrink: 0,
          position: 'sticky',
          top: 0,
          height: '100dvh',
          backgroundColor: '#FFFFFF',
          borderRight: '1px solid #E2E8EC',
          transition: 'width 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          overflow: 'hidden',
        }}
      >
        <Stack
          direction="row"
          sx={{
            px: sidebarCollapsed ? 1 : 2,
            height: 68,
            alignItems: 'center',
            justifyContent: sidebarCollapsed ? 'center' : 'space-between',
            flexShrink: 0,
          }}
        >
          {!sidebarCollapsed && (
            <Box sx={{ minWidth: 0, overflow: 'hidden' }}>
              <BrandIdentity variant="sidebar" to="/portal/individual" />
            </Box>
          )}
          <Tooltip title={sidebarCollapsed ? dict.nav.openPortalNavLabel : dict.common.close} placement="right">
            <IconButton
              size="small"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={dict.nav.openPortalNavLabel}
              sx={{
                minWidth: 36,
                minHeight: 36,
                width: 36,
                height: 36,
                borderRadius: '10px',
                color: DESIGN_TOKENS.colors.inkSecondary,
                '&:hover': { backgroundColor: '#F1F5F7' },
              }}
            >
              {sidebarCollapsed ? (
                <MenuIcon sx={{ fontSize: 20 }} />
              ) : (
                <MenuOpenIcon sx={{ fontSize: 20 }} />
              )}
            </IconButton>
          </Tooltip>
        </Stack>

        <List sx={{ px: sidebarCollapsed ? 1 : 1.5, py: 1.5, flexGrow: 1 }}>
          {navLinks.map((item) => {
            const selected = isPathActive(item.to);
            const btn = (
              <ListItemButton
                key={item.to}
                component={RouterLink}
                to={item.to}
                selected={selected}
                sx={{
                  minHeight: 44,
                  justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                  px: sidebarCollapsed ? 0 : 1.75,
                  borderRadius: '12px',
                  mb: 0.5,
                  color: selected ? DESIGN_TOKENS.colors.brandPrimaryDark : DESIGN_TOKENS.colors.inkSecondary,
                  '&.Mui-selected': {
                    backgroundColor: '#EBF3F7',
                    color: DESIGN_TOKENS.colors.brandPrimaryDark,
                    '&:hover': { backgroundColor: '#E3EEF4' },
                    '& .MuiListItemIcon-root': {
                      color: DESIGN_TOKENS.colors.brandPrimary,
                    },
                  },
                  '&:hover': {
                    backgroundColor: '#F3F6F8',
                  },
                }}
              >
                <ListItemIcon
                  sx={{
                    minWidth: sidebarCollapsed ? 0 : 34,
                    justifyContent: 'center',
                    color: selected ? DESIGN_TOKENS.colors.brandPrimary : DESIGN_TOKENS.colors.inkSecondary,
                  }}
                >
                  {item.badge && sidebarCollapsed ? (
                    <Badge
                      badgeContent={item.badge}
                      color="error"
                      sx={{
                        '& .MuiBadge-badge': {
                          fontSize: '0.625rem',
                          height: 16,
                          minWidth: 16,
                          px: 0.4,
                          top: 1,
                          right: 1,
                        },
                      }}
                    >
                      {selected ? item.activeIcon : item.icon}
                    </Badge>
                  ) : selected ? (
                    item.activeIcon
                  ) : (
                    item.icon
                  )}
                </ListItemIcon>
                {!sidebarCollapsed && (
                  <>
                    <ListItemText
                      primary={item.label}
                      slotProps={{
                        primary: {
                          sx: {
                            fontSize: '0.9375rem',
                            fontWeight: selected ? 600 : 500,
                            whiteSpace: 'nowrap',
                          },
                        },
                      }}
                    />
                    {item.badge ? (
                      <Box
                        component="span"
                        sx={{
                          minWidth: 20,
                          height: 20,
                          px: 0.75,
                          borderRadius: '999px',
                          backgroundColor: '#B42318',
                          color: '#FFFFFF',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          lineHeight: 1,
                          ml: 1,
                        }}
                      >
                        {item.badge}
                      </Box>
                    ) : null}
                  </>
                )}
              </ListItemButton>
            );
            return sidebarCollapsed ? (
              <Tooltip key={item.to} title={item.label} placement="right">
                {btn}
              </Tooltip>
            ) : (
              btn
            );
          })}
        </List>

        <Divider sx={{ borderColor: '#E9EEF1' }} />
        <Box sx={{ p: sidebarCollapsed ? 1 : 1.5 }}>
          <Tooltip title={sidebarCollapsed ? dict.nav.wellbeing : ''} placement="right">
            <ListItemButton
              component={RouterLink}
              to="/wellbeing"
              sx={{
                minHeight: 42,
                justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                px: sidebarCollapsed ? 0 : 1.75,
                borderRadius: '12px',
                mb: 0.25,
                color: DESIGN_TOKENS.colors.inkSecondary,
                '&:hover': { backgroundColor: '#F3F6F8' },
              }}
            >
              <ListItemIcon sx={{ minWidth: sidebarCollapsed ? 0 : 34, justifyContent: 'center', color: 'inherit' }}>
                <VolunteerActivismOutlinedIcon fontSize="small" />
              </ListItemIcon>
              {!sidebarCollapsed && (
                <ListItemText
                  primary={dict.nav.wellbeing}
                  slotProps={{ primary: { sx: { fontSize: '0.875rem', fontWeight: 500, whiteSpace: 'nowrap' } } }}
                />
              )}
            </ListItemButton>
          </Tooltip>
          <Tooltip title={sidebarCollapsed ? dict.nav.signOut : ''} placement="right">
            <ListItemButton
              onClick={handleSignOut}
              sx={{
                minHeight: 42,
                justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                px: sidebarCollapsed ? 0 : 1.75,
                borderRadius: '12px',
                color: DESIGN_TOKENS.colors.statusError,
                '&:hover': { backgroundColor: DESIGN_TOKENS.colors.statusErrorBg },
              }}
            >
              <ListItemIcon sx={{ minWidth: sidebarCollapsed ? 0 : 34, justifyContent: 'center', color: 'inherit' }}>
                <LogoutOutlinedIcon fontSize="small" />
              </ListItemIcon>
              {!sidebarCollapsed && (
                <ListItemText
                  primary={dict.nav.signOut}
                  slotProps={{ primary: { sx: { fontSize: '0.875rem', fontWeight: 500, whiteSpace: 'nowrap' } } }}
                />
              )}
            </ListItemButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Main Content Shell */}
      <Box sx={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <AppBar
          position="sticky"
          color="inherit"
          elevation={0}
          sx={{
            backgroundColor: 'rgba(255, 255, 255, 0.92)',
            backdropFilter: 'blur(12px)',
            borderBottom: '1px solid #E2E8EC',
          }}
        >
          <Toolbar
            sx={{
              minHeight: { xs: 56, lg: 68 },
              height: { xs: 56, lg: 68 },
              justifyContent: 'space-between',
              px: { xs: 1.5, sm: 2.5, lg: 4 },
              gap: 1,
            }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, overflow: 'hidden' }}>
              <Box sx={{ display: { xs: 'inline-flex', lg: 'none' }, minWidth: 0, overflow: 'hidden' }}>
                <BrandIdentity variant="header" to="/portal/individual" />
              </Box>
              <Typography
                variant="subtitle1"
                noWrap
                sx={{
                  display: { xs: 'none', lg: 'block' },
                  fontWeight: 600,
                  fontSize: '1.05rem',
                  color: DESIGN_TOKENS.colors.inkPrimary,
                }}
              >
                {activeNavLabel}
              </Typography>
            </Stack>

            <Stack direction="row" spacing={{ xs: 0.75, sm: 1.25 }} sx={{ alignItems: 'center', flexShrink: 0 }}>
              <LanguageSelector variant="compact" />
              <IconButton
                component={RouterLink}
                to="/portal/notifications"
                aria-label={dict.nav.notifications}
                sx={{
                  display: { xs: 'none', lg: 'inline-flex' },
                  minWidth: 40,
                  minHeight: 40,
                  width: 40,
                  height: 40,
                  borderRadius: '10px',
                  '&:hover': { backgroundColor: '#F1F5F7' },
                }}
              >
                <Badge
                  badgeContent={unreadCount}
                  color="error"
                  sx={{
                    '& .MuiBadge-badge': {
                      fontSize: '0.6875rem',
                      height: 18,
                      minWidth: 18,
                    },
                  }}
                >
                  <NotificationsNoneOutlinedIcon sx={{ fontSize: 21 }} />
                </Badge>
              </IconButton>
              {user && (
                <ButtonBase
                  component={RouterLink}
                  to="/portal/profile"
                  sx={{
                    display: { xs: 'none', lg: 'inline-flex' },
                    alignItems: 'center',
                    gap: 1,
                    pl: 0.5,
                    pr: 1.5,
                    py: 0.5,
                    borderRadius: '999px',
                    border: '1px solid #E2E8EC',
                    backgroundColor: '#FFFFFF',
                    transition: 'background-color 150ms ease',
                    '&:hover': { backgroundColor: '#F5F8FA' },
                  }}
                >
                  <Avatar
                    sx={{
                      width: 30,
                      height: 30,
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      backgroundColor: DESIGN_TOKENS.colors.brandPrimary,
                      color: '#FFFFFF',
                    }}
                  >
                    {initials}
                  </Avatar>
                  <Typography
                    variant="body2"
                    noWrap
                    sx={{
                      maxWidth: 140,
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      color: DESIGN_TOKENS.colors.inkPrimary,
                    }}
                  >
                    {displayName.split(' ')[0]}
                  </Typography>
                </ButtonBase>
              )}
            </Stack>
          </Toolbar>
        </AppBar>

        <Box
          component="main"
          sx={{
            flexGrow: 1,
            minWidth: 0,
            px: { xs: 2, sm: 3, lg: 4 },
            pt: { xs: 2.25, sm: 3, lg: 3.5 },
            pb: {
              xs: 'calc(84px + env(safe-area-inset-bottom))',
              lg: 5,
            },
            maxWidth: 1180,
            width: '100%',
            mx: 'auto',
          }}
        >
          <Outlet />
        </Box>
      </Box>

      {/* Mobile Native Bottom Tab Bar (< 1200px / lg) */}
      <Box
        component="nav"
        aria-label={dict.nav.portalNavLabel}
        sx={{
          display: { xs: 'grid', lg: 'none' },
          gridTemplateColumns: `repeat(${navLinks.length}, minmax(0, 1fr))`,
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 1100,
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(12px)',
          borderTop: '1px solid #E2E8EC',
          pt: 0.5,
          pb: 'max(6px, env(safe-area-inset-bottom))',
          minHeight: 62,
        }}
      >
        {navLinks.map((item) => {
          const selected = isPathActive(item.to);
          return (
            <ButtonBase
              key={item.to}
              component={RouterLink}
              to={item.to}
              aria-current={selected ? 'page' : undefined}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 50,
                px: 0.5,
                py: 0.5,
                gap: 0.35,
                borderRadius: '10px',
                color: selected ? DESIGN_TOKENS.colors.brandPrimary : DESIGN_TOKENS.colors.inkSecondary,
                transition: 'color 150ms ease, transform 120ms ease',
                '&:active': { transform: 'scale(0.95)' },
              }}
            >
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  px: 1.5,
                  py: 0.25,
                  borderRadius: '999px',
                  backgroundColor: selected ? '#EBF3F7' : 'transparent',
                }}
              >
                {item.badge ? (
                  <Badge
                    badgeContent={item.badge}
                    color="error"
                    sx={{
                      '& .MuiBadge-badge': {
                        fontSize: '0.6rem',
                        height: 15,
                        minWidth: 15,
                        px: 0.35,
                        top: 2,
                        right: 0,
                      },
                    }}
                  >
                    {selected ? item.activeIcon : item.icon}
                  </Badge>
                ) : selected ? (
                  item.activeIcon
                ) : (
                  item.icon
                )}
              </Box>
              <Typography
                component="span"
                noWrap
                sx={{
                  fontSize: '0.6875rem',
                  fontWeight: selected ? 700 : 500,
                  lineHeight: 1.15,
                  maxWidth: '100%',
                  color: 'inherit',
                }}
              >
                {item.mobileLabel ?? item.label}
              </Typography>
            </ButtonBase>
          );
        })}
      </Box>
    </Box>
  );
}
