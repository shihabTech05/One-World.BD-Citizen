import React, { useMemo, useRef, useState } from 'react';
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
import { ApiClientError } from '../../api/client/httpClient';
import { citizenApi } from '../../api/endpoints/citizenApi';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import type { CitizenApplication, DocumentSlotCode, DocumentUploadPayload } from '../../api/contracts/types';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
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
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const [responseNote, setResponseNote] = useState('');
  const [noteError, setNoteError] = useState<string | undefined>(undefined);
  const [uploadingSlot, setUploadingSlot] = useState<DocumentSlotCode | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const appQuery = useQuery({
    queryKey: citizenQueryKeys.applicationDetail(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getApplicationDetail(accessToken, applicationId!, signal),
    enabled: Boolean(accessToken && applicationId),
  });

  const requestsQuery = useQuery({
    queryKey: citizenQueryKeys.caseRequests(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.listCaseRequests(accessToken, applicationId!, signal),
    enabled: Boolean(accessToken && applicationId),
  });

  const refQuery = useQuery({
    queryKey: citizenQueryKeys.referenceDatasets(queryScope, language, Boolean(accessToken)),
    queryFn: ({ signal }) => citizenApi.getReferenceDatasets(signal, language, accessToken),
    enabled: Boolean(accessToken),
  });

  const respondMutation = useMutation({
    mutationFn: () => {
      const app = appQuery.data!;
      const resolvedRequests =
        requestsQuery.data && requestsQuery.data.length > 0
          ? requestsQuery.data
          : app.evidenceRequests;
      const openReq = resolvedRequests.find((r) => r.status === 'OPEN');
      const requestVersion = openReq?.version ?? openReq?.revision;
      if (!openReq || !Number.isSafeInteger(requestVersion) || (requestVersion as number) < 1) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: dict.evidence.missingRequestVersion,
          operationId: 'A27',
          statusCode: 400,
        });
      }
      const replacementSlotDocuments = openReq.requiredSlots
        .map((slot) => app.documents.find((doc) => doc.slotCode === slot)?.documentId)
        .filter((id): id is string => Boolean(id));
      return citizenApi.respondToEvidenceRequest(
        accessToken,
        app.applicationId,
        openReq.requestId,
        responseNote,
        requestVersion!,
        createIdempotencyKey(`evd-${openReq.requestId}`),
        { replacementSlotDocuments }
      );
    },
    onSuccess: (updated) => {
      setConfirmOpen(false);
      queryClient.setQueryData(
        citizenQueryKeys.applicationDetail(queryScope, applicationId),
        updated
      );
      queryClient.invalidateQueries({
        queryKey: citizenQueryKeys.applicationDetail(queryScope, applicationId),
      });
      queryClient.invalidateQueries({
        queryKey: citizenQueryKeys.caseRequests(queryScope, applicationId),
      });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.applications(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.dashboardSummary(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.notifications(queryScope) });
      navigate(`/portal/applications/${updated.applicationId}`, { replace: true });
    },
    onError: (err) => {
      setConfirmOpen(false);
      reportClientDiagnostic('EvidenceResponsePage.respond', err);
      setErrorMsg(formatUserFacingApiError(err, dict));
    },
  });

  const uploadQueueRef = useRef<Promise<void>>(Promise.resolve());

  const handleUploadReplacement = (
    slotCode: DocumentSlotCode,
    fileMeta: DocumentUploadPayload
  ) => {
    const run = async () => {
      const latestApp =
        queryClient.getQueryData<CitizenApplication>(
          citizenQueryKeys.applicationDetail(queryScope, applicationId)
        ) ?? appQuery.data;
      if (!latestApp) return;
      setUploadingSlot(slotCode);
      setErrorMsg(null);
      try {
        const updated = await citizenApi.uploadDocument(
          accessToken,
          latestApp.applicationId,
          slotCode,
          fileMeta,
          latestApp.revision,
          createIdempotencyKey(`evd-doc-${slotCode}`)
        );
        queryClient.setQueryData(
          citizenQueryKeys.applicationDetail(queryScope, applicationId),
          updated
        );
      } catch (err) {
        reportClientDiagnostic('EvidenceResponsePage.uploadReplacement', err);
        setErrorMsg(formatUserFacingApiError(err, dict));
      } finally {
        setUploadingSlot(null);
      }
    };
    const next = uploadQueueRef.current.then(run, run);
    uploadQueueRef.current = next.catch(() => {});
    return next;
  };

  const dashboardHome =
    user?.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual';

  if (appQuery.isLoading || refQuery.isLoading) return <LoadingSkeleton rows={4} />;
  if (appQuery.error || !appQuery.data || !refQuery.data) {
    const errObj = appQuery.error ?? refQuery.error;
    return (
      <ErrorState
        message={errObj ? formatUserFacingApiError(errObj, dict) : dict.common.somethingWentWrong}
        onRetry={() => {
          appQuery.refetch();
          refQuery.refetch();
          requestsQuery.refetch();
        }}
      />
    );
  }

  const app = appQuery.data;
  const resolvedRequests =
    requestsQuery.data && requestsQuery.data.length > 0
      ? requestsQuery.data
      : app.evidenceRequests;
  const openRequest = resolvedRequests.find((r) => r.status === 'OPEN');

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

      {requestsQuery.error && (
        <Alert
          severity="warning"
          sx={{ mb: 2.5 }}
          action={
            <Button size="small" color="inherit" onClick={() => requestsQuery.refetch()}>
              {dict.common.retry}
            </Button>
          }
        >
          {formatUserFacingApiError(requestsQuery.error, dict)}
        </Alert>
      )}

      {errorMsg && (
        <Alert severity="error" sx={{ mb: 2.5 }} onClose={() => setErrorMsg(null)}>
          {errorMsg}
        </Alert>
      )}

      <Stack spacing={3}>
        <Card variant="outlined">
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', mb: 1.5 }}>
              <Typography variant="h6">{dict.evidence.officePrompt}</Typography>
              <Typography variant="body2" color="error.main" sx={{ fontWeight: 700 }}>
                {dict.evidence.dueBy}: {formatDateTime(openRequest.dueDate, language)}
              </Typography>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>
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
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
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
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <Stack spacing={2.5}>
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
              <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'flex-end' }}>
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
