import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Stack,
  Typography,
} from '@mui/material';
import { UploadFile as UploadFileIcon } from '@mui/icons-material';
import { VisibilityOutlined as VisibilityOutlinedIcon } from '@mui/icons-material';
import { DeleteOutlined as DeleteOutlineIcon } from '@mui/icons-material';
import { DescriptionOutlined as DescriptionOutlinedIcon } from '@mui/icons-material';
import { DownloadOutlined as DownloadOutlinedIcon } from '@mui/icons-material';
import type {
  ApplicationDocument,
  AuthorizedDocumentPreview,
  DocumentSlotCode,
  DocumentSlotDefinition,
  DocumentUploadPayload,
} from '../../api/contracts/types';
import {
  formatUserFacingApiError,
  isSafeRenderedDocumentBlobUrl,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import { useLocalization } from '../../localization/i18n';
import { validateFileForSlot } from '../../utilities/validation';
import { formatDateTime, formatFileSize, toLocaleDigits } from '../../utilities/format';
import { DESIGN_TOKENS } from '../tokens/tokens';
import { StatusChip } from './StatusChip';

export function DocumentPreviewDialog({
  document,
  authorizedPreview,
  loading = false,
  error,
  open,
  onClose,
}: {
  document: ApplicationDocument | null;
  authorizedPreview?: AuthorizedDocumentPreview | null;
  loading?: boolean;
  error?: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const { dict, language } = useLocalization();
  const previewUrl = authorizedPreview?.previewUrl;

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:') && typeof URL !== 'undefined') {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  if (!document) return null;

  const resolvedMime = (authorizedPreview?.mimeType ?? document.mimeType).toLowerCase();
  const resolvedName = authorizedPreview?.fileName ?? document.fileName;
  const safePreviewUrl =
    previewUrl && isSafeRenderedDocumentBlobUrl(previewUrl) ? previewUrl : null;
  const isImagePreview = Boolean(safePreviewUrl && resolvedMime.startsWith('image/'));
  const isPdfPreview = Boolean(safePreviewUrl && resolvedMime === 'application/pdf');
  const canDownload = Boolean(safePreviewUrl && authorizedPreview?.downloadAllowed !== false);

  const handleDownloadAuthorized = () => {
    if (!safePreviewUrl || typeof window === 'undefined' || typeof window.document === 'undefined') {
      return;
    }
    const link = window.document.createElement('a');
    link.href = safePreviewUrl;
    link.download = resolvedName;
    link.rel = 'noopener noreferrer';
    window.document.body.appendChild(link);
    link.click();
    window.document.body.removeChild(link);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>{dict.wizard.fm06.previewTitle}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Alert severity="info">{dict.wizard.fm06.previewProtectedNote}</Alert>
          {loading && <LinearProgress />}
          {error && <Alert severity="error">{error}</Alert>}

          {isImagePreview && safePreviewUrl && (
            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: DESIGN_TOKENS.colors.canvas,
                textAlign: 'center',
              }}
            >
              <Box
                component="img"
                src={safePreviewUrl}
                alt={resolvedName}
                sx={{
                  maxWidth: '100%',
                  maxHeight: 420,
                  objectFit: 'contain',
                  borderRadius: 1,
                  display: 'block',
                  mx: 'auto',
                }}
              />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.25 }}>
                {dict.wizard.fm06.previewRenderNotice}
              </Typography>
            </Box>
          )}

          {isPdfPreview && safePreviewUrl && (
            <Box
              sx={{
                p: 1.5,
                borderRadius: 2,
                border: '1px solid',
                borderColor: 'divider',
                backgroundColor: DESIGN_TOKENS.colors.canvas,
              }}
            >
              <Box
                component="object"
                data={safePreviewUrl}
                type="application/pdf"
                aria-label={resolvedName}
                sx={{
                  width: '100%',
                  height: 440,
                  border: 'none',
                  borderRadius: 1,
                  display: 'block',
                }}
              >
                <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>
                  {resolvedName}
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, textAlign: 'center' }}>
                {dict.wizard.fm06.previewRenderNotice}
              </Typography>
            </Box>
          )}

          <Box
            sx={{
              p: 2.5,
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
              backgroundColor: DESIGN_TOKENS.colors.canvas,
              textAlign: 'center',
            }}
          >
            {!isImagePreview && !isPdfPreview && (
              <DescriptionOutlinedIcon sx={{ fontSize: 44, color: 'primary.main', mb: 1 }} />
            )}
            <Typography variant="subtitle1">{resolvedName}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {authorizedPreview?.previewSummary ?? document.previewSummary ?? document.mimeType}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              {formatFileSize(document.fileSizeBytes, language)} · {dict.wizard.fm06.versionLabel}{' '}
              {toLocaleDigits(document.version, language)} · {document.uploadedAt ? formatDateTime(document.uploadedAt, language, true) : '—'}
            </Typography>
            {authorizedPreview?.grantExpiresAt && (
              <Typography variant="caption" color="primary.main" sx={{ display: 'block', mt: 0.75, fontWeight: 600 }}>
                {dict.wizard.fm06.previewGrantExpires}: {formatDateTime(authorizedPreview.grantExpiresAt, language, true)}
              </Typography>
            )}
            {!loading && !error && !safePreviewUrl && (
              <Alert severity="warning" sx={{ mt: 1.5, textAlign: 'left' }}>
                {dict.wizard.fm06.previewUnavailableNotice}
              </Alert>
            )}
          </Box>

          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="body2" color="text.secondary">
              {dict.common.status}
            </Typography>
            <StatusChip status={document.status} />
          </Stack>
          {document.rejectionReason && (
            <Alert severity="error">{document.rejectionReason}</Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        {canDownload && (
          <Button
            variant="outlined"
            startIcon={<DownloadOutlinedIcon />}
            onClick={handleDownloadAuthorized}
          >
            {dict.wizard.fm06.downloadAuthorizedBtn}
          </Button>
        )}
        <Button variant="contained" onClick={onClose}>
          {dict.common.close}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function DocumentUploader({
  slots,
  documents,
  readOnly = false,
  allowRemove = true,
  fieldErrors = {},
  uploadingSlot,
  onUpload,
  onRemove,
  onAuthorizePreview,
}: {
  slots: readonly DocumentSlotDefinition[];
  documents: readonly ApplicationDocument[];
  readOnly?: boolean;
  allowRemove?: boolean;
  fieldErrors?: Record<string, string>;
  uploadingSlot?: DocumentSlotCode | null;
  onUpload?: (slotCode: DocumentSlotCode, file: DocumentUploadPayload) => Promise<void>;
  onRemove?: (documentId: string) => Promise<void>;
  onAuthorizePreview?: (documentId: string) => Promise<AuthorizedDocumentPreview>;
}) {
  const { dict, language, t } = useLocalization();
  const [localErrorBySlot, setLocalErrorBySlot] = useState<Record<string, string>>({});
  const [previewDoc, setPreviewDoc] = useState<ApplicationDocument | null>(null);
  const [authorizedPreview, setAuthorizedPreview] = useState<AuthorizedDocumentPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewRequestSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      previewRequestSeqRef.current += 1;
    };
  }, []);

  const handleOpenPreview = async (doc: ApplicationDocument) => {
    const seq = ++previewRequestSeqRef.current;
    setPreviewDoc(doc);
    setAuthorizedPreview(null);
    setPreviewError(null);
    if (!onAuthorizePreview) return;
    setPreviewLoading(true);
    try {
      const grant = await onAuthorizePreview(doc.documentId);
      if (previewRequestSeqRef.current !== seq) {
        if (grant.previewUrl && grant.previewUrl.startsWith('blob:') && typeof URL !== 'undefined') {
          URL.revokeObjectURL(grant.previewUrl);
        }
        return;
      }
      setAuthorizedPreview(grant);
    } catch (err) {
      if (previewRequestSeqRef.current !== seq) return;
      reportClientDiagnostic('DocumentUploader.openPreview', err);
      setPreviewError(formatUserFacingApiError(err, dict));
    } finally {
      if (previewRequestSeqRef.current === seq) {
        setPreviewLoading(false);
      }
    }
  };

  const handleFileChange = async (
    slot: DocumentSlotDefinition,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !onUpload) return;

    const validationError = validateFileForSlot(file, slot);
    if (validationError) {
      setLocalErrorBySlot((prev) => ({ ...prev, [slot.slotCode]: t(validationError) }));
      return;
    }

    setLocalErrorBySlot((prev) => {
      const next = { ...prev };
      delete next[slot.slotCode];
      return next;
    });

    await onUpload(slot.slotCode, {
      fileName: file.name,
      mimeType: file.type,
      fileSizeBytes: file.size,
      file,
    });
  };

  return (
    <>
      <Stack spacing={2}>
        {slots.map((slot) => {
          const doc = documents.find((d) => d.slotCode === slot.slotCode);
          const isUploading = uploadingSlot === slot.slotCode;
          const isAnyUploading = Boolean(uploadingSlot);
          const slotError =
            localErrorBySlot[slot.slotCode] ??
            (fieldErrors[slot.slotCode] ? t(fieldErrors[slot.slotCode]) : undefined);
          const slotTitle = dict.wizard.fm06.slots[slot.slotCode];

          return (
            <Card
              key={slot.slotCode}
              variant="outlined"
              sx={{
                borderColor:
                  slotError || doc?.status === 'REJECTED_RESUBMIT_REQUIRED'
                    ? 'error.main'
                    : doc
                      ? DESIGN_TOKENS.colors.borderStrong
                      : 'divider',
                backgroundColor: doc
                  ? DESIGN_TOKENS.colors.surface
                  : DESIGN_TOKENS.colors.canvas,
              }}
            >
              <CardContent sx={{ p: { xs: 2.25, sm: 2.5 }, '&:last-child': { pb: { xs: 2.25, sm: 2.5 } } }}>
                <Stack
                  direction={{ xs: 'column', md: 'row' }}
                  spacing={2}
                  sx={{ alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between' }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                      <Typography variant="subtitle1" sx={{ fontSize: '1rem', fontWeight: 700 }}>
                        {slotTitle}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                        · {slot.required ? dict.common.required : dict.common.optional}
                      </Typography>
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
                      {dict.wizard.fm06.maxSizeHint} {toLocaleDigits(slot.maxSizeMb, language)} MB
                    </Typography>

                    {doc && (
                      <Typography variant="body2" sx={{ mt: 1, fontWeight: 600, color: 'text.primary' }}>
                        {doc.fileName}{' '}
                        <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
                          · {formatFileSize(doc.fileSizeBytes, language)} · v{toLocaleDigits(doc.version, language)}
                        </Box>
                      </Typography>
                    )}

                    {doc?.rejectionReason && (
                      <Alert severity="error" sx={{ mt: 1.25, py: 0.5 }}>
                        {doc.rejectionReason}
                      </Alert>
                    )}

                    {slotError && (
                      <Typography variant="body2" color="error.main" sx={{ display: 'block', mt: 0.75, fontWeight: 500 }}>
                        {slotError}
                      </Typography>
                    )}
                  </Box>

                  <Stack
                    direction="row"
                    spacing={1.25}
                    useFlexGap
                    sx={{ alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}
                  >
                    <StatusChip status={doc ? doc.status : 'MISSING'} />

                    {doc && (
                      <Button
                        variant="outlined"
                        startIcon={<VisibilityOutlinedIcon />}
                        onClick={() => handleOpenPreview(doc)}
                      >
                        {dict.common.preview}
                      </Button>
                    )}

                    {!readOnly && onUpload && (
                      <Button
                        component="label"
                        variant={doc ? 'outlined' : 'contained'}
                        startIcon={<UploadFileIcon />}
                        disabled={isAnyUploading}
                      >
                        {doc ? dict.common.replace : dict.wizard.fm06.uploadBtn}
                        <input
                          type="file"
                          hidden
                          disabled={isAnyUploading}
                          accept={slot.acceptedMimeTypes.join(',')}
                          onChange={(e) => handleFileChange(slot, e)}
                        />
                      </Button>
                    )}

                    {!readOnly && allowRemove && doc && onRemove && (
                      <Button
                        color="error"
                        variant="text"
                        startIcon={<DeleteOutlineIcon />}
                        disabled={isAnyUploading}
                        onClick={() => onRemove(doc.documentId)}
                      >
                        {dict.common.delete}
                      </Button>
                    )}
                  </Stack>
                </Stack>
                {isUploading && <LinearProgress sx={{ mt: 1.5 }} />}
              </CardContent>
            </Card>
          );
        })}
      </Stack>

      <DocumentPreviewDialog
        document={previewDoc}
        authorizedPreview={authorizedPreview}
        loading={previewLoading}
        error={previewError}
        open={Boolean(previewDoc)}
        onClose={() => {
          previewRequestSeqRef.current += 1;
          setPreviewDoc(null);
          setAuthorizedPreview(null);
          setPreviewError(null);
          setPreviewLoading(false);
        }}
      />
    </>
  );
}
