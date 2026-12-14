import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Snackbar,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { DownloadOutlined as DownloadOutlinedIcon } from '@mui/icons-material';
import { VerifiedUserOutlined as VerifiedUserOutlinedIcon } from '@mui/icons-material';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import type { AuthorizedReportDownload, VerificationReport } from '../../api/contracts/types';
import { useLocalization } from '../../localization/i18n';
import { formatDateTime, toLocaleDigits } from '../../utilities/format';
import {
  isSerbianMissingBackendTranslation,
  selectDisplayName,
  selectLocalizedText,
} from '../../utilities/localizeRecord';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { BrandIdentity } from './BrandIdentity';
import { StatusChip } from './StatusChip';

export function ReportViewer({
  report,
  onAuthorizeDownload,
}: {
  report: VerificationReport;
  onAuthorizeDownload?: (reportId: string) => Promise<AuthorizedReportDownload>;
}) {
  const { dict, language } = useLocalization();
  const [downloadedNotice, setDownloadedNotice] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const canDownload = report.status === 'RELEASED';

  const handleDownload = async () => {
    if (!canDownload || downloading) return;
    setDownloadError(null);
    setDownloading(true);
    try {
      let summaryText: string | null = null;
      let authorizedUrl: string | undefined;
      let downloadFileName = `${report.applicationCode}-verification-report-v${report.version}.txt`;
      if (onAuthorizeDownload) {
        const authorized = await onAuthorizeDownload(report.reportId);
        authorizedUrl = authorized.downloadUrl;
        if (authorized.fileName) {
          downloadFileName = authorized.fileName;
        }
        summaryText = authorized.contentText;
      } else {
        const localizedSummary = selectLocalizedText(language, {
          en: report.verificationSummaryEn,
          bn: report.verificationSummaryBn,
          sr: report.verificationSummarySr,
        });
        summaryText = [
          dict.reports.exportHeading,
          `${dict.reports.reportIdLabel}: ${report.reportId}`,
          `${dict.common.applicationId}: ${report.applicationCode}`,
          `${dict.common.applicant}: ${report.applicantNameEn} (${report.applicantNameBn})`,
          `${dict.reports.versionLabel}: ${report.version}`,
          `${dict.common.status}: ${dict.status[report.status]}`,
          `${dict.reports.issuedAt}: ${formatDateTime(report.issuedAt, language, true)}`,
          ``,
          `${dict.reports.summaryHeading}:`,
          localizedSummary,
          ``,
          `${dict.reports.findingsHeading}:`,
          ...report.findings.map(
            (f) =>
              `- ${selectLocalizedText(language, {
                en: f.checkNameEn,
                bn: f.checkNameBn,
                sr: f.checkNameSr,
              })}: [${f.outcome}] ${selectLocalizedText(language, {
                en: f.detailEn,
                bn: f.detailBn,
                sr: f.detailSr,
              })}`
          ),
          ``,
          dict.reports.nonGovNotice,
        ].join('\n');
      }

      const url =
        authorizedUrl ?? URL.createObjectURL(new Blob([summaryText ?? ''], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = downloadFileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
      setDownloadedNotice(true);
    } catch (err) {
      reportClientDiagnostic('ReportViewer.handleDownload', err);
      setDownloadError(formatUserFacingApiError(err, dict));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <Card variant="outlined">
        <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
          <Box sx={{ pb: 2, mb: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
            <BrandIdentity variant="document" />
          </Box>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2}
            sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', mb: 2.5 }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
              <VerifiedUserOutlinedIcon color="primary" sx={{ flexShrink: 0 }} />
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="h6" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, wordBreak: 'break-word' }}>
                  {report.applicationCode} · {dict.reports.versionLabel}{' '}
                  {toLocaleDigits(report.version, language)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {selectDisplayName(language, report.applicantNameEn, report.applicantNameBn)} ·{' '}
                  {dict.tracking.officeLabels[report.officeOrigin]} ·{' '}
                  {formatDateTime(report.issuedAt, language)}
                </Typography>
              </Box>
            </Stack>
            <Stack direction="row" spacing={1.25} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <StatusChip status={report.status} />
              {canDownload && (
                <Button
                  variant="contained"
                  disabled={downloading}
                  startIcon={<DownloadOutlinedIcon />}
                  onClick={handleDownload}
                >
                  {dict.common.download}
                </Button>
              )}
            </Stack>
          </Stack>

          {downloadError && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setDownloadError(null)}>
              {downloadError}
            </Alert>
          )}

          {report.status === 'SUPERSEDED' && (
            <Alert severity="info" sx={{ mb: 2 }}>
              {dict.reports.supersededNotice}
            </Alert>
          )}
          {(report.status === 'WITHDRAWN' || report.status === 'REVOKED') && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {selectLocalizedText(language, {
                en: report.withdrawalNoticeEn ?? dict.reports.withdrawnNotice,
                bn: report.withdrawalNoticeBn ?? dict.reports.withdrawnNotice,
                sr: report.withdrawalNoticeSr ?? dict.reports.withdrawnNotice,
              })}
            </Alert>
          )}

          {isSerbianMissingBackendTranslation(language, report.verificationSummarySr) && (
            <Alert severity="info" sx={{ mb: 2 }}>
              {dict.common.backendContentEnglishNotice}
            </Alert>
          )}

          <Typography variant="body1" sx={{ mb: 2.5 }}>
            {selectLocalizedText(language, {
              en: report.verificationSummaryEn,
              bn: report.verificationSummaryBn,
              sr: report.verificationSummarySr,
            })}
          </Typography>

          {report.findings.length > 0 && report.status === 'RELEASED' && (
            <>
              <Divider sx={{ mb: 2 }} />
              <Typography variant="subtitle1" sx={{ mb: 1.5, fontWeight: 700 }}>
                {dict.reports.findingsHeading}
              </Typography>
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>{dict.reports.checkAreaCol}</TableCell>
                      <TableCell>{dict.reports.outcomeCol}</TableCell>
                      <TableCell>{dict.reports.detailCol}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {report.findings.map((finding) => (
                      <TableRow key={finding.checkNameEn}>
                        <TableCell sx={{ fontWeight: 600 }}>
                          {selectLocalizedText(language, {
                            en: finding.checkNameEn,
                            bn: finding.checkNameBn,
                            sr: finding.checkNameSr,
                          })}
                        </TableCell>
                        <TableCell>
                          <StatusChip status={finding.outcome === 'CONFIRMED' ? 'VERIFIED' : 'UPLOADED'} />
                        </TableCell>
                        <TableCell>
                          {selectLocalizedText(language, {
                            en: finding.detailEn,
                            bn: finding.detailBn,
                            sr: finding.detailSr,
                          })}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          )}

          <Alert severity="warning" sx={{ mt: 2.5 }}>
            {dict.reports.nonGovNotice}
          </Alert>
        </CardContent>
      </Card>

      <Snackbar
        open={downloadedNotice}
        autoHideDuration={3500}
        onClose={() => setDownloadedNotice(false)}
        message={dict.reports.downloadSuccess}
      />
    </>
  );
}
