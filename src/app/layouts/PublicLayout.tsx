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
import { Menu as MenuIcon } from '@mui/icons-material';
import { Close as CloseIcon } from '@mui/icons-material';
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom';
import { useLocalization } from '../../localization/i18n';
import { useAuth } from '../providers/AuthProvider';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

export function PublicLayout() {
  const { dict, language, toggleLanguage } = useLocalization();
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
              minHeight: { xs: 58, md: DESIGN_TOKENS.spacing.headerHeight },
              justifyContent: 'space-between',
              gap: { xs: 2, md: 4 },
            }}
          >
            {/* Zone 1: Single-line Brand Wordmark */}
            <Typography
              component={RouterLink}
              to="/"
              sx={{
                fontFamily: DESIGN_TOKENS.typography.displayFont,
                fontWeight: 800,
                fontSize: '1.15rem',
                letterSpacing: '-0.02em',
                color: DESIGN_TOKENS.colors.brandPrimary,
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {dict.brand.name}
            </Typography>

            {/* Zone 2: Concise single-line navigation links + language switch */}
            <Stack
              component="nav"
              aria-label="Primary navigation"
              direction="row"
              spacing={3.5}
              sx={{ alignItems: "center",  display: { xs: 'none', md: 'flex' } }}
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
                      fontSize: '0.9rem',
                      fontWeight: active ? 700 : 500,
                      color: active ? 'text.primary' : 'text.secondary',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      '&:hover': { color: 'text.primary' },
                    }}
                  >
                    {item.label}
                  </MuiLink>
                );
              })}
              <Box
                component="button"
                type="button"
                onClick={toggleLanguage}
                aria-label={language === 'en' ? 'Switch language to Bengali' : 'Switch language to English'}
                sx={{
                  background: 'none',
                  border: 'none',
                  p: 0,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  color: DESIGN_TOKENS.colors.brandPrimary,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  '&:hover': { textDecoration: 'underline' },
                }}
              >
                {language === 'en' ? 'বাংলা' : 'English'}
              </Box>
            </Stack>

            {/* Zone 3: Single Primary Action (+ mobile menu icon on xs) */}
            <Stack direction="row" spacing={1} sx={{ alignItems: "center",  flexShrink: 0 }}>
              <Button
                component={RouterLink}
                to={isAuthenticated ? portalDestination : '/auth/login'}
                variant="contained"
                size="medium"
                sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
              >
                {isAuthenticated ? dict.nav.portal : dict.nav.signIn}
              </Button>
              <IconButton
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                sx={{ display: { xs: 'inline-flex', md: 'none' } }}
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
        slotProps={{ paper: { sx: { width: 290, p: 2 } } }}
      >
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between",  mb: 1.5 }}>
          <Typography variant="subtitle1" color="primary.main" sx={{ fontWeight: 700 }}>
            {dict.brand.name}
          </Typography>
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
              sx={{ borderRadius: 1.5 }}
            >
              <ListItemText primary={item.label} />
            </ListItemButton>
          ))}
        </List>
        <Divider sx={{ my: 1.5 }} />
        <Stack spacing={1.25} sx={{ px: 1 }}>
          <Button
            variant="outlined"
            fullWidth
            onClick={() => {
              toggleLanguage();
              setMobileMenuOpen(false);
            }}
          >
            {language === 'en' ? 'বাংলা ভাষায় দেখুন' : 'Switch to English'}
          </Button>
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
             sx={{ alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: "space-between" }}>
              <Box>
                <Typography
                  variant="subtitle1"
                  sx={{ fontWeight: 700, color: DESIGN_TOKENS.colors.brandPrimary }}
                >
                  {dict.brand.name}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {dict.brand.tagline}
                </Typography>
              </Box>
              <Stack direction="row" spacing={3} useFlexGap sx={{ flexWrap: "wrap" }}>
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
