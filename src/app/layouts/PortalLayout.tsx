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
  LanguageOutlined as LanguageOutlinedIcon,
  LogoutOutlined as LogoutOutlinedIcon,
  ManageAccountsOutlined as ManageAccountsOutlinedIcon,
  ManageAccountsRounded as ManageAccountsRoundedIcon,
  Menu as MenuIcon,
  MenuOpen as MenuOpenIcon,
  NotificationsNoneOutlined as NotificationsNoneOutlinedIcon,
  NotificationsRounded as NotificationsRoundedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
  VerifiedUserRounded as VerifiedUserRoundedIcon,
  VolunteerActivismOutlined as VolunteerActivismOutlinedIcon,
} from '@mui/icons-material';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import type { CitizenPermission, LanguageCode } from '../../api/contracts/types';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { BrandIdentity } from '../../design-system/components/BrandIdentity';
import { LanguageSelector } from '../../design-system/components/LanguageSelector';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { selectDisplayName } from '../../utilities/localizeRecord';
import { buildQueryScope, citizenQueryKeys } from '../configuration/queryKeys';
import { hasAccountPermission } from '../configuration/sessionRules';
import { useAuth } from '../providers/AuthProvider';

const SIDEBAR_EXPANDED = 292;
const SIDEBAR_COLLAPSED = 84;

