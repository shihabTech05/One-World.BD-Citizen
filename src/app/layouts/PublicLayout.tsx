import React, { useState } from 'react';
import {
  AppBar,
  Box,
  Button,
  Container,
  Divider,
  Drawer,
  Grid,
  IconButton,
  Link as MuiLink,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Toolbar,
  Typography,
} from '@mui/material';
import {
  ArrowForward as ArrowForwardIcon,
  Close as CloseIcon,
  HomeOutlined as HomeOutlinedIcon,
  KeyOutlined as KeyOutlinedIcon,
  LoginOutlined as LoginOutlinedIcon,
  Menu as MenuIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
  VolunteerActivismOutlined as VolunteerActivismOutlinedIcon,
} from '@mui/icons-material';
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom';
import { BrandIdentity } from '../../design-system/components/BrandIdentity';
import { LanguageSelector } from '../../design-system/components/LanguageSelector';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { useAuth } from '../providers/AuthProvider';
import { useAuthModal } from '../../features/authentication/AuthModal';
import { getDefaultPortalHome } from '../configuration/sessionRules';

export function PublicLayout() {
  const { dict } = useLocalization();
  const { isAuthenticated, user } = useAuth();
  const { isOpen: authModalOpen, mode: authModalMode, openAuthModal } = useAuthModal();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const portalDestination = user ? getDefaultPortalHome(user) : '/portal/individual';

  const navItems = [
    { label: dict.nav.home, to: '/', icon: <HomeOutlinedIcon fontSize="small" /> },
    { label: dict.nav.wellbeing, to: '/wellbeing', icon: <VolunteerActivismOutlinedIcon fontSize="small" /> },
    {
      label: dict.nav.activateClaim,
      to: '/auth/activate',
      modalMode: 'activate' as const,
      icon: <KeyOutlinedIcon fontSize="small" />,
    },
  ];

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'background.default',
      }}
    >
      {/* Institutional Utility Strip */}
      <Box
        sx={{
          display: { xs: 'none', md: 'block' },
          background: `linear-gradient(90deg, ${DESIGN_TOKENS.colors.brandPrimaryDark} 0%, ${DESIGN_TOKENS.colors.brandPrimary} 100%)`,
          color: '#FFFFFF',
          borderBottom: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        <Container maxWidth="lg">
          <Stack
            direction="row"
            sx={{
              minHeight: 38,
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              py: 0.5,
            }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
              <VerifiedUserOutlinedIcon sx={{ fontSize: 16, opacity: 0.92, flexShrink: 0 }} aria-hidden="true" />
              <Typography
                variant="body2"
                noWrap
                sx={{ color: 'rgba(255,255,255,0.92)', fontWeight: 500, fontSize: '0.8125rem' }}
              >
                {dict.brand.tagline}
              </Typography>
            </Stack>
            <MuiLink
              component={RouterLink}
              to="/auth/activate"
              onClick={(e) => {
                e.preventDefault();
                openAuthModal('activate');
              }}
              underline="none"
              sx={{
                color: '#FFFFFF',
                fontSize: '0.8125rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                flexShrink: 0,
                whiteSpace: 'nowrap',
                opacity: 0.95,
                transition: 'opacity 150ms ease',
                '& svg': {
                  transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                },
                '&:hover': {
                  opacity: 1,
                  '& svg': { transform: 'translateX(3px)' },
                },
                '&:focus-visible': {
                  outline: '2px solid #FFFFFF',
                  outlineOffset: 3,
                  borderRadius: '4px',
                },
              }}
            >
              {dict.publicHome.claimActionLabel}
              <ArrowForwardIcon sx={{ fontSize: 15 }} aria-hidden="true" />
            </MuiLink>
          </Stack>
        </Container>
      </Box>

      {/* Sticky Main Header */}
      <AppBar
        position="sticky"
        color="inherit"
        elevation={0}
        sx={{
          backgroundColor: 'rgba(255, 255, 255, 0.92)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Container maxWidth="lg">
          <Toolbar
            disableGutters
            sx={{
              minHeight: { xs: 64, md: DESIGN_TOKENS.spacing.headerHeight },
              justifyContent: 'space-between',
              gap: { xs: 1, md: 4 },
            }}
          >
            <BrandIdentity variant="header" to="/" />

            <Stack
              component="nav"
              aria-label={dict.nav.primaryNavLabel}
              direction="row"
              spacing={3}
              sx={{ alignItems: 'center', display: { xs: 'none', lg: 'flex' } }}
            >
              {navItems.map((item) => {
                const active = item.modalMode
                  ? authModalOpen && authModalMode === item.modalMode
                  : !authModalOpen && location.pathname === item.to;
                return (
                  <MuiLink
                    key={item.to}
                    component={RouterLink}
                    to={item.to}
                    onClick={
                      item.modalMode
                        ? (e) => {
                            e.preventDefault();
                            openAuthModal(item.modalMode);
                          }
                        : undefined
                    }
                    underline="none"
                    sx={{
                      position: 'relative',
                      minHeight: DESIGN_TOKENS.controls.touchTargetMin,
                      px: 0.75,
                      display: 'inline-flex',
                      alignItems: 'center',
                      fontSize: '0.9375rem',
                      fontWeight: active ? 600 : 500,
                      color: active ? DESIGN_TOKENS.colors.brandPrimary : DESIGN_TOKENS.colors.inkSecondary,
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      transition: 'color 150ms ease',
                      '&::after': {
                        content: '""',
                        position: 'absolute',
                        left: 6,
                        right: 6,
                        bottom: 6,
                        height: '2px',
                        borderRadius: '2px',
                        backgroundColor: DESIGN_TOKENS.colors.brandPrimary,
                        transform: active ? 'scaleX(1)' : 'scaleX(0)',
                        transformOrigin: 'center',
                        transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                      },
                      '&:hover': {
                        color: DESIGN_TOKENS.colors.brandPrimary,
                        '&::after': {
                          transform: 'scaleX(1)',
                        },
                      },
                      '&:focus-visible': {
                        outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                        outlineOffset: 3,
                        borderRadius: '4px',
                      },
                    }}
                  >
                    {item.label}
                  </MuiLink>
                );
              })}
            </Stack>

            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', flexShrink: 0 }}>
              <Box sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
                <LanguageSelector variant="compact" />
              </Box>
              {isAuthenticated ? (
                <Button
                  component={RouterLink}
                  to={portalDestination}
                  variant="contained"
                  size="medium"
                  endIcon={<ArrowForwardIcon sx={{ fontSize: 17 }} />}
                  sx={{ display: { xs: 'none', md: 'inline-flex' }, px: 2.25 }}
                >
                  {dict.nav.portal}
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  variant="contained"
                  size="medium"
                  startIcon={<LoginOutlinedIcon sx={{ fontSize: 18 }} />}
                  sx={{ display: { xs: 'none', md: 'inline-flex' }, px: 2.25 }}
                >
                  {dict.nav.signIn}
                </Button>
              )}
              <IconButton
                onClick={() => setMobileMenuOpen(true)}
                aria-label={dict.nav.openMenuLabel}
                sx={{
                  display: { xs: 'inline-flex', lg: 'none' },
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: '8px',
                }}
              >
                <MenuIcon />
              </IconButton>
            </Stack>
          </Toolbar>
        </Container>
      </AppBar>

      {/* Mobile Navigation Drawer */}
      <Drawer
        anchor="right"
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        slotProps={{ paper: { sx: { width: { xs: '88vw', sm: 320 }, maxWidth: 340, p: 2 } } }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <BrandIdentity variant="sidebar" />
          <IconButton onClick={() => setMobileMenuOpen(false)} aria-label={dict.common.close}>
            <CloseIcon />
          </IconButton>
        </Stack>
        <Divider sx={{ mb: 1.5 }} />
        <List>
          {navItems.map((item) => {
            const selected = item.modalMode
              ? authModalOpen && authModalMode === item.modalMode
              : !authModalOpen && location.pathname === item.to;
            return (
              <ListItemButton
                key={item.to}
                component={RouterLink}
                to={item.to}
                selected={selected}
                onClick={(e) => {
                  setMobileMenuOpen(false);
                  if (item.modalMode) {
                    e.preventDefault();
                    openAuthModal(item.modalMode);
                  }
                }}
                sx={{
                  borderRadius: '8px',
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
                  {item.icon}
                </ListItemIcon>
                <ListItemText
                  primary={item.label}
                  slotProps={{ primary: { sx: { fontSize: '0.975rem', fontWeight: selected ? 700 : 500 } } }}
                />
              </ListItemButton>
            );
          })}
        </List>
        <Divider sx={{ my: 1.5 }} />
        <Stack spacing={2} sx={{ px: 1 }}>
          <LanguageSelector
            variant="drawer"
            onSelected={() => setMobileMenuOpen(false)}
          />
          {isAuthenticated ? (
            <Button
              component={RouterLink}
              to={portalDestination}
              variant="contained"
              fullWidth
              endIcon={<ArrowForwardIcon />}
              onClick={() => setMobileMenuOpen(false)}
            >
              {dict.nav.portal}
            </Button>
          ) : (
            <Button
              type="button"
              variant="contained"
              fullWidth
              startIcon={<LoginOutlinedIcon />}
              onClick={() => {
                setMobileMenuOpen(false);
                openAuthModal('login');
              }}
            >
              {dict.nav.signIn}
            </Button>
          )}
        </Stack>
      </Drawer>

      <Box component="main" sx={{ flexGrow: 1 }}>
        <Outlet />
      </Box>

      {/* Unified Institutional Footer */}
      <Box
        component="footer"
        sx={{
          mt: 'auto',
          borderTop: '1px solid',
          borderColor: 'divider',
          backgroundColor: 'background.paper',
          py: { xs: 5, md: 7 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 5 }}>
            <Grid size={{ xs: 12, md: 6 }}>
              <BrandIdentity variant="document" to="/" />
              <Typography
                variant="subtitle1"
                sx={{ mt: 2, fontWeight: 600, color: DESIGN_TOKENS.colors.inkPrimary }}
              >
                {dict.brand.tagline}
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 1.25, maxWidth: 500, lineHeight: 1.7 }}
              >
                {dict.brand.disclaimer}
              </Typography>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Typography
                variant="subtitle2"
                sx={{ fontWeight: 700, mb: 1.5, color: DESIGN_TOKENS.colors.inkPrimary }}
              >
                {dict.publicHome.footerPortalGroup}
              </Typography>
              <Stack spacing={0.25}>
                <MuiLink
                  component={RouterLink}
                  to="/"
                  underline="hover"
                  color="text.secondary"
                  sx={{
                    py: 0.75,
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 44,
                    fontSize: '0.9375rem',
                    transition: 'color 150ms ease',
                    '&:hover': { color: DESIGN_TOKENS.colors.brandPrimary },
                  }}
                >
                  {dict.nav.home}
                </MuiLink>
                <MuiLink
                  component={RouterLink}
                  to="/wellbeing"
                  underline="hover"
                  color="text.secondary"
                  sx={{
                    py: 0.75,
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 44,
                    fontSize: '0.9375rem',
                    transition: 'color 150ms ease',
                    '&:hover': { color: DESIGN_TOKENS.colors.brandPrimary },
                  }}
                >
                  {dict.nav.wellbeing}
                </MuiLink>
              </Stack>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Typography
                variant="subtitle2"
                sx={{ fontWeight: 700, mb: 1.5, color: DESIGN_TOKENS.colors.inkPrimary }}
              >
                {dict.publicHome.footerAccessGroup}
              </Typography>
              <Stack spacing={0.25}>
                <MuiLink
                  component={RouterLink}
                  to="/auth/login"
                  onClick={(e) => {
                    e.preventDefault();
                    openAuthModal('login');
                  }}
                  underline="hover"
                  color="text.secondary"
                  sx={{
                    py: 0.75,
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 44,
                    fontSize: '0.9375rem',
                    transition: 'color 150ms ease',
                    '&:hover': { color: DESIGN_TOKENS.colors.brandPrimary },
                  }}
                >
                  {dict.nav.signIn}
                </MuiLink>
                <MuiLink
                  component={RouterLink}
                  to="/auth/activate"
                  onClick={(e) => {
                    e.preventDefault();
                    openAuthModal('activate');
                  }}
                  underline="hover"
                  color="text.secondary"
                  sx={{
                    py: 0.75,
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 44,
                    fontSize: '0.9375rem',
                    transition: 'color 150ms ease',
                    '&:hover': { color: DESIGN_TOKENS.colors.brandPrimary },
                  }}
                >
                  {dict.nav.activateClaim}
                </MuiLink>
              </Stack>
            </Grid>
          </Grid>

          <Divider sx={{ my: 4 }} />

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
          >
            <Typography variant="body2" color="text.secondary">
              © 2026 {dict.brand.copyright}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
              {dict.publicHome.trustPoint4Value}
            </Typography>
          </Stack>
        </Container>
      </Box>
    </Box>
  );
}
