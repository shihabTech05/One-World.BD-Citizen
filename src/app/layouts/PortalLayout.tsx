import React, { useState } from 'react';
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
import { Menu as MenuIcon } from '@mui/icons-material';
import { DashboardOutlined as DashboardOutlinedIcon } from '@mui/icons-material';
import { DescriptionOutlined as DescriptionOutlinedIcon } from '@mui/icons-material';
import { AddCircleOutlined as AddCircleOutlineIcon } from '@mui/icons-material';
import { GroupsOutlined as GroupsOutlinedIcon } from '@mui/icons-material';
import { VerifiedUserOutlined as VerifiedUserOutlinedIcon } from '@mui/icons-material';
import { NotificationsNoneOutlined as NotificationsNoneOutlinedIcon } from '@mui/icons-material';
import { ManageAccountsOutlined as ManageAccountsOutlinedIcon } from '@mui/icons-material';
import { VolunteerActivismOutlined as VolunteerActivismOutlinedIcon } from '@mui/icons-material';
import { LogoutOutlined as LogoutOutlinedIcon } from '@mui/icons-material';
import { Link as RouterLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { hasAccountPermission } from '../configuration/sessionRules';
import type { CitizenPermission } from '../../api/contracts/types';

const SIDEBAR_WIDTH = DESIGN_TOKENS.spacing.sidebarWidth;

export function PortalLayout() {
  const { user, accessToken, signOut } = useAuth();
  const { dict, language, toggleLanguage } = useLocalization();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', user?.userId],
    queryFn: ({ signal }) => citizenApi.listNotifications(accessToken, signal),
    enabled: Boolean(accessToken),
  });

  const unreadCount = notifications.filter((n) => !n.read).length;
  const isCompany = user?.accountType === 'COMPANY';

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
    await signOut();
    navigate('/auth/login', { replace: true, state: null });
  };

  const sidebarContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ px: 2.5, py: 2.25, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography
          component={RouterLink}
          to="/"
          sx={{
            fontFamily: DESIGN_TOKENS.typography.displayFont,
            fontWeight: 800,
            fontSize: '1.1rem',
            color: DESIGN_TOKENS.colors.brandPrimary,
            textDecoration: 'none',
            display: 'block',
          }}
        >
          {dict.brand.name}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
          {isCompany ? dict.common.accountTypeCompany : dict.common.accountTypeIndividual}
        </Typography>
      </Box>

      {user && (
        <Box sx={{ px: 2.5, py: 2, borderBottom: '1px solid', borderColor: 'divider', backgroundColor: '#F8FAFC' }}>
          <Typography variant="subtitle2" noWrap>
            {language === 'bn' ? user.fullNameBn : user.fullNameEn}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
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
                borderRadius: 1.5,
                mb: 0.5,
                '&.Mui-selected': {
                  backgroundColor: DESIGN_TOKENS.colors.brandPrimaryLight,
                  color: DESIGN_TOKENS.colors.brandPrimaryDark,
                  '& .MuiListItemIcon-root': {
                    color: DESIGN_TOKENS.colors.brandPrimaryDark,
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
                slotProps={{ primary: { sx: { fontSize: '0.88rem', fontWeight: isSelected ? 700 : 500 } } }}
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
          sx={{ borderRadius: 1.5, mb: 0.5 }}
        >
          <ListItemIcon sx={{ minWidth: 36, color: 'text.secondary' }}>
            <VolunteerActivismOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary={dict.nav.wellbeing} slotProps={{ primary: { sx: { fontSize: '0.86rem' } } }} />
        </ListItemButton>
        <ListItemButton onClick={handleSignOut} sx={{ borderRadius: 1.5, color: 'error.main' }}>
          <ListItemIcon sx={{ minWidth: 36, color: 'error.main' }}>
            <LogoutOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary={dict.nav.signOut} slotProps={{ primary: { sx: { fontSize: '0.86rem', fontWeight: 600 } } }} />
        </ListItemButton>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', backgroundColor: 'background.default' }}>
      {/* Desktop persistent sidebar */}
      <Box
        component="nav"
        aria-label="Citizen portal navigation"
        sx={{
          width: { lg: SIDEBAR_WIDTH },
          flexShrink: { lg: 0 },
        }}
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', lg: 'none' },
            '& .MuiDrawer-paper': { width: SIDEBAR_WIDTH, borderRight: '1px solid', borderColor: 'divider' },
          }}
        >
          {sidebarContent}
        </Drawer>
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
          <Toolbar sx={{ minHeight: { xs: 56, md: 60 }, justifyContent: 'space-between', px: { xs: 2, md: 3.5 } }}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center",  minWidth: 0 }}>
              <IconButton
                onClick={() => setMobileOpen(true)}
                aria-label="Open portal navigation"
                sx={{ display: { xs: 'inline-flex', lg: 'none' } }}
              >
                <MenuIcon />
              </IconButton>
              <Typography variant="subtitle1" noWrap sx={{ fontWeight: 700 }}>
                {dict.nav.portal}
              </Typography>
            </Stack>

            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center",  flexShrink: 0 }}>
              <Button
                variant="text"
                size="small"
                onClick={toggleLanguage}
                aria-label={language === 'en' ? 'Switch language to Bengali' : 'Switch language to English'}
                sx={{ color: DESIGN_TOKENS.colors.brandPrimary, fontWeight: 700 }}
              >
                {language === 'en' ? 'বাংলা' : 'EN'}
              </Button>
              <IconButton
                component={RouterLink}
                to="/portal/notifications"
                aria-label={dict.nav.notifications}
              >
                <Badge badgeContent={unreadCount} color="error">
                  <NotificationsNoneOutlinedIcon fontSize="small" />
                </Badge>
              </IconButton>
              <Button
                variant="outlined"
                size="small"
                onClick={handleSignOut}
                sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
              >
                {dict.nav.signOut}
              </Button>
            </Stack>
          </Toolbar>
        </AppBar>

        <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, sm: 3, md: 4 }, maxWidth: 1280, width: '100%', mx: 'auto' }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
