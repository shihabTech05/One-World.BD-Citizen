import React, { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Stack,
  Typography,
} from '@mui/material';
import { SendOutlined as SendOutlinedIcon } from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import type { DocumentSlotCode, DocumentUploadPayload } from '../../api/contracts/types';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { createIdempotencyKey, formatDateTime } from '../../utilities/format';
import {
  isSerbianMissingBackendTranslation,
  selectLocalizedText,
} from '../../utilities/localizeRecord';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { DocumentUploader } from '../../design-system/components/DocumentUploader';
import { CitizenTextField } from '../../design-system/components/FormControls';
import { ConfirmDialog } from '../../design-system/components/ConfirmDialog';
import { StatusChip } from '../../design-system/components/StatusChip';

export function EvidenceResponsePage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const { user, accessToken } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [responseNote, setResponseNote] = useState('');
  const [noteError, setNoteError] = useState<string | undefined>(undefined);
  const [uploadingSlot, setUploadingSlot] = useState<DocumentSlotCode | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const appQuery = useQuery({
    queryKey: ['application-detail', applicationId],
    queryFn: ({ signal }) => citizenApi.getApplicationDetail(accessToken, applicationId!, signal),
    enabled: Boolean(accessToken && applicationId),
  });

  const refQuery = useQuery({
    queryKey: ['reference-datasets', language, user?.userId],
    queryFn: ({ signal }) => citizenApi.getReferenceDatasets(signal, language, accessToken),
    enabled: Boolean(accessToken),
  });

  const respondMutation = useMutation({
    mutationFn: () => {
      const app = appQuery.data!;
      const openReq = app.evidenceRequests.find((r) => r.status === 'OPEN')!;
      return citizenApi.respondToEvidenceRequest(
        accessToken,
        app.applicationId,
        openReq.requestId,
        responseNote,
        app.revision,
        createIdempotencyKey(`evd-${openReq.requestId}`)
      );
    },
    onSuccess: (updated) => {
      setConfirmOpen(false);
      queryClient.setQueryData(['application-detail', applicationId], updated);
      queryClient.invalidateQueries({ queryKey: ['applications'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      navigate(`/portal/applications/${updated.applicationId}`, { replace: true });
    },
    onError: (err) => {
      setConfirmOpen(false);
      reportClientDiagnostic('EvidenceResponsePage.respond', err);
      setErrorMsg(formatUserFacingApiError(err, dict));
    },
  });

  const handleUploadReplacement = async (
    slotCode: DocumentSlotCode,
    fileMeta: DocumentUploadPayload
  ) => {
    const app = appQuery.data;
    if (!app) return;
    setUploadingSlot(slotCode);
    setErrorMsg(null);
    try {
      const updated = await citizenApi.uploadDocument(
        accessToken,
        app.applicationId,
        slotCode,
        fileMeta,
        app.revision,
        createIdempotencyKey(`evd-doc-${slotCode}`)
      );
      queryClient.setQueryData(['application-detail', applicationId], updated);
    } catch (err) {
      reportClientDiagnostic('EvidenceResponsePage.uploadReplacement', err);
      setErrorMsg(formatUserFacingApiError(err, dict));
    } finally {
      setUploadingSlot(null);
    }
  };

  const dashboardHome =
    user?.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual';

  if (appQuery.isLoading || refQuery.isLoading) return <LoadingSkeleton rows={4} />;
  if (appQuery.error || !appQuery.data || !refQuery.data) {
    const errObj = appQuery.error ?? refQuery.error;
    return (
      <ErrorState
        message={errObj ? formatUserFacingApiError(errObj, dict) : dict.common.somethingWentWrong}
        onRetry={() => appQuery.refetch()}
      />
    );
  }

  const app = appQuery.data;
  const openRequest = app.evidenceRequests.find((r) => r.status === 'OPEN');

  if (!openRequest) {
    return (
      <Box>
        <PageHeader
          title={dict.evidence.title}
          breadcrumbs={[
            { label: dict.nav.portal, to: dashboardHome },
            { label: app.applicationCode, to: `/portal/applications/${app.applicationId}` },
            { label: dict.tracking.respondEvidence },
          ]}
        />
        <Alert severity="info">{dict.evidence.noOpenRequest}</Alert>
      </Box>
    );
  }

  const requiredSlots = refQuery.data.documentSlots.filter((s) =>
    openRequest.requiredSlots.includes(s.slotCode)
  );

  return (
    <Box>
      <PageHeader
        title={dict.evidence.title}
        subtitle={dict.evidence.subtitle}
        breadcrumbs={[
          { label: dict.nav.portal, to: dashboardHome },
          { label: app.applicationCode, to: `/portal/applications/${app.applicationId}` },
          { label: dict.tracking.respondEvidence },
        ]}
        actions={<StatusChip status={openRequest.status} />}
      />

      {errorMsg && (
        <Alert severity="error" sx={{ mb: 2.5 }} onClose={() => setErrorMsg(null)}>
          {errorMsg}
        </Alert>
      )}

      <Stack spacing={3}>
        <Card variant="outlined">
          <CardContent sx={{ p: 3 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: "space-between",  mb: 1.5 }}>
              <Typography variant="h6">{dict.evidence.officePrompt}</Typography>
              <Typography variant="caption" color="error.main" sx={{ fontWeight: 700 }}>
                {dict.evidence.dueBy}: {formatDateTime(openRequest.dueDate, language)}
              </Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              {dict.tracking.officeLabels[openRequest.office]} · {formatDateTime(openRequest.createdAt, language)}
            </Typography>
            {isSerbianMissingBackendTranslation(language, openRequest.reasonSr) && (
              <Alert severity="info" sx={{ mb: 1.5 }}>
                {dict.common.backendContentEnglishNotice}
              </Alert>
            )}
            <Typography variant="body1">
              {selectLocalizedText(language, {
                en: openRequest.reasonEn,
                bn: openRequest.reasonBn,
                sr: openRequest.reasonSr,
              })}
            </Typography>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>
              {dict.evidence.requiredSlotsHeading}
            </Typography>
            <DocumentUploader
              slots={requiredSlots}
              documents={app.documents}
              allowRemove={false}
              uploadingSlot={uploadingSlot}
              onUpload={handleUploadReplacement}
              onAuthorizePreview={(docId) =>
                citizenApi.getAuthorizedDocumentPreview(accessToken, app.applicationId, docId)
              }
            />
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardContent sx={{ p: 3 }}>
            <Stack spacing={2.25}>
              <CitizenTextField
                id="evidence-response-note"
                label={dict.evidence.responseNoteLabel}
                placeholder={dict.evidence.responseNotePlaceholder}
                multiline
                minRows={3}
                required
                value={responseNote}
                errorText={noteError}
                onValueChange={(nextValue) => {
                  setResponseNote(nextValue);
                  if (noteError) setNoteError(undefined);
                }}
              />
              <Stack direction="row" spacing={1.5} sx={{ justifyContent: "flex-end" }}>
                <Button
                  variant="outlined"
                  onClick={() => navigate(`/portal/applications/${app.applicationId}`)}
                >
                  {dict.common.cancel}
                </Button>
                <Button
                  variant="contained"
                  endIcon={<SendOutlinedIcon />}
                  disabled={respondMutation.isPending}
                  onClick={() => {
                    if (responseNote.trim().length < 3) {
                      setNoteError(dict.validation.requiredMin3);
                      return;
                    }
                    setNoteError(undefined);
                    setConfirmOpen(true);
                  }}
                >
                  {dict.evidence.submitResponseBtn}
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </Stack>

      <ConfirmDialog
        open={confirmOpen}
        title={dict.evidence.confirmTitle}
        description={dict.evidence.confirmBody}
        confirmLabel={dict.evidence.submitResponseBtn}
        loading={respondMutation.isPending}
        onConfirm={() => respondMutation.mutate()}
        onClose={() => setConfirmOpen(false)}
      />
    </Box>
  );
}
