import React, { useEffect, useRef, useState } from 'react';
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
  const blobUrlsToRevokeRef = useRef<Set<string>>(new Set());
  const revokeTimersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const urls = blobUrlsToRevokeRef.current;
    const timers = revokeTimersRef.current;
    return () => {
      mountedRef.current = false;
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
      revokeTimersRef.current = [];
      for (const url of urls) {
        if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(url);
        }
      }
      urls.clear();
    };
  }, []);

  useEffect(() => {
    setDownloadedNotice(false);
    setDownloadError(null);
    if (report.status !== 'RELEASED') {
      for (const timer of revokeTimersRef.current) {
        window.clearTimeout(timer);
      }
      revokeTimersRef.current = [];
      for (const url of blobUrlsToRevokeRef.current) {
        if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(url);
        }
      }
      blobUrlsToRevokeRef.current.clear();
    }
  }, [report.reportId, report.status]);

  // Only allow authorized downloads for active RELEASED reports with a server authorization callback.
  const canDownload = report.status === 'RELEASED' && typeof onAuthorizeDownload === 'function';

  const handleDownload = async () => {
    if (!canDownload || downloading || !onAuthorizeDownload) return;
    setDownloadError(null);
    setDownloading(true);
    let createdBlobUrl: string | null = null;
    try {
      const authorized = await onAuthorizeDownload(report.reportId);
      const downloadFileName =
        authorized.fileName || `${report.applicationCode}-verification-report-v${report.version}.txt`;
      let targetUrl = authorized.downloadUrl;
      if (targetUrl && targetUrl.startsWith('blob:')) {
        blobUrlsToRevokeRef.current.add(targetUrl);
      }
      if (!targetUrl) {
        if (!authorized.contentText) {
          if (mountedRef.current) setDownloadError(dict.common.somethingWentWrong);
          return;
        }
        createdBlobUrl = URL.createObjectURL(
          new Blob([authorized.contentText], { type: authorized.mimeType || 'text/plain;charset=utf-8' })
        );
        blobUrlsToRevokeRef.current.add(createdBlobUrl);
        targetUrl = createdBlobUrl;
      }

      if (!mountedRef.current) {
        if (targetUrl.startsWith('blob:')) {
          URL.revokeObjectURL(targetUrl);
          blobUrlsToRevokeRef.current.delete(targetUrl);
        }
        return;
      }

      const link = document.createElement('a');
      link.href = targetUrl;
      link.download = downloadFileName;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDownloadedNotice(true);

      if (targetUrl.startsWith('blob:')) {
        const urlToRevoke = targetUrl;
        const timerId = window.setTimeout(() => {
          URL.revokeObjectURL(urlToRevoke);
          blobUrlsToRevokeRef.current.delete(urlToRevoke);
          revokeTimersRef.current = revokeTimersRef.current.filter((id) => id !== timerId);
        }, 1000);
        revokeTimersRef.current.push(timerId);
      }
    } catch (err) {
      reportClientDiagnostic('ReportViewer.handleDownload', err);
      if (mountedRef.current) {
        setDownloadError(formatUserFacingApiError(err, dict));
      }
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
        blobUrlsToRevokeRef.current.delete(createdBlobUrl);
      }
    } finally {
      if (mountedRef.current) {
        setDownloading(false);
      }
    }
  };

  return (
    <>
      <Card
        variant="outlined"
        sx={{
          borderRadius: '18px',
          borderColor: '#E4E9ED',
          bgcolor: '#FFFFFF',
          boxShadow: 'none',
        }}
      >
        <CardContent sx={{ p: { xs: 2, sm: 3.5 } }}>
          <Box
            sx={{
              display: { xs: 'none', sm: 'block' },
              pb: 1.75,
              mb: 2.25,
              borderBottom: '1px solid',
              borderColor: '#E4E9ED',
            }}
          >
            <BrandIdentity variant="document" />
          </Box>
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2}
            sx={{ alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', mb: 2.25 }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start', minWidth: 0 }}>
              <Box
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: '12px',
                  bgcolor: 'rgba(42, 95, 130, 0.08)',
                  color: 'primary.main',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  mt: 0.25,
                }}
              >
                <VerifiedUserOutlinedIcon fontSize="small" />
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="subtitle1"
                  sx={{
                    fontFamily: DESIGN_TOKENS.typography.monoFont,
                    fontWeight: 700,
                    wordBreak: 'break-word',
                    lineHeight: 1.3,
                  }}
                >
                  {report.applicationCode} · v{toLocaleDigits(report.version, language)}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, fontSize: '0.84rem' }}>
                  {selectDisplayName(language, report.applicantNameEn, report.applicantNameBn)} ·{' '}
                  {dict.tracking.officeLabels[report.officeOrigin]} ·{' '}
                  {formatDateTime(report.issuedAt, language)}
                </Typography>
                <Box sx={{ mt: 0.75, display: { xs: 'block', sm: 'none' } }}>
                  <StatusChip status={report.status} />
                </Box>
              </Box>
            </Stack>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.25}
              useFlexGap
              sx={{ alignItems: { xs: 'stretch', sm: 'center' }, flexShrink: 0 }}
            >
              <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                <StatusChip status={report.status} />
              </Box>
              {canDownload && (
                <Button
                  variant="contained"
                  disabled={downloading}
                  startIcon={<DownloadOutlinedIcon />}
                  onClick={handleDownload}
                  sx={{
                    minHeight: 44,
                    px: 2.25,
                    borderRadius: '12px',
                    width: { xs: '100%', sm: 'auto' },
                    whiteSpace: 'nowrap',
                  }}
                >
                  {dict.common.download}
                </Button>
              )}
            </Stack>
          </Stack>

          {downloadError && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: '12px' }} onClose={() => setDownloadError(null)}>
              {downloadError}
            </Alert>
          )}

          {report.status === 'SUPERSEDED' && (
            <Alert severity="info" sx={{ mb: 2, borderRadius: '12px' }}>
              {dict.reports.supersededNotice}
            </Alert>
          )}
          {(report.status === 'WITHDRAWN' || report.status === 'REVOKED') && (
            <Alert severity="error" sx={{ mb: 2, borderRadius: '12px' }}>
              {selectLocalizedText(language, {
                en: report.withdrawalNoticeEn ?? dict.reports.withdrawnNotice,
                bn: report.withdrawalNoticeBn ?? dict.reports.withdrawnNotice,
                sr: report.withdrawalNoticeSr ?? dict.reports.withdrawnNotice,
              })}
            </Alert>
          )}

          {isSerbianMissingBackendTranslation(language, report.verificationSummarySr) && (
            <Alert severity="info" sx={{ mb: 2, borderRadius: '12px' }}>
              {dict.common.backendContentEnglishNotice}
            </Alert>
          )}

          <Typography variant="body1" sx={{ mb: 2.5, lineHeight: 1.6, color: 'text.primary' }}>
            {selectLocalizedText(language, {
              en: report.verificationSummaryEn,
              bn: report.verificationSummaryBn,
              sr: report.verificationSummarySr,
            })}
          </Typography>

          {report.findings.length > 0 && report.status === 'RELEASED' && (
            <>
              <Divider sx={{ mb: 2, borderColor: '#E4E9ED' }} />
              <Typography variant="subtitle1" sx={{ mb: 1.5, fontWeight: 700 }}>
                {dict.reports.findingsHeading}
              </Typography>

              {/* Mobile stacked hairline rows */}
              <Stack
                divider={<Divider sx={{ borderColor: '#EDF1F4' }} />}
                sx={{ display: { xs: 'flex', sm: 'none' } }}
              >
                {report.findings.map((finding) => (
                  <Box key={finding.checkNameEn} sx={{ py: 1.5 }}>
                    <Stack
                      direction="row"
                      spacing={1}
                      sx={{ alignItems: 'flex-start', justifyContent: 'space-between', mb: 0.5 }}
                    >
                      <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 0 }}>
                        {selectLocalizedText(language, {
                          en: finding.checkNameEn,
                          bn: finding.checkNameBn,
                          sr: finding.checkNameSr,
                        })}
                      </Typography>
                      <Box sx={{ flexShrink: 0 }}>
                        <StatusChip status={finding.outcome === 'CONFIRMED' ? 'VERIFIED' : 'UPLOADED'} />
                      </Box>
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.84rem', lineHeight: 1.5 }}>
                      {selectLocalizedText(language, {
                        en: finding.detailEn,
                        bn: finding.detailBn,
                        sr: finding.detailSr,
                      })}
                    </Typography>
                  </Box>
                ))}
              </Stack>

              {/* Desktop clean table */}
              <TableContainer sx={{ display: { xs: 'none', sm: 'block' }, overflowX: 'auto' }}>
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

          <Alert severity="warning" sx={{ mt: 2.5, borderRadius: '12px' }}>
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
