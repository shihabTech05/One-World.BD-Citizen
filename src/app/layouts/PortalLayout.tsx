import React, { useMemo, useState } from 'react';
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  ButtonBase,
  Dialog,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Popover,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import {
  Close as CloseIcon,
  DashboardOutlined as DashboardOutlinedIcon,
  DashboardRounded as DashboardRoundedIcon,
  DescriptionOutlined as DescriptionOutlinedIcon,
  DescriptionRounded as DescriptionRoundedIcon,
  LanguageOutlined as LanguageOutlinedIcon,
  LogoutOutlined as LogoutOutlinedIcon,
  MailOutlineOutlined as MailOutlineOutlinedIcon,
  Menu as MenuIcon,
  MenuOpen as MenuOpenIcon,
  NotificationsNoneOutlined as NotificationsNoneOutlinedIcon,
  NotificationsRounded as NotificationsRoundedIcon,
  PhoneOutlined as PhoneOutlinedIcon,
  VerifiedOutlined as VerifiedOutlinedIcon,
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
import { toLocaleDigits } from '../../utilities/format';
import { selectDisplayName } from '../../utilities/localizeRecord';
import { buildQueryScope, citizenQueryKeys } from '../configuration/queryKeys';
import {
  hasAccountPermission,
  sanitizeCitizenDisplayEmail,
} from '../configuration/sessionRules';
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
  const { user, session, accessToken, sessionGeneration, signOut } = useAuth();
  const { dict, language, setLanguage } = useLocalization();
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('lg'));

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);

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

  // Clean 4-item navigation (no separate Profile nav item — Profile opens from the profile icon card)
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
  ];

  const navLinks = rawNavLinks.filter(
    (item) => !item.permission || hasAccountPermission(user, item.permission)
  );

  const isPathActive = (to: string) =>
    location.pathname === to ||
    (to === '/portal/individual' && location.pathname === '/portal/profile') ||
    (to === '/portal/applications' && location.pathname.startsWith('/portal/applications/'));

  const handleSignOut = async () => {
    setProfileAnchor(null);
    setMobileProfileOpen(false);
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

  // Compact Read-Only Profile Info Card content (shared by desktop popover & mobile sheet)
  const profileCardContent = user ? (
    <Box sx={{ p: 2.25, width: { xs: '100%', sm: 310 } }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.75 }}>
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Avatar
            sx={{
              width: 42,
              height: 42,
              fontSize: '0.9rem',
              fontWeight: 700,
              backgroundColor: '#1E5B75',
              color: '#FFFFFF',
              flexShrink: 0,
            }}
          >
            {initials}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="subtitle2"
              noWrap
              sx={{ fontWeight: 700, fontSize: '0.9375rem', color: DESIGN_TOKENS.colors.inkPrimary, lineHeight: 1.25 }}
            >
              {displayName}
            </Typography>
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 0.2 }}>
              <VerifiedOutlinedIcon sx={{ fontSize: 14, color: '#1A6B4A' }} aria-hidden="true" />
              <Typography variant="caption" sx={{ fontSize: '0.78rem', fontWeight: 600, color: '#1A6B4A' }}>
                {dict.profile.verifiedScopeActive}
              </Typography>
            </Stack>
          </Box>
        </Stack>
        {!isDesktop && (
          <IconButton
            size="small"
            onClick={() => setMobileProfileOpen(false)}
            aria-label={dict.common.close}
            sx={{ color: '#526470' }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
      </Stack>

      <Box
        sx={{
          p: 1.5,
          borderRadius: '12px',
          backgroundColor: '#F5F8F9',
          border: '1px solid #E4ECEE',
        }}
      >
        <Stack spacing={1.1}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
            <Typography variant="caption" sx={{ fontSize: '0.78rem', color: '#526470' }}>
              {dict.receipt.clientIdLabel}
            </Typography>
            <Typography
              variant="caption"
              sx={{
                fontFamily: DESIGN_TOKENS.typography.monoFont,
                fontWeight: 700,
                fontSize: '0.8rem',
                color: DESIGN_TOKENS.colors.inkPrimary,
              }}
            >
              {user.clientReference || user.userId}
            </Typography>
          </Stack>
          {user.phone && (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <PhoneOutlinedIcon sx={{ fontSize: 15, color: '#526470' }} aria-hidden="true" />
              <Typography variant="body2" sx={{ fontSize: '0.84rem', color: DESIGN_TOKENS.colors.inkPrimary }}>
                {user.phone}
              </Typography>
            </Stack>
          )}
          {(() => {
            const safeEmail = sanitizeCitizenDisplayEmail(
              user.email,
              session?.authMode === 'SIMULATION_PASSWORD'
            );
            return safeEmail ? (
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <MailOutlineOutlinedIcon sx={{ fontSize: 15, color: '#526470' }} aria-hidden="true" />
                <Typography variant="body2" noWrap sx={{ fontSize: '0.84rem', color: DESIGN_TOKENS.colors.inkPrimary }}>
                  {safeEmail}
                </Typography>
              </Stack>
            ) : null;
          })()}
        </Stack>
      </Box>

      {(session?.authMode === 'SIMULATION_CODE' || session?.authMode === 'SIMULATION_PASSWORD') && (
        <Typography variant="caption" sx={{ display: 'block', mt: 1.25, fontSize: '0.75rem', color: '#526470' }}>
          {dict.profile.simulationModeBadge}
        </Typography>
      )}

      {!isDesktop && (
        <>
          <Divider sx={{ my: 1.75, borderColor: '#ECF1F2' }} />
          <Stack spacing={0.5}>
            <ButtonBase
              component={RouterLink}
              to="/wellbeing"
              onClick={() => setMobileProfileOpen(false)}
              sx={{
                width: '100%',
                minHeight: 44,
                px: 1.25,
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-start',
                gap: 1.25,
                color: DESIGN_TOKENS.colors.inkPrimary,
                '&:hover': { backgroundColor: '#F4F8F9' },
                '&:focus-visible': {
                  outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                  outlineOffset: 2,
                },
              }}
            >
              <VolunteerActivismOutlinedIcon sx={{ fontSize: 18, color: '#2A7A68' }} />
              <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.875rem' }}>
                {dict.nav.wellbeing}
              </Typography>
            </ButtonBase>
            <ButtonBase
              onClick={handleSignOut}
              sx={{
                width: '100%',
                minHeight: 44,
                px: 1.25,
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-start',
                gap: 1.25,
                color: DESIGN_TOKENS.colors.statusError,
                '&:hover': { backgroundColor: DESIGN_TOKENS.colors.statusErrorBg },
                '&:focus-visible': {
                  outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                  outlineOffset: 2,
                },
              }}
            >
              <LogoutOutlinedIcon sx={{ fontSize: 18 }} />
              <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.875rem' }}>
                {dict.nav.signOut}
              </Typography>
            </ButtonBase>
          </Stack>
        </>
      )}
    </Box>
  ) : null;

  return (
    <Box
      sx={{
        display: 'flex',
        minHeight: '100dvh',
        backgroundColor: '#EEF3F4',
      }}
    >
      {/* Desktop Floating Modular Card Sidebar */}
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

        {/* Middle Floating Navigation Card (4 clean primary links) */}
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
                fontSize: '0.7rem',
                fontWeight: 700,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                color: '#526470',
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
                    color: selected ? '#184A5E' : '#526470',
                    '&.Mui-selected': {
                      backgroundColor: '#EAF3F4',
                      color: '#184A5E',
                      '&:hover': { backgroundColor: '#E1EEF0' },
                      '& .MuiListItemIcon-root': { color: '#1E5B75' },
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
                    '&:hover': { backgroundColor: '#F3F7F8' },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: sidebarCollapsed ? 0 : 32,
                      justifyContent: 'center',
                      color: selected ? '#1E5B75' : '#526470',
                    }}
                  >
                    {item.badge && sidebarCollapsed ? (
                      <Badge
                        badgeContent={toLocaleDigits(item.badge, language)}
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
                              fontSize: '0.875rem',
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
                          {toLocaleDigits(item.badge, language)}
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
                color: '#526470',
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
                    primary: { sx: { fontSize: '0.875rem', fontWeight: 500, whiteSpace: 'nowrap' } },
                  }}
                />
              )}
            </ListItemButton>
          </Tooltip>
        </Box>

        {/* Bottom Floating User Profile Trigger + Language + Sign Out Card */}
        <Box
          sx={{
            ...floatingCardSx,
            p: sidebarCollapsed ? 0.85 : 1.15,
            flexShrink: 0,
          }}
        >
          {user && (
            <Tooltip title={sidebarCollapsed ? displayName : dict.nav.profile} placement="right">
              <ButtonBase
                onClick={(e) => setProfileAnchor(e.currentTarget)}
                aria-label={dict.nav.profile}
                aria-haspopup="dialog"
                aria-expanded={Boolean(profileAnchor)}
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
                  '&:focus-visible': {
                    outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                    outlineOffset: 2,
                  },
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
                      sx={{ fontWeight: 700, fontSize: '0.85rem', color: DESIGN_TOKENS.colors.inkPrimary, lineHeight: 1.25 }}
                    >
                      {displayName}
                    </Typography>
                    <Typography
                      variant="caption"
                      noWrap
                      sx={{
                        display: 'block',
                        fontFamily: DESIGN_TOKENS.typography.monoFont,
                        fontSize: '0.72rem',
                        color: '#526470',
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
                  color: '#526470',
                  '&:hover': { backgroundColor: '#F4F8F9' },
                  '&:focus-visible': {
                    outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                    outlineOffset: 2,
                  },
                }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                  <LanguageOutlinedIcon sx={{ fontSize: 17, color: '#526470' }} />
                  {!sidebarCollapsed && (
                    <Typography variant="body2" sx={{ fontSize: '0.84rem', fontWeight: 500 }}>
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
                      fontSize: '0.72rem',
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
                  color: '#526470',
                  '&:hover': {
                    backgroundColor: DESIGN_TOKENS.colors.statusErrorBg,
                    color: DESIGN_TOKENS.colors.statusError,
                  },
                  '&:focus-visible': {
                    outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                    outlineOffset: 2,
                  },
                }}
              >
                <LogoutOutlinedIcon sx={{ fontSize: 17 }} />
                {!sidebarCollapsed && (
                  <Typography variant="body2" sx={{ fontSize: '0.84rem', fontWeight: 500 }}>
                    {dict.nav.signOut}
                  </Typography>
                )}
              </ButtonBase>
            </Tooltip>
          </Stack>
        </Box>
      </Box>

      {/* Desktop Read-Only Profile Info Card Popover */}
      <Popover
        open={Boolean(profileAnchor)}
        anchorEl={profileAnchor}
        onClose={() => setProfileAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              ml: 1.5,
              borderRadius: '18px',
              border: '1px solid #DCE5E6',
              boxShadow: '0 20px 44px -20px rgba(15, 35, 42, 0.28)',
            },
          },
        }}
      >
        {profileCardContent}
      </Popover>

      {/* Mobile Read-Only Profile Info Card Dialog (bottom sheet via global Dialog theme) */}
      <Dialog
        open={mobileProfileOpen}
        onClose={() => setMobileProfileOpen(false)}
        maxWidth="xs"
        fullWidth
        aria-label={dict.nav.profile}
      >
        {profileCardContent}
      </Dialog>

      {/* Main Content Shell */}
      <Box sx={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Compact Sticky Mobile/Tablet Header (< lg only) */}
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
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
              <LanguageSelector variant="compact" />
              {user && (
                <IconButton
                  onClick={() => setMobileProfileOpen(true)}
                  aria-label={dict.nav.profile}
                  sx={{ p: 0.25 }}
                >
                  <Avatar
                    sx={{
                      width: 34,
                      height: 34,
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      backgroundColor: '#1E5B75',
                      color: '#FFFFFF',
                    }}
                  >
                    {initials}
                  </Avatar>
                </IconButton>
              )}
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

      {/* Mobile Native Bottom Tab Bar (4 clean tabs, no Profile tab) */}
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
                color: selected ? '#1E5B75' : '#526470',
                transition: 'color 150ms ease, transform 120ms ease',
                '&:active': { transform: 'scale(0.95)' },
                '&:focus-visible': {
                  outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                  outlineOffset: -2,
                },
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
                    badgeContent={toLocaleDigits(item.badge, language)}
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
                  fontSize: '0.7rem',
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
