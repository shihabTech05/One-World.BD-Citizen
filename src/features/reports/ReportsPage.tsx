import React, { useMemo } from 'react';
import { Box, Stack } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { formatUserFacingApiError } from '../../api/contracts/runtimeValidators';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { hasAccountPermission } from '../../app/configuration/sessionRules';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { EmptyState, ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { ReportViewer } from '../../design-system/components/ReportViewer';

export function ReportsPage() {
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const canViewReports = hasAccountPermission(user, 'VIEW_VERIFICATION_REPORTS');

  const reportsQuery = useQuery({
    queryKey: [...citizenQueryKeys.reports(queryScope), language],
    queryFn: ({ signal }) => citizenApi.listReports(accessToken, signal, { locale: language }),
    enabled: Boolean(accessToken && canViewReports),
  });

  return (
    <Box>
      <PageHeader
        compact
        title={dict.reports.title}
        subtitle={dict.reports.subtitle}
      />

      {reportsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : reportsQuery.error ? (
        <ErrorState
          message={formatUserFacingApiError(reportsQuery.error, dict)}
          onRetry={() => reportsQuery.refetch()}
        />
      ) : (reportsQuery.data?.length ?? 0) === 0 ? (
        <EmptyState title={dict.reports.emptyTitle} description={dict.reports.emptyDesc} />
      ) : (
        <Stack spacing={3}>
          {reportsQuery.data!.map((report) => (
            <ReportViewer
              key={report.reportId}
              report={report}
              onAuthorizeDownload={(reportId) =>
                citizenApi.getAuthorizedReportView(accessToken, reportId, undefined, {
                  applicationId: report.applicationId,
                })
              }
            />
          ))}
        </Stack>
      )}
    </Box>
  );
}
