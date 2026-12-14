import React, { useEffect, useState } from 'react';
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
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BrandIdentity } from '../../design-system/components/BrandIdentity';
import { LanguageSelector } from '../../design-system/components/LanguageSelector';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { useAuth } from '../providers/AuthProvider';
import { AuthModalProvider, useAuthModal, type AuthModalMode } from '../../features/authentication/AuthModal';

type SectionId = 'overview' | 'wellbeing';

function PublicLayoutInner() {
  const { dict } = useLocalization();
  const { isAuthenticated, user } = useAuth();
  const { openAuthModal, mode: activeModalMode } = useAuthModal();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>(
    location.pathname === '/wellbeing' || location.pathname === '/guidance' ? 'wellbeing' : 'overview'
  );

  const portalDestination =
    user?.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual';

  // Keep active section indicator synced with scroll position on the one-page site
  useEffect(() => {
    const handleScroll = () => {
      const wellbeingEl = document.getElementById('wellbeing');
      if (!wellbeingEl) return;
      const rect = wellbeingEl.getBoundingClientRect();
      setActiveSection(rect.top <= 160 ? 'wellbeing' : 'overview');
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToSection = (sectionId: SectionId) => {
    setActiveSection(sectionId);
    if (location.pathname !== '/') {
      navigate('/', { replace: true });
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
      return;
    }
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (sectionId === 'overview') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrimaryAuthClick = () => {
    setMobileMenuOpen(false);
    if (isAuthenticated && user) {
      navigate(portalDestination);
      return;
    }
    openAuthModal('login');
  };

  const handleOpenModal = (mode: AuthModalMode) => {
    setMobileMenuOpen(false);
    openAuthModal(mode);
  };

  const navItems: Array<
    | { key: string; label: string; kind: 'section'; sectionId: SectionId }
    | { key: string; label: string; kind: 'modal'; modalMode: AuthModalMode }
  > = [
    { key: 'overview', label: dict.nav.home, kind: 'section', sectionId: 'overview' },
    { key: 'wellbeing', label: dict.nav.wellbeing, kind: 'section', sectionId: 'wellbeing' },
    { key: 'activate', label: dict.nav.activateClaim, kind: 'modal', modalMode: 'activate' },
    { key: 'register', label: dict.nav.register, kind: 'modal', modalMode: 'register' },
  ];

  const isNavItemActive = (item: (typeof navItems)[number]) => {
    if (item.kind === 'modal') {
      return activeModalMode === item.modalMode;
    }
    return !activeModalMode && activeSection === item.sectionId;
  };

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
              component="button"
              type="button"
              onClick={() => handleOpenModal('activate')}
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
                const active = isNavItemActive(item);
                return (
                  <MuiLink
                    key={item.key}
                    component="button"
                    type="button"
                    onClick={() =>
                      item.kind === 'section'
                        ? scrollToSection(item.sectionId)
                        : handleOpenModal(item.modalMode)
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
                        outline: `2px solid ${DESIGN_TOKENS.colors.brandPrimary}`,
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
              <Button
                type="button"
                onClick={handlePrimaryAuthClick}
                variant="contained"
                size="medium"
                sx={{ display: { xs: 'none', md: 'inline-flex' } }}
              >
                {isAuthenticated ? dict.nav.portal : dict.nav.signIn}
              </Button>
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
            const active = isNavItemActive(item);
            return (
              <ListItemButton
                key={item.key}
                selected={active}
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (item.kind === 'section') {
                    scrollToSection(item.sectionId);
                  } else {
                    handleOpenModal(item.modalMode);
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
                  slotProps={{ primary: { sx: { fontSize: '1rem', fontWeight: active ? 700 : 500 } } }}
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
          <Button
            type="button"
            onClick={handlePrimaryAuthClick}
            variant="contained"
            fullWidth
          >
            {isAuthenticated ? dict.nav.portal : dict.nav.signIn}
          </Button>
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
              <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                <MuiLink
                  component="button"
                  type="button"
                  onClick={() => scrollToSection('overview')}
                  underline="hover"
                  color="text.secondary"
                  sx={{ py: 0.75, display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: '0.9375rem' }}
                >
                  {dict.nav.home}
                </MuiLink>
                <MuiLink
                  component="button"
                  type="button"
                  onClick={() => scrollToSection('wellbeing')}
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
              <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
                <MuiLink
                  component="button"
                  type="button"
                  onClick={() => handleOpenModal('login')}
                  underline="hover"
                  color="text.secondary"
                  sx={{ py: 0.75, display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: '0.9375rem' }}
                >
                  {dict.nav.signIn}
                </MuiLink>
                <MuiLink
                  component="button"
                  type="button"
                  onClick={() => handleOpenModal('register')}
                  underline="hover"
                  color="text.secondary"
                  sx={{ py: 0.75, display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: '0.9375rem' }}
                >
                  {dict.nav.register}
                </MuiLink>
                <MuiLink
                  component="button"
                  type="button"
                  onClick={() => handleOpenModal('activate')}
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

export function PublicLayout() {
  return (
    <AuthModalProvider>
      <PublicLayoutInner />
    </AuthModalProvider>
  );
}
