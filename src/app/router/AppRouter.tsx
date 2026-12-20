import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, Link as RouterLink, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Box, Button, Card, CardContent, Container, Stack, Typography } from '@mui/material';
import { BlockOutlined as BlockOutlinedIcon, LogoutOutlined as LogoutOutlinedIcon } from '@mui/icons-material';
import { useAuth } from '../providers/AuthProvider';
import { PublicLayout } from '../layouts/PublicLayout';
import { PortalLayout } from '../layouts/PortalLayout';
import { AuthModalProvider } from '../../features/authentication/AuthModal';
import { ErrorState, LoadingSkeleton } from '../../design-system/components/FeedbackStates';
import type { CitizenPermission } from '../../api/contracts/types';
import { useLocalization } from '../../localization/i18n';
import {
  getDefaultPortalHome,
  hasAccountPermission,
  isEligibleIndividualClient,
  isRetiredCitizenPath,
  resolvePostAuthDestination,
  sanitizeInternalRedirect,
} from '../configuration/sessionRules';

// Route-level lazy loading (issued Citizen client scope only)
const PublicHomePage = lazy(() =>
  import('../../features/public/PublicHomePage').then((m) => ({ default: m.PublicHomePage }))
);
const WellbeingPage = lazy(() =>
  import('../../features/wellbeing/WellbeingPage').then((m) => ({ default: m.WellbeingPage }))
);
const LoginPage = lazy(() =>
  import('../../features/authentication/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RecoveryPage = lazy(() =>
  import('../../features/authentication/RecoveryPage').then((m) => ({ default: m.RecoveryPage }))
);
const ActivateClaimPage = lazy(() =>
  import('../../features/authentication/ActivateClaimPage').then((m) => ({
    default: m.ActivateClaimPage,
  }))
);
const IndividualDashboardPage = lazy(() =>
  import('../../features/individual/IndividualDashboardPage').then((m) => ({
    default: m.IndividualDashboardPage,
  }))
);
const ApplicationsListPage = lazy(() =>
  import('../../features/applications/ApplicationsListPage').then((m) => ({
    default: m.ApplicationsListPage,
  }))
);
const ApplicationDetailPage = lazy(() =>
  import('../../features/tracking/ApplicationDetailPage').then((m) => ({
    default: m.ApplicationDetailPage,
  }))
);
const EvidenceResponsePage = lazy(() =>
  import('../../features/tracking/EvidenceResponsePage').then((m) => ({
    default: m.EvidenceResponsePage,
  }))
);
const ReportsPage = lazy(() =>
  import('../../features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const NotificationsPage = lazy(() =>
  import('../../features/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  }))
);
const ProfilePage = lazy(() =>
  import('../../features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);

function RouteFallback() {
  return (
    <Container maxWidth="lg" sx={{ py: 5 }}>
      <LoadingSkeleton rows={5} />
    </Container>
  );
}

function RestoreFailedFallback({ onRetry }: { onRetry: () => void }) {
  const { dict } = useLocalization();
  return (
    <Container maxWidth="sm" sx={{ py: 6 }}>
      <ErrorState
        title={dict.auth.sessionRestoreErrorTitle}
        message={dict.auth.sessionRestoreErrorBody}
        onRetry={onRetry}
      />
    </Container>
  );
}

export function AccessUnavailableState({
  title,
  message,
}: {
  title?: string;
  message?: string;
}) {
  const { dict } = useLocalization();
  const { isAuthenticated, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    const result = await signOut();
    navigate(result.serverRevoked ? '/auth/login' : '/auth/login?logout=partial', {
      replace: true,
      state: null,
    });
  };

  return (
    <Container maxWidth="sm" sx={{ py: { xs: 5, md: 8 } }}>
      <Card variant="outlined">
        <CardContent sx={{ p: { xs: 3, sm: 4 }, textAlign: 'center' }}>
          <BlockOutlinedIcon
            color="error"
            sx={{ fontSize: 40, mb: 1.5 }}
            aria-hidden="true"
          />
          <Typography variant="h2" component="h1" sx={{ mb: 1.25 }}>
            {title ?? dict.auth.accessUnavailableTitle}
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            {message ?? dict.auth.accessUnavailableBody}
          </Typography>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            sx={{ justifyContent: 'center' }}
          >
            {isAuthenticated && (
              <Button
                variant="contained"
                startIcon={<LogoutOutlinedIcon />}
                onClick={handleSignOut}
              >
                {dict.nav.signOut}
              </Button>
            )}
            <Button component={RouterLink} to="/" variant="outlined">
              {dict.errors.boundaryReturnHome}
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Container>
  );
}

function RequireAuth({
  requiredPermission,
  children,
}: {
  requiredPermission?: CitizenPermission;
  children: React.ReactNode;
}) {
  const {
    authStatus,
    isAuthenticated,
    isRestoringSession,
    retrySessionRestore,
    sessionInvalidationReason,
    logoutRevocationFailed,
    explicitlySignedOut,
    user,
  } = useAuth();
  const location = useLocation();

  if (isRestoringSession) {
    return <RouteFallback />;
  }

  if (authStatus === 'RESTORE_FAILED') {
    return <RestoreFailedFallback onRetry={retrySessionRestore} />;
  }

  if (!isAuthenticated || !user) {
    if (explicitlySignedOut) {
      return (
        <Navigate
          to={logoutRevocationFailed ? '/auth/login?logout=partial' : '/auth/login'}
          replace
        />
      );
    }
    const rawRequested = `${location.pathname}${location.search}`;
    const safeCandidate = isRetiredCitizenPath(location.pathname)
      ? '/portal/individual'
      : sanitizeInternalRedirect(rawRequested, '/portal/individual');
    const reasonParam = sessionInvalidationReason
      ? `?reason=${sessionInvalidationReason.toLowerCase()}`
      : '';
    return (
      <Navigate
        to={`/auth/login${reasonParam}`}
        replace
        state={{ from: safeCandidate }}
      />
    );
  }

  // Strictly block company-only, staff-only, inactive, suspended, revoked, or inconsistent accounts
  // with a stable unavailable screen containing Log Out (zero redirect cycles).
  if (!isEligibleIndividualClient(user)) {
    return <AccessUnavailableState />;
  }

  if (requiredPermission && !hasAccountPermission(user, requiredPermission)) {
    return <AccessUnavailableState />;
  }
  return <>{children}</>;
}

function RedirectAuthenticated({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isRestoringSession, user } = useAuth();
  const location = useLocation();

  if (!isRestoringSession && isAuthenticated && user) {
    const requestedFrom = (location.state as { from?: string } | null)?.from;
    return <Navigate to={resolvePostAuthDestination(user, requestedFrom)} replace />;
  }
  return <>{children}</>;
}

function RetiredRegisterRedirect() {
  const { isAuthenticated, isRestoringSession, user } = useAuth();
  if (isRestoringSession) return <RouteFallback />;
  if (isAuthenticated && user && isEligibleIndividualClient(user)) {
    return <Navigate to="/portal/individual" replace />;
  }
  return <Navigate to="/auth/login" replace />;
}

function PortalIndexRedirect() {
  const { authStatus, user, isRestoringSession, retrySessionRestore } = useAuth();
  if (isRestoringSession) return <RouteFallback />;
  if (authStatus === 'RESTORE_FAILED') return <RestoreFailedFallback onRetry={retrySessionRestore} />;
  if (!user) return <Navigate to="/auth/login" replace />;
  if (!isEligibleIndividualClient(user)) {
    return <AccessUnavailableState />;
  }
  return <Navigate to={getDefaultPortalHome(user)} replace />;
}

function RedirectToApplicationDetail() {
  const { applicationId } = useParams<{ applicationId: string }>();
  if (!applicationId || applicationId.toLowerCase() === 'new') {
    return <Navigate to="/portal/applications" replace />;
  }
  return <Navigate to={`/portal/applications/${encodeURIComponent(applicationId)}`} replace />;
}

export function AppRouter() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Public & Managed Auth Routes */}
          <Route element={<PublicLayout />}>
            <Route
              path="/"
              element={
                <AuthModalProvider>
                  <PublicHomePage />
                </AuthModalProvider>
              }
            />
            <Route path="/wellbeing" element={<WellbeingPage />} />
            <Route path="/guidance" element={<WellbeingPage />} />
            <Route
              path="/auth/login"
              element={
                <RedirectAuthenticated>
                  <LoginPage />
                </RedirectAuthenticated>
              }
            />
            {/* Retired self-registration route: safely resolve without mounting enrollment UI or firing API calls */}
            <Route path="/auth/register" element={<RetiredRegisterRedirect />} />
            <Route path="/auth/register/*" element={<RetiredRegisterRedirect />} />
            <Route path="/auth/recovery" element={<RecoveryPage />} />
            <Route path="/auth/activate" element={<ActivateClaimPage />} />
          </Route>

          {/* Stable access-unavailable route (outside PortalLayout so denied users never hit portal queries) */}
          <Route element={<PublicLayout />}>
            <Route path="/portal/access-unavailable" element={<AccessUnavailableState />} />
            <Route path="/portal/company" element={<AccessUnavailableState />} />
            <Route path="/portal/company/*" element={<AccessUnavailableState />} />
          </Route>

          {/* Authenticated Individual Citizen Portal Routes */}
          <Route
            path="/portal"
            element={
              <RequireAuth>
                <PortalLayout />
              </RequireAuth>
            }
          >
            <Route index element={<PortalIndexRedirect />} />
            <Route path="individual" element={<IndividualDashboardPage />} />
            <Route path="applications" element={<ApplicationsListPage />} />
            {/* Catch reserved "new" segment explicitly before :applicationId */}
            <Route path="applications/new" element={<Navigate to="/portal/applications" replace />} />
            <Route path="applications/new/*" element={<Navigate to="/portal/applications" replace />} />
            {/* Retired edit and payment action routes resolve safely to authorized detail view */}
            <Route path="applications/:applicationId/edit" element={<RedirectToApplicationDetail />} />
            <Route path="applications/:applicationId/edit/*" element={<RedirectToApplicationDetail />} />
            <Route path="applications/:applicationId/payment" element={<RedirectToApplicationDetail />} />
            <Route path="applications/:applicationId/payment/*" element={<RedirectToApplicationDetail />} />
            <Route path="applications/:applicationId" element={<ApplicationDetailPage />} />
            <Route path="applications/:applicationId/evidence" element={<EvidenceResponsePage />} />
            <Route
              path="reports"
              element={
                <RequireAuth requiredPermission="VIEW_VERIFICATION_REPORTS">
                  <ReportsPage />
                </RequireAuth>
              }
            />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="*" element={<Navigate to="/portal/individual" replace />} />
          </Route>

          <Route
            path="*"
            element={
              <Box sx={{ p: 4 }}>
                <Navigate to="/" replace />
              </Box>
            }
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

