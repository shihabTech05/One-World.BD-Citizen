import React from 'react';
import { Box, Button, Card, CardContent, Container, Stack, Typography } from '@mui/material';
import { ErrorOutlined as ErrorOutlineIcon } from '@mui/icons-material';
import { reportClientDiagnostic } from '../../api/contracts/runtimeValidators';
import { DICTIONARIES, readStoredLanguage } from '../../localization/i18next';

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Unified top-level error boundary. Never renders raw technical stack traces or
 * internal exception messages to users; preserves structured diagnostics in dev/monitoring channels.
 */
export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    reportClientDiagnostic('AppErrorBoundary caught unhandled UI exception', {
      error,
      componentStack: errorInfo.componentStack,
    });
  }

  render() {
    if (this.state.hasError) {
      const dict = DICTIONARIES[readStoredLanguage()];
      return (
        <Container maxWidth="sm" sx={{ py: 10 }}>
          <Card variant="outlined">
            <CardContent sx={{ p: 4 }}>
              <Stack spacing={2.5}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <ErrorOutlineIcon color="error" />
                  <Typography variant="h6">{dict.errors.boundaryTitle}</Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {dict.errors.boundaryMessage}
                </Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <Button
                    variant="contained"
                    onClick={() => {
                      this.setState({ hasError: false });
                      window.location.href = import.meta.env.BASE_URL || '/';
                    }}
                  >
                    {dict.errors.boundaryReturnHome}
                  </Button>
                  <Box>
                    <Button
                      variant="outlined"
                      onClick={() => {
                        this.setState({ hasError: false });
                        window.location.reload();
                      }}
                    >
                      {dict.errors.boundaryReload}
                    </Button>
                  </Box>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        </Container>
      );
    }
    return this.props.children;
  }
}
