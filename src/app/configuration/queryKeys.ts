/**
 * Centralized, actor- and session-generation-scoped TanStack Query keys (CIT-D13).
 *
 * Security invariants:
 * - Every protected query key MUST be scoped by actorId, sessionGeneration, accountType,
 *   companyId (or null), and resourceId so Individual <-> Company switches, logouts,
 *   or session refreshes can never serve stale cross-account cached data.
 * - Raw bearer tokens, refresh tokens, or API keys are NEVER placed into query keys.
 * - Public wellbeing / pre-auth datasets use an explicit public scope.
 */
import type { AccountType, AuthUserProfile, LanguageCode } from '../../api/contracts/types';

export interface ProtectedQueryScope {
  readonly actorId: string;
  readonly sessionGeneration: number;
  readonly accountType: AccountType | 'ANON';
  readonly companyId: string | null;
}

export function buildQueryScope(
  user: AuthUserProfile | null | undefined,
  sessionGeneration: number,
): ProtectedQueryScope {
  return {
    actorId: user?.userId ?? 'anonymous',
    sessionGeneration,
    accountType: user?.accountType ?? 'ANON',
    companyId: user?.companyId ?? null,
  };
}

function serializeScope(scope: ProtectedQueryScope): readonly [string, number, string, string] {
  return [
    scope.actorId,
    scope.sessionGeneration,
    scope.accountType,
    scope.companyId ?? 'no-company',
  ];
}

export const citizenQueryKeys = {
  // Prefix helpers for safe scoped invalidation
  allProtected: (scope: ProtectedQueryScope) =>
    ['protected', ...serializeScope(scope)] as const,

  dashboardSummary: (scope: ProtectedQueryScope) =>
    ['protected', ...serializeScope(scope), 'dashboard-summary'] as const,

  applications: (scope: ProtectedQueryScope) =>
    ['protected', ...serializeScope(scope), 'applications'] as const,

  applicationDetail: (scope: ProtectedQueryScope, applicationId: string | undefined) =>
    [
      'protected',
      ...serializeScope(scope),
      'application-detail',
      applicationId ?? 'none',
    ] as const,

  applicationPreview: (scope: ProtectedQueryScope, applicationId: string | undefined) =>
    ['protected', ...serializeScope(scope), 'application-preview', applicationId ?? 'none'] as const,

  simulationCaseProfile: (scope: ProtectedQueryScope, caseId: string | undefined) =>
    ['protected', ...serializeScope(scope), 'simulation-case-profile', caseId ?? 'none'] as const,

  caseRequests: (scope: ProtectedQueryScope, applicationId: string | undefined) =>
    [
      'protected',
      ...serializeScope(scope),
      'case-requests',
      applicationId ?? 'none',
    ] as const,

  companyRoster: (scope: ProtectedQueryScope) =>
    ['protected', ...serializeScope(scope), 'company-roster'] as const,

  referenceDatasets: (
    scope: ProtectedQueryScope,
    language: LanguageCode,
    isAuthenticated: boolean,
  ) =>
    [
      'protected',
      ...serializeScope(scope),
      'reference-datasets',
      language,
      isAuthenticated ? 'auth' : 'public',
    ] as const,

  referenceSet: (
    scope: ProtectedQueryScope,
    set: string,
    parentId: string | null,
    language: LanguageCode,
  ) =>
    [
      'protected',
      ...serializeScope(scope),
      'reference-set',
      set,
      parentId ?? 'root',
      language,
    ] as const,

  paymentReceipt: (scope: ProtectedQueryScope, applicationId: string | undefined) =>
    [
      'protected',
      ...serializeScope(scope),
      'payment-receipt',
      applicationId ?? 'none',
    ] as const,

  profilePreferences: (scope: ProtectedQueryScope) =>
    ['protected', ...serializeScope(scope), 'profile-preferences'] as const,

  reports: (scope: ProtectedQueryScope) =>
    ['protected', ...serializeScope(scope), 'reports'] as const,

  releasedReport: (scope: ProtectedQueryScope, applicationId: string | undefined) =>
    [
      'protected',
      ...serializeScope(scope),
      'released-report',
      applicationId ?? 'none',
    ] as const,

  notifications: (scope: ProtectedQueryScope, language?: LanguageCode) =>
    ['protected', ...serializeScope(scope), 'notifications', ...(language ? [language] : [])] as const,

  // Public unauthenticated queries
  publicWellbeing: (language: LanguageCode) => ['public', 'wellbeing', language] as const,
} as const;
