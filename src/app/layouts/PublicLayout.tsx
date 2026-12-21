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
  ListItemText,
  Stack,
  Toolbar,
  Typography,
} from '@mui/material';
import {
  ArrowForward as ArrowForwardIcon,
  Close as CloseIcon,
  Menu as MenuIcon,
  VerifiedUserOutlined as VerifiedUserOutlinedIcon,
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
    { label: dict.nav.home, to: '/' },
    { label: dict.nav.wellbeing, to: '/wellbeing' },
    { label: dict.nav.activateClaim, to: '/auth/activate', modalMode: 'activate' as const },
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
          backgroundColor: DESIGN_TOKENS.colors.brandPrimaryDark,
          color: '#FFFFFF',
          borderBottom: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        <Container maxWidth="lg">
          <Stack
            direction="row"
            sx={{
              minHeight: 40,
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
              py: 0.75,
            }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
              <VerifiedUserOutlinedIcon sx={{ fontSize: 16, opacity: 0.9, flexShrink: 0 }} aria-hidden="true" />
              <Typography variant="body2" noWrap sx={{ color: 'rgba(255,255,255,0.92)', fontWeight: 500 }}>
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
              underline="hover"
              sx={{
                color: '#FFFFFF',
                fontSize: '0.875rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                flexShrink: 0,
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
          backgroundColor: 'background.paper',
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
              gap: { xs: 1, md: 3 },
            }}
          >
            <BrandIdentity variant="header" to="/" />

            <Stack
              component="nav"
              aria-label={dict.nav.primaryNavLabel}
              direction="row"
              spacing={1}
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
                      minHeight: DESIGN_TOKENS.controls.touchTargetMin,
                      px: 1.5,
                      borderRadius: 1.5,
                      display: 'inline-flex',
                      alignItems: 'center',
                      fontSize: '0.9375rem',
                      fontWeight: active ? 700 : 500,
                      color: active ? 'primary.main' : 'text.secondary',
                      backgroundColor: active ? DESIGN_TOKENS.colors.brandPrimarySelected : 'transparent',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      transition: 'background-color 150ms ease, color 150ms ease',
                      '&:hover': {
                        color: 'primary.main',
                        backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
                      },
                      '&:focus-visible': {
                        outline: `2px solid ${DESIGN_TOKENS.colors.focusRing}`,
                        outlineOffset: 2,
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
                  sx={{ display: { xs: 'none', md: 'inline-flex' } }}
                >
                  {dict.nav.portal}
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  variant="contained"
                  size="medium"
                  sx={{ display: { xs: 'none', md: 'inline-flex' } }}
                >
                  {dict.nav.signIn}
                </Button>
              )}
              <IconButton
                onClick={() => setMobileMenuOpen(true)}
                aria-label={dict.nav.openMenuLabel}
                sx={{ display: { xs: 'inline-flex', lg: 'none' } }}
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
                  borderRadius: 1.5,
                  mb: 0.5,
                  '&.Mui-selected': {
                    backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
                    color: DESIGN_TOKENS.colors.brandPrimary,
                  },
                }}
              >
                <ListItemText
                  primary={item.label}
                  slotProps={{ primary: { sx: { fontSize: '1rem', fontWeight: selected ? 700 : 500 } } }}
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
              onClick={() => setMobileMenuOpen(false)}
            >
              {dict.nav.portal}
            </Button>
          ) : (
            <Button
              type="button"
              variant="contained"
              fullWidth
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
          py: { xs: 5, md: 6 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={{ xs: 4, md: 5 }}>
            <Grid size={{ xs: 12, md: 6 }}>
              <BrandIdentity variant="document" to="/" />
              <Typography variant="body1" sx={{ mt: 1.5, fontWeight: 600, color: 'text.primary' }}>
                {dict.brand.tagline}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.25, maxWidth: 520, lineHeight: 1.65 }}>
                {dict.brand.disclaimer}
              </Typography>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, color: 'text.primary' }}>
                {dict.publicHome.footerPortalGroup}
              </Typography>
              <Stack spacing={0.5}>
                <MuiLink
                  component={RouterLink}
                  to="/"
                  underline="hover"
                  color="text.secondary"
                  sx={{ py: 0.75, display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: '0.9375rem' }}
                >
                  {dict.nav.home}
                </MuiLink>
                <MuiLink
                  component={RouterLink}
                  to="/wellbeing"
                  underline="hover"
                  color="text.secondary"
                  sx={{ py: 0.75, display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: '0.9375rem' }}
                >
                  {dict.nav.wellbeing}
                </MuiLink>
              </Stack>
            </Grid>

            <Grid size={{ xs: 12, sm: 6, md: 3 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, color: 'text.primary' }}>
                {dict.publicHome.footerAccessGroup}
              </Typography>
              <Stack spacing={0.5}>
                <MuiLink
                  component={RouterLink}
                  to="/auth/login"
                  onClick={(e) => {
                    e.preventDefault();
                    openAuthModal('login');
                  }}
                  underline="hover"
                  color="text.secondary"
                  sx={{ py: 0.75, display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: '0.9375rem' }}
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
                  sx={{ py: 0.75, display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: '0.9375rem' }}
                >
                  {dict.nav.activateClaim}
                </MuiLink>
              </Stack>
            </Grid>
          </Grid>

          <Divider sx={{ my: 3.5 }} />

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
          >
            <Typography variant="body2" color="text.secondary">
              © 2026 {dict.brand.copyright}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {dict.publicHome.trustPoint4Value}
            </Typography>
          </Stack>
        </Container>
      </Box>
    </Box>
  );
}
