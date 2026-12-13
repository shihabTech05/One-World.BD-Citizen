import React, { useMemo } from 'react';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createCitizenTheme } from '../../design-system/theme/theme';
import { LocalizationProvider, useLocalization } from '../../localization/i18n';
import { AuthProvider } from './AuthProvider';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function ThemedShell({ children }: { children: React.ReactNode }) {
  const { language } = useLocalization();
  const theme = useMemo(() => createCitizenTheme(language), [language]);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <LocalizationProvider>
        <AuthProvider>
          <ThemedShell>{children}</ThemedShell>
        </AuthProvider>
      </LocalizationProvider>
    </QueryClientProvider>
  );
}