const LANGUAGE_CYCLE: Array<{ code: LanguageCode; short: string }> = [
  { code: 'en', short: 'EN' },
  { code: 'bn', short: 'বাংলা' },
  { code: 'sr', short: 'СР' },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'C';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PortalLayout() {
  const { user, accessToken, sessionGeneration, signOut } = useAuth();
  const { dict, language, setLanguage } = useLocalization();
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
  const currentLangShort =
    LANGUAGE_CYCLE.find((item) => item.code === language)?.short ?? 'EN';

  const cycleLanguage = () => {
    const idx = LANGUAGE_CYCLE.findIndex((item) => item.code === language);
    const next = LANGUAGE_CYCLE[(idx + 1) % LANGUAGE_CYCLE.length];
    setLanguage(next.code);
  };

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

  const handleSignOut = async () => {
    const result = await signOut();
    navigate(result.serverRevoked ? '/auth/login' : '/auth/login?logout=partial', {
      replace: true,
      state: null,
    });
  };

  const sidebarWidth = sidebarCollapsed ? SIDEBAR_COLLAPSED : SIDEBAR_EXPANDED;

  const floatingCardSx = {
    backgroundColor: '#FFFFFF',
    borderRadius: '16px',
    border: '1px solid #DCE5E6',
    boxShadow: '0 4px 16px -12px rgba(15, 35, 42, 0.1)',
  };

  return (
    <Box
      sx={{
        display: 'flex',
        minHeight: '100dvh',
        backgroundColor: '#EEF3F4',
      }}
    >
      {/* Desktop Floating Modular Card Sidebar (inspired by clean institutional workspace) */}
      <Box
        component="nav"
        aria-label={dict.nav.portalNavLabel}
        sx={{
          display: { xs: 'none', lg: 'flex' },
          flexDirection: 'column',
          gap: 1.5,
          width: sidebarWidth,
          flexShrink: 0,
          position: 'sticky',
          top: 0,
          height: '100dvh',
          p: 1.75,
          transition: 'width 180ms cubic-bezier(0.16, 1, 0.3, 1)',
          overflow: 'hidden',
        }}
      >
        {/* Top Floating Brand Card */}
        <Box
          sx={{
            ...floatingCardSx,
            px: sidebarCollapsed ? 1 : 1.35,
            height: 62,
            display: 'flex',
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
          <Tooltip
            title={sidebarCollapsed ? dict.nav.openPortalNavLabel : dict.common.close}
            placement="right"
          >
            <IconButton
              size="small"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={dict.nav.openPortalNavLabel}
              sx={{
                minWidth: 34,
                minHeight: 34,
                width: 34,
                height: 34,
                borderRadius: '10px',
                border: '1px solid #E3EBEC',
                backgroundColor: '#F7FAFA',
                color: DESIGN_TOKENS.colors.inkSecondary,
                '&:hover': { backgroundColor: '#ECF3F4' },
              }}
            >
              {sidebarCollapsed ? (
                <MenuIcon sx={{ fontSize: 18 }} />
              ) : (
                <MenuOpenIcon sx={{ fontSize: 18 }} />
              )}
            </IconButton>
          </Tooltip>
        </Box>

        {/* Middle Floating Navigation Card */}
        <Box
          sx={{
            ...floatingCardSx,
            flexGrow: 1,
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
            p: sidebarCollapsed ? 0.85 : 1.25,
          }}
        >
          {!sidebarCollapsed && (
            <Typography
              variant="caption"
              sx={{
                px: 1.25,
                pt: 0.5,
                pb: 1,
                fontSize: '0.6875rem',
                fontWeight: 700,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                color: '#738793',
              }}
            >
              {dict.nav.portal}
            </Typography>
          )}

          <List disablePadding sx={{ flexGrow: 1 }}>
            {navLinks.map((item) => {
              const selected = isPathActive(item.to);
              const btn = (
                <ListItemButton
                  key={item.to}
                  component={RouterLink}
                  to={item.to}
                  selected={selected}
                  sx={{
                    position: 'relative',
                    minHeight: 44,
                    justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                    px: sidebarCollapsed ? 0 : 1.5,
                    borderRadius: '12px',
                    mb: 0.5,
                    border: selected ? '1px solid #CFE1E3' : '1px solid transparent',
                    color: selected ? '#184A5E' : DESIGN_TOKENS.colors.inkSecondary,
                    '&.Mui-selected': {
                      backgroundColor: '#EAF3F4',
                      color: '#184A5E',
                      '&:hover': { backgroundColor: '#E1EEF0' },
                      '& .MuiListItemIcon-root': {
                        color: '#1E5B75',
                      },
                      '&::before': sidebarCollapsed
                        ? undefined
                        : {
                            content: '""',
                            position: 'absolute',
                            left: 0,
                            top: 10,
                            bottom: 10,
                            width: 3,
                            borderRadius: '0 4px 4px 0',
                            backgroundColor: '#1E5B75',
                          },
                    },
                    '&:hover': {
                      backgroundColor: '#F3F7F8',
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: sidebarCollapsed ? 0 : 32,
                      justifyContent: 'center',
                      color: selected ? '#1E5B75' : '#647985',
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
                              fontSize: '0.9rem',
                              fontWeight: selected ? 700 : 500,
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

          <Divider sx={{ my: 1, borderColor: '#ECF1F2' }} />
          <Tooltip title={sidebarCollapsed ? dict.nav.wellbeing : ''} placement="right">
            <ListItemButton
              component={RouterLink}
              to="/wellbeing"
              sx={{
                minHeight: 40,
                justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                px: sidebarCollapsed ? 0 : 1.5,
                borderRadius: '11px',
                color: '#4F6470',
                '&:hover': { backgroundColor: '#F3F7F8' },
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: sidebarCollapsed ? 0 : 32,
                  justifyContent: 'center',
                  color: '#2A7A68',
                }}
              >
                <VolunteerActivismOutlinedIcon fontSize="small" />
              </ListItemIcon>
              {!sidebarCollapsed && (
                <ListItemText
                  primary={dict.nav.wellbeing}
                  slotProps={{
                    primary: { sx: { fontSize: '0.8625rem', fontWeight: 500, whiteSpace: 'nowrap' } },
                  }}
                />
              )}
            </ListItemButton>
          </Tooltip>
        </Box>

        {/* Bottom Floating User Identity + Language + Sign Out Card */}
        <Box
          sx={{
            ...floatingCardSx,
            p: sidebarCollapsed ? 0.85 : 1.15,
            flexShrink: 0,
          }}
        >
          {user && (
            <Tooltip title={sidebarCollapsed ? displayName : ''} placement="right">
              <ButtonBase
                component={RouterLink}
                to="/portal/profile"
                sx={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                  gap: 1.25,
                  p: sidebarCollapsed ? 0.5 : 0.75,
                  borderRadius: '11px',
                  textAlign: 'left',
                  '&:hover': { backgroundColor: '#F4F8F9' },
                }}
              >
                <Avatar
                  sx={{
                    width: 34,
                    height: 34,
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    backgroundColor: '#1E5B75',
                    color: '#FFFFFF',
                    flexShrink: 0,
                  }}
                >
                  {initials}
                </Avatar>
                {!sidebarCollapsed && (
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography
                      variant="body2"
                      noWrap
                      sx={{ fontWeight: 700, fontSize: '0.8375rem', color: DESIGN_TOKENS.colors.inkPrimary, lineHeight: 1.25 }}
                    >
                      {displayName}
                    </Typography>
                    <Typography
                      variant="caption"
                      noWrap
                      sx={{
                        display: 'block',
                        fontFamily: DESIGN_TOKENS.typography.monoFont,
                        fontSize: '0.7rem',
                        color: '#647985',
                      }}
                    >
                      {user.clientReference || user.userId}
                    </Typography>
                  </Box>
                )}
              </ButtonBase>
            </Tooltip>
          )}

          <Divider sx={{ my: 0.75, borderColor: '#ECF1F2' }} />

          <Stack spacing={0.25}>
            <Tooltip title={sidebarCollapsed ? `${dict.profile.preferredLanguage}: ${currentLangShort}` : ''} placement="right">
              <ButtonBase
                onClick={cycleLanguage}
                sx={{
                  width: '100%',
                  minHeight: 36,
                  px: sidebarCollapsed ? 0 : 1,
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: sidebarCollapsed ? 'center' : 'space-between',
                  color: '#465A66',
                  '&:hover': { backgroundColor: '#F4F8F9' },
                }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <LanguageOutlinedIcon sx={{ fontSize: 17, color: '#647985' }} />
                  {!sidebarCollapsed && (
                    <Typography variant="body2" sx={{ fontSize: '0.8125rem', fontWeight: 500 }}>
                      {dict.profile.preferredLanguage}
                    </Typography>
                  )}
                </Stack>
                {!sidebarCollapsed && (
                  <Box
                    component="span"
                    sx={{
                      px: 0.9,
                      py: 0.2,
                      borderRadius: '7px',
                      border: '1px solid #D7E2E5',
                      backgroundColor: '#F7FAFA',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: '#1E5B75',
                    }}
                  >
                    {currentLangShort}
                  </Box>
                )}
              </ButtonBase>
            </Tooltip>

            <Tooltip title={sidebarCollapsed ? dict.nav.signOut : ''} placement="right">
              <ButtonBase
                onClick={handleSignOut}
                sx={{
                  width: '100%',
                  minHeight: 36,
                  px: sidebarCollapsed ? 0 : 1,
                  borderRadius: '10px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                  gap: 1,
                  color: '#465A66',
                  '&:hover': {
                    backgroundColor: DESIGN_TOKENS.colors.statusErrorBg,
                    color: DESIGN_TOKENS.colors.statusError,
                  },
                }}
              >
                <LogoutOutlinedIcon sx={{ fontSize: 17 }} />
                {!sidebarCollapsed && (
                  <Typography variant="body2" sx={{ fontSize: '0.8125rem', fontWeight: 500 }}>
                    {dict.nav.signOut}
                  </Typography>
                )}
              </ButtonBase>
            </Tooltip>
          </Stack>
        </Box>
      </Box>

      {/* Main Content Shell */}
      <Box sx={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Compact Sticky Mobile/Tablet Header (< lg only — desktop uses clean open canvas!) */}
        <AppBar
          position="sticky"
          color="inherit"
          elevation={0}
          sx={{
            display: { xs: 'block', lg: 'none' },
            backgroundColor: 'rgba(255, 255, 255, 0.94)',
            backdropFilter: 'blur(12px)',
            borderBottom: '1px solid #DDE6E7',
          }}
        >
          <Toolbar
            sx={{
              minHeight: 56,
              height: 56,
              justifyContent: 'space-between',
              px: { xs: 1.5, sm: 2.5 },
              gap: 1,
            }}
          >
            <Box sx={{ display: 'inline-flex', minWidth: 0, overflow: 'hidden' }}>
              <BrandIdentity variant="header" to="/portal/individual" />
            </Box>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0 }}>
              <LanguageSelector variant="compact" />
            </Stack>
          </Toolbar>
        </AppBar>

        <Box
          component="main"
          sx={{
            flexGrow: 1,
            minWidth: 0,
            px: { xs: 2, sm: 3, lg: 3.5 },
            pt: { xs: 2.25, sm: 2.75, lg: 3 },
            pb: {
              xs: 'calc(84px + env(safe-area-inset-bottom))',
              lg: 5,
            },
            maxWidth: 1240,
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
          borderTop: '1px solid #DDE6E7',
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
                color: selected ? '#1E5B75' : DESIGN_TOKENS.colors.inkSecondary,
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
                  backgroundColor: selected ? '#E7F2F4' : 'transparent',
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
