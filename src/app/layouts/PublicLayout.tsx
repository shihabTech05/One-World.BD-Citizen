import React, { useState } from 'react';
import {
  AppBar,
  Box,
  Button,
  Container,
  Divider,
  Drawer,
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
      {/* Sticky Main Header */}
      <AppBar
        position="sticky"
        color="inherit"
        elevation={0}
        sx={{
          backgroundColor: 'rgba(255, 255, 255, 0.94)',
          backdropFilter: 'blur(14px)',
          borderBottom: '1px solid rgba(18, 32, 41, 0.09)',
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
                        borderRadius: '1px',
                        backgroundColor: active ? '#C9842E' : DESIGN_TOKENS.colors.brandPrimary,
                        transform: active ? 'scaleX(1)' : 'scaleX(0)',
                        transformOrigin: 'left center',
                        transition: 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)',
                      },
                      '&:hover': {
                        color: '#0E202B',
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
                  sx={{
                    display: { xs: 'none', md: 'inline-flex' },
                    px: 2.25,
                    borderRadius: '6px',
                    backgroundColor: '#0E202B',
                    '&:hover': { backgroundColor: '#1E5F74' },
                  }}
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
                  sx={{
                    display: { xs: 'none', md: 'inline-flex' },
                    px: 2.25,
                    borderRadius: '6px',
                    backgroundColor: '#0E202B',
                    '&:hover': { backgroundColor: '#1E5F74' },
                  }}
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

      {/* Architectural Obsidian Footer */}
      <Box
        component="footer"
        sx={{
          mt: 'auto',
          borderTop: '1px solid rgba(255, 255, 255, 0.1)',
          backgroundColor: '#09141C',
          color: '#E6EDF2',
          py: { xs: 4.5, md: 5.5 },
        }}
      >
        <Container maxWidth="lg">
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2.5}
            sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
          >
            <BrandIdentity variant="header" to="/" tone="dark" />

            <Stack
              direction="row"
              spacing={{ xs: 2.25, sm: 3.5 }}
              useFlexGap
              sx={{ flexWrap: 'wrap', alignItems: 'center' }}
            >
              <MuiLink
                component={RouterLink}
                to="/"
                underline="none"
                sx={{
                  minHeight: { xs: 44, sm: 'auto' },
                  display: 'inline-flex',
                  alignItems: 'center',
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  color: 'rgba(226, 232, 240, 0.78)',
                  transition: 'color 150ms ease',
                  '&:hover': { color: '#E5AE61' },
                  '&:focus-visible': {
                    outline: '2px solid #E5AE61',
                    outlineOffset: 3,
                    borderRadius: '4px',
                  },
                }}
              >
                {dict.nav.home}
              </MuiLink>
              <MuiLink
                component={RouterLink}
                to="/wellbeing"
                underline="none"
                sx={{
                  minHeight: { xs: 44, sm: 'auto' },
                  display: 'inline-flex',
                  alignItems: 'center',
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  color: 'rgba(226, 232, 240, 0.78)',
                  transition: 'color 150ms ease',
                  '&:hover': { color: '#E5AE61' },
                  '&:focus-visible': {
                    outline: '2px solid #E5AE61',
                    outlineOffset: 3,
                    borderRadius: '4px',
                  },
                }}
              >
                {dict.nav.wellbeing}
              </MuiLink>
              {isAuthenticated ? (
                <MuiLink
                  component={RouterLink}
                  to={portalDestination}
                  underline="none"
                  sx={{
                    minHeight: { xs: 44, sm: 'auto' },
                    display: 'inline-flex',
                    alignItems: 'center',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    color: '#E5AE61',
                    transition: 'color 150ms ease',
                    '&:hover': { color: '#F5CB8B' },
                    '&:focus-visible': {
                      outline: '2px solid #E5AE61',
                      outlineOffset: 3,
                      borderRadius: '4px',
                    },
                  }}
                >
                  {dict.nav.portal}
                </MuiLink>
              ) : (
                <>
                  <MuiLink
                    component={RouterLink}
                    to="/auth/login"
                    onClick={(e) => {
                      e.preventDefault();
                      openAuthModal('login');
                    }}
                    underline="none"
                    sx={{
                      minHeight: { xs: 44, sm: 'auto' },
                      minWidth: { xs: 44, sm: 'auto' },
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: { xs: 'center', sm: 'flex-start' },
                      fontSize: '0.875rem',
                      fontWeight: 500,
                      color: 'rgba(226, 232, 240, 0.78)',
                      transition: 'color 150ms ease',
                      '&:hover': { color: '#E5AE61' },
                      '&:focus-visible': {
                        outline: '2px solid #E5AE61',
                        outlineOffset: 3,
                        borderRadius: '4px',
                      },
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
                    underline="none"
                    sx={{
                      minHeight: { xs: 44, sm: 'auto' },
                      display: 'inline-flex',
                      alignItems: 'center',
                      fontSize: '0.875rem',
                      fontWeight: 500,
                      color: 'rgba(226, 232, 240, 0.78)',
                      transition: 'color 150ms ease',
                      '&:hover': { color: '#E5AE61' },
                      '&:focus-visible': {
                        outline: '2px solid #E5AE61',
                        outlineOffset: 3,
                        borderRadius: '4px',
                      },
                    }}
                  >
                    {dict.nav.activateClaim}
                  </MuiLink>
                </>
              )}
            </Stack>
          </Stack>

          <Typography
            variant="body2"
            sx={{
              mt: 2.75,
              fontSize: '0.85rem',
              color: 'rgba(203, 214, 223, 0.72)',
              lineHeight: 1.6,
              maxWidth: 780,
            }}
          >
            {dict.brand.disclaimer}
          </Typography>

          <Divider sx={{ my: 2.75, borderColor: 'rgba(255, 255, 255, 0.1)' }} />

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
          >
            <Typography variant="body2" sx={{ fontSize: '0.84rem', color: 'rgba(203, 214, 223, 0.68)' }}>
              © 2026 {dict.brand.copyright}
            </Typography>
            <Typography
              variant="body2"
              sx={{
                fontSize: '0.84rem',
                fontWeight: 500,
                color: 'rgba(229, 174, 97, 0.9)',
                letterSpacing: '0.01em',
                whiteSpace: 'nowrap',
              }}
            >
              {dict.publicHome.trustPoint4Value}
            </Typography>
          </Stack>
        </Container>
      </Box>
    </Box>
  );
}
