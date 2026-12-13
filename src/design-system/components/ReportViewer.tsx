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
import type { AuthorizedReportDownload, VerificationReport } from '../../api/contracts/types';
import { useLocalization } from '../../localization/i18n';
import { formatDateTime, toLocaleDigits } from '../../utilities/format';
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
      let summaryText: string;
      if (onAuthorizeDownload) {
        const authorized = await onAuthorizeDownload(report.reportId);
        summaryText = authorized.contentText;
      } else {
        summaryText = [
          `ONE WORLD.BD — AUTHORIZED VERIFICATION REPORT`,
          `Report ID: ${report.reportId}`,
          `Application Code: ${report.applicationCode}`,
          `Applicant: ${report.applicantNameEn} (${report.applicantNameBn})`,
          `Version: ${report.version}`,
          `Status: ${report.status}`,
          `Issued At: ${report.issuedAt}`,
          ``,
          `Summary:`,
          report.verificationSummaryEn,
          ``,
          `Findings:`,
          ...report.findings.map((f) => `- ${f.checkNameEn}: [${f.outcome}] ${f.detailEn}`),
          ``,
          `Notice: ${dict.reports.nonGovNotice}`,
        ].join('\n');
      }

      const blob = new Blob([summaryText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${report.applicationCode}-verification-report-v${report.version}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setDownloadedNotice(true);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : dict.common.somethingWentWrong);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <Card variant="outlined">
        <CardContent sx={{ p: 3 }}>
          <Box sx={{ pb: 2, mb: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
            <BrandIdentity variant="document" />
          </Box>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2}
            sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', mb: 2.5 }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <VerifiedUserOutlinedIcon color="primary" />
              <Box>
                <Typography variant="h6" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont }}>
                  {report.applicationCode} · {dict.reports.versionLabel}{' '}
                  {toLocaleDigits(report.version, language)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {language === 'bn' ? report.applicantNameBn : report.applicantNameEn} ·{' '}
                  {dict.tracking.officeLabels[report.officeOrigin]} ·{' '}
                  {formatDateTime(report.issuedAt, language)}
                </Typography>
              </Box>
            </Stack>
            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
              <StatusChip status={report.status} />
              {canDownload && (
                <Button
                  variant="contained"
                  size="small"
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
              {language === 'bn'
                ? report.withdrawalNoticeBn ?? dict.reports.withdrawnNotice
                : report.withdrawalNoticeEn ?? dict.reports.withdrawnNotice}
            </Alert>
          )}

          <Typography variant="body1" sx={{ mb: 2.5 }}>
            {language === 'bn' ? report.verificationSummaryBn : report.verificationSummaryEn}
          </Typography>

          {report.findings.length > 0 && report.status === 'RELEASED' && (
            <>
              <Divider sx={{ mb: 2 }} />
              <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
                {dict.reports.findingsHeading}
              </Typography>
              <TableContainer>
                <Table size="small">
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
                          {language === 'bn' ? finding.checkNameBn : finding.checkNameEn}
                        </TableCell>
                        <TableCell>
                          <StatusChip status={finding.outcome === 'CONFIRMED' ? 'VERIFIED' : 'UPLOADED'} />
                        </TableCell>
                        <TableCell>
                          {language === 'bn' ? finding.detailBn : finding.detailEn}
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
