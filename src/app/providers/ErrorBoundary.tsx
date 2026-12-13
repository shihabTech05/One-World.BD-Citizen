import React from 'react';
import { Box, Button, Card, CardContent, Container, Stack, Typography } from '@mui/material';
import { ErrorOutlined as ErrorOutlineIcon } from '@mui/icons-material';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected interface error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <Container maxWidth="sm" sx={{ py: 10 }}>
          <Card variant="outlined">
            <CardContent sx={{ p: 4 }}>
              <Stack spacing={2}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                  <ErrorOutlineIcon color="error" />
                  <Typography variant="h6">Application Recovery Required</Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {this.state.errorMessage}
                </Typography>
                <Box>
                  <Button
                    variant="contained"
                    onClick={() => {
                      this.setState({ hasError: false, errorMessage: '' });
                      window.location.href = import.meta.env.BASE_URL || '/';
                    }}
                  >
                    Return to Overview
                  </Button>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Container>
      );
    }
    return this.props.children;
  }
}
