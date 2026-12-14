import React, { useMemo, useState } from 'react';
import {
  AppBar,
  Badge,
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Toolbar,
  Typography,
} from '@mui/material';
import {
  AddCircleOutlined as AddCircleOutlineIcon,
  DashboardOutlined as DashboardOutlinedIcon,
  DescriptionOutlined as DescriptionOutlinedIcon,
  GroupsOutlined as GroupsOutlinedIcon,
  LogoutOutlined as LogoutOutlinedIcon,
  ManageAccountsOutlined as ManageAccountsOutlinedIcon,
  Menu as MenuIcon,
  NotificationsNoneOutlined as NotificationsNoneOutlinedIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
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

const SIDEBAR_WIDTH = DESIGN_TOKENS.spacing.sidebarWidth;

export function PortalLayout() {
  const { user, accessToken, sessionGeneration, signOut } = useAuth();
  const { dict, language } = useLocalization();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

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
  const isCompany = user?.accountType === 'COMPANY';
  const isWizardFocusRoute = /^\/portal\/applications\/(?:new|[^/]+\/edit)\/?$/.test(
    location.pathname
  );

  const rawNavLinks: Array<{
    label: string;
    to: string;
    icon: React.ReactNode;
    badge?: number;
    permission?: CitizenPermission;
  }> = isCompany
    ? [
        { label: dict.nav.dashboard, to: '/portal/company', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: dict.nav.roster, to: '/portal/company/roster', icon: <GroupsOutlinedIcon fontSize="small" />, permission: 'MANAGE_COMPANY_ROSTER' },
        { label: dict.nav.applications, to: '/portal/applications', icon: <DescriptionOutlinedIcon fontSize="small" /> },
        { label: dict.nav.reports, to: '/portal/reports', icon: <VerifiedUserOutlinedIcon fontSize="small" />, permission: 'VIEW_VERIFICATION_REPORTS' },
        { label: dict.nav.notifications, to: '/portal/notifications', icon: <NotificationsNoneOutlinedIcon fontSize="small" />, badge: unreadCount },
        { label: dict.nav.profile, to: '/portal/profile', icon: <ManageAccountsOutlinedIcon fontSize="small" /> },
      ]
    : [
        { label: dict.nav.dashboard, to: '/portal/individual', icon: <DashboardOutlinedIcon fontSize="small" /> },
        { label: dict.nav.newApplication, to: '/portal/applications/new', icon: <AddCircleOutlineIcon fontSize="small" />, permission: 'MANAGE_INDIVIDUAL_APPLICATIONS' },
        { label: dict.nav.applications, to: '/portal/applications', icon: <DescriptionOutlinedIcon fontSize="small" /> },
        { label: dict.nav.reports, to: '/portal/reports', icon: <VerifiedUserOutlinedIcon fontSize="small" />, permission: 'VIEW_VERIFICATION_REPORTS' },
        { label: dict.nav.notifications, to: '/portal/notifications', icon: <NotificationsNoneOutlinedIcon fontSize="small" />, badge: unreadCount },
        { label: dict.nav.profile, to: '/portal/profile', icon: <ManageAccountsOutlinedIcon fontSize="small" /> },
      ];

  const navLinks = rawNavLinks.filter(
    (item) => !item.permission || hasAccountPermission(user, item.permission)
  );

  const handleSignOut = async () => {
    setMobileOpen(false);
    const result = await signOut();
    navigate(result.serverRevoked ? '/auth/login' : '/auth/login?logout=partial', {
      replace: true,
      state: null,
    });
  };

  const sidebarContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ px: 2, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <BrandIdentity
          variant="sidebar"
          to="/"
          subtitle={isCompany ? dict.common.accountTypeCompany : dict.common.accountTypeIndividual}
        />
      </Box>

      {user && (
        <Box
          sx={{
            px: 2.5,
            py: 2,
            borderBottom: '1px solid',
            borderColor: 'divider',
            backgroundColor: DESIGN_TOKENS.colors.canvas,
          }}
        >
          <Typography variant="subtitle2" noWrap sx={{ fontSize: '0.9375rem', fontWeight: 700 }}>
            {selectDisplayName(language, user.fullNameEn, user.fullNameBn)}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap sx={{ fontSize: '0.875rem' }}>
            {isCompany ? user.companyName : user.email}
          </Typography>
        </Box>
      )}

      <List sx={{ px: 1.5, py: 1.5, flexGrow: 1 }}>
        {navLinks.map((item) => {
          const isSelected =
            location.pathname === item.to ||
            (item.to === '/portal/applications' &&
              location.pathname.startsWith('/portal/applications/') &&
              location.pathname !== '/portal/applications/new');
          return (
            <ListItemButton
              key={item.to}
              component={RouterLink}
              to={item.to}
              selected={isSelected}
              onClick={() => setMobileOpen(false)}
              sx={{
                minHeight: 46,
                borderRadius: `${DESIGN_TOKENS.radius.md}px`,
                mb: 0.5,
                '&.Mui-selected': {
                  backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
                  color: DESIGN_TOKENS.colors.brandPrimary,
                  '& .MuiListItemIcon-root': {
                    color: DESIGN_TOKENS.colors.brandPrimary,
                  },
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 36, color: 'text.secondary' }}>
                {item.badge ? (
                  <Badge badgeContent={item.badge} color="error">
                    {item.icon}
                  </Badge>
                ) : (
                  item.icon
                )}
              </ListItemIcon>
              <ListItemText
                primary={item.label}
                slotProps={{ primary: { sx: { fontSize: '0.9375rem', fontWeight: isSelected ? 700 : 500 } } }}
              />
            </ListItemButton>
          );
        })}
      </List>

      <Divider />
      <Box sx={{ p: 1.5 }}>
        <ListItemButton
          component={RouterLink}
          to="/wellbeing"
          onClick={() => setMobileOpen(false)}
          sx={{ minHeight: 46, borderRadius: `${DESIGN_TOKENS.radius.md}px`, mb: 0.5 }}
        >
          <ListItemIcon sx={{ minWidth: 36, color: 'text.secondary' }}>
            <VolunteerActivismOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary={dict.nav.wellbeing} slotProps={{ primary: { sx: { fontSize: '0.9375rem', fontWeight: 500 } } }} />
        </ListItemButton>
        <ListItemButton
          onClick={handleSignOut}
          sx={{ minHeight: 46, borderRadius: `${DESIGN_TOKENS.radius.md}px`, color: 'error.main' }}
        >
          <ListItemIcon sx={{ minWidth: 36, color: 'error.main' }}>
            <LogoutOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary={dict.nav.signOut} slotProps={{ primary: { sx: { fontSize: '0.9375rem', fontWeight: 600 } } }} />
        </ListItemButton>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', backgroundColor: 'background.default' }}>
      {/* Portal Navigation Drawer (collapsed to temporary toggle during wizard focus so stepper rail stands alone) */}
      <Box
        component="nav"
        aria-label={dict.nav.portalNavLabel}
        sx={{
          width: isWizardFocusRoute ? 0 : { lg: SIDEBAR_WIDTH },
          flexShrink: { lg: 0 },
        }}
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: isWizardFocusRoute ? 'block' : { xs: 'block', lg: 'none' },
            '& .MuiDrawer-paper': { width: SIDEBAR_WIDTH, borderRight: '1px solid', borderColor: 'divider' },
          }}
        >
          {sidebarContent}
        </Drawer>
        {!isWizardFocusRoute && (
          <Drawer
            variant="permanent"
            open
            sx={{
              display: { xs: 'none', lg: 'block' },
              '& .MuiDrawer-paper': {
                width: SIDEBAR_WIDTH,
                boxSizing: 'border-box',
                borderRight: '1px solid',
                borderColor: 'divider',
                backgroundColor: 'background.paper',
              },
            }}
          >
            {sidebarContent}
          </Drawer>
        )}
      </Box>

      {/* Main viewport */}
      <Box sx={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <AppBar
          position="sticky"
          color="inherit"
          elevation={0}
          sx={{
            backgroundColor: 'background.paper',
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Toolbar sx={{ minHeight: { xs: 60, md: 68 }, justifyContent: 'space-between', px: { xs: 1.25, sm: 2.5, md: 3.5 }, gap: { xs: 0.5, sm: 1.5 } }}>
            <Stack direction="row" spacing={{ xs: 0.25, sm: 1.25 }} sx={{ alignItems: 'center', minWidth: 0, overflow: 'hidden' }}>
              <IconButton
                onClick={() => setMobileOpen(true)}
                aria-label={dict.nav.openPortalNavLabel}
                sx={{
                  display: isWizardFocusRoute ? 'inline-flex' : { xs: 'inline-flex', lg: 'none' },
                  flexShrink: 0,
                }}
              >
                <MenuIcon />
              </IconButton>
              <Box
                sx={{
                  display: isWizardFocusRoute ? 'inline-flex' : { xs: 'inline-flex', lg: 'none' },
                  minWidth: 0,
                  overflow: 'hidden',
                }}
              >
                <BrandIdentity variant="header" to="/" />
              </Box>
              {!isWizardFocusRoute && (
                <Typography variant="subtitle1" noWrap sx={{ fontWeight: 700, fontSize: '1.05rem', display: { xs: 'none', lg: 'block' } }}>
                  {dict.nav.portal}
                </Typography>
              )}
            </Stack>

            <Stack direction="row" spacing={{ xs: 0.25, sm: 1.25 }} sx={{ alignItems: 'center', flexShrink: 0 }}>
              <LanguageSelector variant="compact" />
              <IconButton
                component={RouterLink}
                to="/portal/notifications"
                aria-label={dict.nav.notifications}
              >
                <Badge badgeContent={unreadCount} color="error">
                  <NotificationsNoneOutlinedIcon />
                </Badge>
              </IconButton>
              <Button
                variant="outlined"
                onClick={handleSignOut}
                sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
              >
                {dict.nav.signOut}
              </Button>
            </Stack>
          </Toolbar>
        </AppBar>

        <Box
          component="main"
          sx={{
            flexGrow: 1,
            minWidth: 0,
            p: isWizardFocusRoute ? { xs: 1.5, sm: 2.5, md: 3.5 } : { xs: 2, sm: 3, md: 4 },
            maxWidth: isWizardFocusRoute ? 1200 : 1280,
            width: '100%',
            mx: 'auto',
          }}
        >
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
