import React, { useMemo, useState } from 'react';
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
import type { RequestResponseUploadAttachment } from '../../api/contracts/types';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { createIdempotencyKey, formatDateTime } from '../../utilities/format';
import {
  isSerbianMissingBackendTranslation,
  selectLocalizedText,
} from '../../utilities/localizeRecord';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { CitizenTextField } from '../../design-system/components/FormControls';
import { ConfirmDialog } from '../../design-system/components/ConfirmDialog';
import { StatusChip } from '../../design-system/components/StatusChip';

const MAX_RESPONSE_NOTE_CHARS = 2000;
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MiB
const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const ALLOWED_EXTENSIONS = /\.(pdf|jpe?g|png)$/i;

function isRequestExpired(dueDateIso: string | undefined): boolean {
  if (!dueDateIso) return false;
  const ms = Date.parse(dueDateIso);
  return Number.isFinite(ms) && ms < Date.now();
}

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
  const [uploadingFile, setUploadingFile] = useState(false);
  const [responseAttachment, setResponseAttachment] = useState<RequestResponseUploadAttachment | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isConflictError, setIsConflictError] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const appQuery = useQuery({
    queryKey: citizenQueryKeys.applicationDetail(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getApplicationDetail(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(accessToken && applicationId),
  });

  const requestsQuery = useQuery({
    queryKey: citizenQueryKeys.caseRequests(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.listCaseRequests(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(accessToken && applicationId),
  });

  const app = appQuery.data;
  const resolvedRequests = requestsQuery.data ?? app?.evidenceRequests ?? [];
  const openRequest = resolvedRequests.find((r) => r.status === 'OPEN');

  const respondMutation = useMutation({
    mutationFn: () => {
      if (!app) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: dict.common.somethingWentWrong,
          operationId: 'A27',
          statusCode: 400,
        });
      }
      const latestRequests = requestsQuery.data ?? app.evidenceRequests;
      const openReq = latestRequests.find((r) => r.status === 'OPEN');
      const requestVersion = openReq?.version ?? openReq?.revision;
      if (!openReq || !Number.isSafeInteger(requestVersion) || (requestVersion as number) < 1) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: dict.evidence.missingRequestVersion,
          operationId: 'A27',
          statusCode: 400,
        });
      }
      const responseAttachmentMatchesRequest =
        responseAttachment?.parentType === 'REQUEST_RESPONSE' &&
        responseAttachment.parentId === openReq.requestId &&
        responseAttachment.fieldId === 'F-0474';
      if (
        ((openReq.responseDocumentRequired ?? openReq.requiredSlots.length > 0) && !responseAttachment) ||
        (responseAttachment !== null && !responseAttachmentMatchesRequest)
      ) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: dict.evidence.responseFileRequired,
          operationId: 'A27',
          statusCode: 400,
          fieldErrors: { 'F-0474': 'validation.documentRequired' },
        });
      }
      const responseVersion = responseAttachment?.parentVersion ?? (requestVersion as number);
      return citizenApi.respondToEvidenceRequest(
        accessToken,
        app.applicationId,
        openReq.requestId,
        responseNote,
        responseVersion,
        createIdempotencyKey(`evd-${openReq.requestId}`),
        {
          ...(responseAttachment ? { responseDocument: responseAttachment } : {}),
        }
      );
    },
    onSuccess: (updated) => {
      setConfirmOpen(false);
      setIsConflictError(false);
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
      const conflict = err instanceof ApiClientError && err.shape.statusCode === 409;
      setIsConflictError(conflict);
      setErrorMsg(formatUserFacingApiError(err, dict));
    },
  });

  const handleResponseFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;

    if (file.size <= 0) {
      setErrorMsg(dict.validation.emptyFile);
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setErrorMsg(dict.validation.fileTooLarge);
      return;
    }
    const validType =
      (file.type && ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) ||
      ALLOWED_EXTENSIONS.test(file.name);
    if (!validType) {
      setErrorMsg(dict.validation.invalidFileType);
      return;
    }

    const latestRequest = resolvedRequests.find((request) => request.requestId === openRequest?.requestId);
    const currentVersion = latestRequest?.version ?? latestRequest?.revision;
    const existingAttachmentForRequest =
      latestRequest && responseAttachment?.parentId === latestRequest.requestId
        ? responseAttachment
        : null;
    const expectedVersion = existingAttachmentForRequest?.parentVersion ?? currentVersion;
    if (!latestRequest || !Number.isSafeInteger(expectedVersion) || (expectedVersion as number) < 1) {
      setErrorMsg(dict.evidence.missingRequestVersion);
      return;
    }

    setUploadingFile(true);
    setErrorMsg(null);
    setIsConflictError(false);
    try {
      const attachment = await citizenApi.uploadEvidenceResponseDocument(
        accessToken,
        latestRequest.requestId,
        expectedVersion as number,
        file
      );
      setResponseAttachment(attachment);
      await requestsQuery.refetch();
    } catch (err) {
      reportClientDiagnostic('EvidenceResponsePage.uploadRequestScopedEvidence', err);
      const conflict = err instanceof ApiClientError && err.shape.statusCode === 409;
      setIsConflictError(conflict);
      setErrorMsg(formatUserFacingApiError(err, dict));
    } finally {
      setUploadingFile(false);
    }
  };

  if (appQuery.isLoading || requestsQuery.isLoading) return <LoadingSkeleton rows={4} />;
  if (appQuery.error || !app) {
    const errObj = appQuery.error;
    return (
      <ErrorState
        message={errObj ? formatUserFacingApiError(errObj, dict) : dict.common.somethingWentWrong}
        onRetry={() => {
          appQuery.refetch();
          requestsQuery.refetch();
        }}
      />
    );
  }

  const hasValidVersion = Boolean(
    openRequest &&
      Number.isSafeInteger(openRequest.version ?? openRequest.revision) &&
      ((openRequest.version ?? openRequest.revision) as number) >= 1
  );
  const expired = openRequest ? isRequestExpired(openRequest.dueDate) : false;
  const permittedByServer = app.allowedActions.includes('RESPOND_EVIDENCE');

  if (!openRequest || !permittedByServer || !hasValidVersion || expired) {
    const message = !openRequest
      ? dict.evidence.noOpenRequest
      : expired
        ? dict.evidence.expiredNotice
        : !hasValidVersion
          ? dict.evidence.missingRequestVersion
          : dict.evidence.unavailableNotice;

    return (
      <Box>
        <PageHeader
          title={dict.evidence.title}
          breadcrumbs={[
            { label: dict.nav.portal, to: '/portal/individual' },
            { label: app.applicationCode, to: `/portal/applications/${app.applicationId}` },
            { label: dict.tracking.respondEvidence },
          ]}
        />
        <Alert severity="info" sx={{ mb: 2.5 }}>
          {message}
        </Alert>
        <Button
          variant="outlined"
          onClick={() => navigate(`/portal/applications/${app.applicationId}`)}
        >
          {dict.common.back}
        </Button>
      </Box>
    );
  }

  const requiresDocument = openRequest.responseDocumentRequired ?? openRequest.requiredSlots.length > 0;
  const hasVerifiedAttachment = Boolean(
    responseAttachment &&
      responseAttachment.parentType === 'REQUEST_RESPONSE' &&
      responseAttachment.parentId === openRequest.requestId &&
      responseAttachment.fieldId === 'F-0474'
  );
  const noteCharCount = Array.from(responseNote.trim()).length;

  const handleValidateAndOpenConfirm = () => {
    if (respondMutation.isPending || uploadingFile) return;

    if (requiresDocument && !hasVerifiedAttachment) {
      setErrorMsg(dict.evidence.responseFileRequired);
      return;
    }

    if (noteCharCount > MAX_RESPONSE_NOTE_CHARS) {
      setNoteError(dict.validation.maxLength);
      return;
    }

    // Allow empty/optional note when a verified document is attached for document-only requests.
    if (!hasVerifiedAttachment && noteCharCount < 3) {
      setNoteError(dict.validation.requiredMin3);
      return;
    }

    setNoteError(undefined);
    setErrorMsg(null);
    setConfirmOpen(true);
  };

  return (
    <Box>
      <PageHeader
        title={dict.evidence.title}
        subtitle={dict.evidence.subtitle}
        breadcrumbs={[
          { label: dict.nav.portal, to: '/portal/individual' },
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
        <Alert
          severity="error"
          sx={{ mb: 2.5 }}
          onClose={() => {
            setErrorMsg(null);
            setIsConflictError(false);
          }}
          action={
            isConflictError ? (
              <Button
                color="inherit"
                size="small"
                onClick={() => {
                  setIsConflictError(false);
                  setErrorMsg(null);
                  appQuery.refetch();
                  requestsQuery.refetch();
                }}
              >
                {dict.common.refresh}
              </Button>
            ) : undefined
          }
        >
          {errorMsg}
        </Alert>
      )}

      <Stack spacing={3}>
        <Card variant="outlined">
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1}
              sx={{ justifyContent: 'space-between', mb: 1.5 }}
            >
              <Typography variant="h6">{dict.evidence.officePrompt}</Typography>
              {openRequest.dueDate && (
                <Typography variant="body2" color="error.main" sx={{ fontWeight: 700 }}>
                  {dict.evidence.dueBy}: {formatDateTime(openRequest.dueDate, language)}
                </Typography>
              )}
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
            <Stack spacing={1.5}>
              <Typography variant="h6">{dict.evidence.requiredSlotsHeading}</Typography>
              <Typography variant="body2" color="text.secondary">
                {dict.evidence.attachRequestDocument} {dict.evidence.fileLimitNotice}
              </Typography>
              {responseAttachment && (
                <Alert severity="success">
                  {responseAttachment.filename} · {responseAttachment.mimeType}
                </Alert>
              )}
              <Button
                component="label"
                variant="outlined"
                disabled={uploadingFile || respondMutation.isPending}
                sx={{ alignSelf: 'flex-start' }}
              >
                {uploadingFile ? dict.common.loading : dict.wizard.fm06.uploadBtn}
                <input
                  hidden
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  onChange={handleResponseFileChange}
                />
              </Button>
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <Stack spacing={2.5}>
              <Box>
                <CitizenTextField
                  id="evidence-response-note"
                  label={dict.evidence.responseNoteLabel}
                  placeholder={dict.evidence.responseNotePlaceholder}
                  helperText={
                    requiresDocument
                      ? dict.evidence.documentOnlyHint
                      : `${dict.evidence.characterCount}: ${noteCharCount} / ${MAX_RESPONSE_NOTE_CHARS}`
                  }
                  multiline
                  minRows={3}
                  required={!requiresDocument && !hasVerifiedAttachment}
                  value={responseNote}
                  errorText={noteError}
                  onValueChange={(nextValue) => {
                    setResponseNote(nextValue);
                    if (noteError) setNoteError(undefined);
                  }}
                />
                {requiresDocument && (
                  <Typography
                    variant="caption"
                    color={noteCharCount > MAX_RESPONSE_NOTE_CHARS ? 'error.main' : 'text.secondary'}
                    sx={{ display: 'block', mt: 0.75 }}
                  >
                    {dict.evidence.characterCount}: {noteCharCount} / {MAX_RESPONSE_NOTE_CHARS}
                  </Typography>
                )}
              </Box>
              <Stack
                direction={{ xs: 'column-reverse', sm: 'row' }}
                spacing={1.5}
                sx={{ justifyContent: 'flex-end' }}
              >
                <Button
                  variant="outlined"
                  disabled={respondMutation.isPending}
                  onClick={() => navigate(`/portal/applications/${app.applicationId}`)}
                >
                  {dict.common.cancel}
                </Button>
                <Button
                  variant="contained"
                  endIcon={<SendOutlinedIcon />}
                  disabled={respondMutation.isPending || uploadingFile}
                  onClick={handleValidateAndOpenConfirm}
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
