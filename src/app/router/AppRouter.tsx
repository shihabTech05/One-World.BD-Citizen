import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Box, Container } from '@mui/material';
import { useAuth } from '../providers/AuthProvider';
import { PublicLayout } from '../layouts/PublicLayout';
import { PortalLayout } from '../layouts/PortalLayout';
import { AuthModalProvider } from '../../features/authentication/AuthModal';
import { ErrorState, LoadingSkeleton } from '../../design-system/components/FeedbackStates';
import type { AccountType, CitizenPermission } from '../../api/contracts/types';
import { useLocalization } from '../../localization/i18n';
import {
  getDefaultPortalHome,
  hasAccountPermission,
  resolvePostAuthDestination,
  sanitizeInternalRedirect,
} from '../configuration/sessionRules';

// Route-level lazy loading
const PublicHomePage = lazy(() =>
  import('../../features/public/PublicHomePage').then((m) => ({ default: m.PublicHomePage }))
);
const WellbeingPage = lazy(() =>
  import('../../features/wellbeing/WellbeingPage').then((m) => ({ default: m.WellbeingPage }))
);
const LoginPage = lazy(() =>
  import('../../features/authentication/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('../../features/authentication/RegisterPage').then((m) => ({ default: m.RegisterPage }))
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
const CompanyDashboardPage = lazy(() =>
  import('../../features/company/CompanyDashboardPage').then((m) => ({
    default: m.CompanyDashboardPage,
  }))
);
const CompanyRosterPage = lazy(() =>
  import('../../features/company/CompanyRosterPage').then((m) => ({
    default: m.CompanyRosterPage,
  }))
);
const ApplicationsListPage = lazy(() =>
  import('../../features/applications/ApplicationsListPage').then((m) => ({
    default: m.ApplicationsListPage,
  }))
);
const ApplicationWizardPage = lazy(() =>
  import('../../features/applications/ApplicationWizardPage').then((m) => ({
    default: m.ApplicationWizardPage,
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
const PaymentPage = lazy(() =>
  import('../../features/payments/PaymentPage').then((m) => ({ default: m.PaymentPage }))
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

function RequireAuth({
  allowedAccountType,
  requiredPermission,
  children,
}: {
  allowedAccountType?: AccountType;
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
    const requested = sanitizeInternalRedirect(
      `${location.pathname}${location.search}`,
      '/portal'
    );
    const reasonParam = sessionInvalidationReason
      ? `?reason=${sessionInvalidationReason.toLowerCase()}`
      : '';
    return (
      <Navigate
        to={`/auth/login${reasonParam}`}
        replace
        state={{ from: requested }}
      />
    );
  }
  if (!hasAccountPermission(user, 'CITIZEN_PORTAL_ACCESS')) {
    return <Navigate to="/" replace />;
  }
  if (allowedAccountType && user.accountType !== allowedAccountType) {
    return <Navigate to={getDefaultPortalHome(user)} replace />;
  }
  if (requiredPermission && !hasAccountPermission(user, requiredPermission)) {
    return <Navigate to={getDefaultPortalHome(user)} replace />;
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

function PortalIndexRedirect() {
  const { authStatus, user, isRestoringSession, retrySessionRestore } = useAuth();
  if (isRestoringSession) return <RouteFallback />;
  if (authStatus === 'RESTORE_FAILED') return <RestoreFailedFallback onRetry={retrySessionRestore} />;
  if (!user) return <Navigate to="/auth/login" replace />;
  return <Navigate to={getDefaultPortalHome(user)} replace />;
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
            <Route
              path="/auth/register"
              element={
                <RedirectAuthenticated>
                  <RegisterPage />
                </RedirectAuthenticated>
              }
            />
            <Route path="/auth/recovery" element={<RecoveryPage />} />
            <Route path="/auth/activate" element={<ActivateClaimPage />} />
          </Route>

          {/* Authenticated Citizen Portal Routes */}
          <Route
            path="/portal"
            element={
              <RequireAuth>
                <PortalLayout />
              </RequireAuth>
            }
          >
            <Route index element={<PortalIndexRedirect />} />
            <Route
              path="individual"
              element={
                <RequireAuth allowedAccountType="INDIVIDUAL">
                  <IndividualDashboardPage />
                </RequireAuth>
              }
            />
            <Route
              path="company"
              element={
                <RequireAuth allowedAccountType="COMPANY">
                  <CompanyDashboardPage />
                </RequireAuth>
              }
            />
            <Route
              path="company/roster"
              element={
                <RequireAuth allowedAccountType="COMPANY" requiredPermission="MANAGE_COMPANY_ROSTER">
                  <CompanyRosterPage />
                </RequireAuth>
              }
            />
            <Route path="applications" element={<ApplicationsListPage />} />
            <Route path="applications/new" element={<ApplicationWizardPage />} />
            <Route path="applications/:applicationId/edit" element={<ApplicationWizardPage />} />
            <Route path="applications/:applicationId" element={<ApplicationDetailPage />} />
            <Route path="applications/:applicationId/payment" element={<PaymentPage />} />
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

