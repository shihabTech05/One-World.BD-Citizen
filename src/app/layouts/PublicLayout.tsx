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
  ListItemText,
  Stack,
  Toolbar,
  Typography,
} from '@mui/material';
import { Close as CloseIcon, Menu as MenuIcon } from '@mui/icons-material';
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom';
import { BrandIdentity } from '../../design-system/components/BrandIdentity';
import { LanguageSelector } from '../../design-system/components/LanguageSelector';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';
import { useLocalization } from '../../localization/i18n';
import { useAuth } from '../providers/AuthProvider';

export function PublicLayout() {
  const { dict } = useLocalization();
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const portalDestination =
    user?.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual';

  const navItems = [
    { label: dict.nav.home, to: '/' },
    { label: dict.nav.wellbeing, to: '/wellbeing' },
    { label: dict.nav.activateClaim, to: '/auth/activate' },
    { label: dict.nav.register, to: '/auth/register' },
  ];

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', backgroundColor: 'background.default' }}>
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
              minHeight: { xs: 60, md: DESIGN_TOKENS.spacing.headerHeight },
              justifyContent: 'space-between',
              gap: { xs: 1.5, md: 3 },
            }}
          >
            {/* Zone 1: Shared National Emblems + One World.BD Lockup */}
            <BrandIdentity variant="header" to="/" />

            {/* Zone 2: Concise single-line navigation links */}
            <Stack
              component="nav"
              aria-label={dict.nav.primaryNavLabel}
              direction="row"
              spacing={3}
              sx={{ alignItems: 'center', display: { xs: 'none', lg: 'flex' } }}
            >
              {navItems.map((item) => {
                const active = location.pathname === item.to;
                return (
                  <MuiLink
                    key={item.to}
                    component={RouterLink}
                    to={item.to}
                    underline={active ? 'always' : 'hover'}
                    sx={{
                      fontSize: '0.88rem',
                      fontWeight: active ? 700 : 500,
                      color: active ? 'primary.main' : 'text.secondary',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      '&:hover': { color: 'primary.main' },
                    }}
                  >
                    {item.label}
                  </MuiLink>
                );
              })}
            </Stack>

            {/* Zone 3: Language Selector + Single Primary Action (+ mobile menu icon) */}
            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', flexShrink: 0 }}>
              <Box sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
                <LanguageSelector variant="compact" />
              </Box>
              <Button
                component={RouterLink}
                to={isAuthenticated ? portalDestination : '/auth/login'}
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

      <Drawer
        anchor="right"
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        slotProps={{ paper: { sx: { width: 300, p: 2 } } }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
          <BrandIdentity variant="sidebar" />
          <IconButton onClick={() => setMobileMenuOpen(false)} aria-label={dict.common.close}>
            <CloseIcon />
          </IconButton>
        </Stack>
        <Divider sx={{ mb: 1 }} />
        <List>
          {navItems.map((item) => (
            <ListItemButton
              key={item.to}
              component={RouterLink}
              to={item.to}
              selected={location.pathname === item.to}
              onClick={() => setMobileMenuOpen(false)}
              sx={{
                borderRadius: 1.5,
                '&.Mui-selected': {
                  backgroundColor: DESIGN_TOKENS.colors.brandPrimarySelected,
                  color: DESIGN_TOKENS.colors.brandPrimary,
                },
              }}
            >
              <ListItemText primary={item.label} />
            </ListItemButton>
          ))}
        </List>
        <Divider sx={{ my: 1.5 }} />
        <Stack spacing={2} sx={{ px: 1 }}>
          <LanguageSelector
            variant="drawer"
            onSelected={() => setMobileMenuOpen(false)}
          />
          <Button
            component={RouterLink}
            to={isAuthenticated ? portalDestination : '/auth/login'}
            variant="contained"
            fullWidth
            onClick={() => setMobileMenuOpen(false)}
          >
            {isAuthenticated ? dict.nav.portal : dict.nav.signIn}
          </Button>
        </Stack>
      </Drawer>

      <Box component="main" sx={{ flexGrow: 1 }}>
        <Outlet />
      </Box>

      <Box
        component="footer"
        sx={{
          mt: 'auto',
          borderTop: '1px solid',
          borderColor: 'divider',
          backgroundColor: 'background.paper',
          py: 5,
        }}
      >
        <Container maxWidth="lg">
          <Stack spacing={2.5}>
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={2}
              sx={{ alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between' }}
            >
              <Box>
                <BrandIdentity variant="document" to="/" />
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                  {dict.brand.tagline}
                </Typography>
              </Box>
              <Stack direction="row" spacing={3} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <MuiLink component={RouterLink} to="/" underline="hover" color="text.secondary" variant="body2">
                  {dict.nav.home}
                </MuiLink>
                <MuiLink component={RouterLink} to="/wellbeing" underline="hover" color="text.secondary" variant="body2">
                  {dict.nav.wellbeing}
                </MuiLink>
                <MuiLink component={RouterLink} to="/auth/activate" underline="hover" color="text.secondary" variant="body2">
                  {dict.nav.activateClaim}
                </MuiLink>
                <MuiLink component={RouterLink} to="/auth/login" underline="hover" color="text.secondary" variant="body2">
                  {dict.nav.signIn}
                </MuiLink>
              </Stack>
            </Stack>
            <Divider />
            <Typography variant="caption" color="text.secondary" sx={{ maxWidth: 860, lineHeight: 1.6 }}>
              {dict.brand.disclaimer}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              © 2026 {dict.brand.copyright}
            </Typography>
          </Stack>
        </Container>
      </Box>
    </Box>
  );
}
