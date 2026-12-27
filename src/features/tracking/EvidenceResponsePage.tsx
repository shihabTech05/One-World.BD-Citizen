import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Stack,
  Typography,
} from '@mui/material';
import {
  ArrowBackOutlined as ArrowBackOutlinedIcon,
  SendOutlined as SendOutlinedIcon,
} from '@mui/icons-material';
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
import { createIdempotencyKey, formatDateTime, toLocaleDigits } from '../../utilities/format';
import {
  isSerbianMissingBackendTranslation,
  selectLocalizedText,
} from '../../utilities/localizeRecord';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { CitizenTextField } from '../../design-system/components/FormControls';
import { ConfirmDialog } from '../../design-system/components/ConfirmDialog';
import { StatusChip } from '../../design-system/components/StatusChip';
import {
  buildEvidenceRetrySignature,
  resolvePinnedOpenRequest,
  resolveStableEvidenceIdempotencyKey,
  type EvidenceRetryState,
} from './evidenceSubmissionState';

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
  const [pinnedRequestId, setPinnedRequestId] = useState<string | null>(null);
  const [pinnedRequestVersion, setPinnedRequestVersion] = useState<number | null>(null);

  const retryStateRef = useRef<EvidenceRetryState | null>(null);
  const scopeKey = `${queryScope.actorId}:${queryScope.sessionGeneration}:${queryScope.accountType}:${applicationId ?? ''}`;
  const prevScopeKeyRef = useRef(scopeKey);

  useEffect(() => {
    if (prevScopeKeyRef.current !== scopeKey) {
      prevScopeKeyRef.current = scopeKey;
      setResponseNote('');
      setNoteError(undefined);
      setResponseAttachment(null);
      setErrorMsg(null);
      setIsConflictError(false);
      setConfirmOpen(false);
      setPinnedRequestId(null);
      setPinnedRequestVersion(null);
      retryStateRef.current = null;
    }
  }, [scopeKey]);

  const appQuery = useQuery({
    queryKey: [...citizenQueryKeys.applicationDetail(queryScope, applicationId), language],
    queryFn: ({ signal }) => citizenApi.getApplicationDetail(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(accessToken && applicationId),
  });

  const requestsQuery = useQuery({
    queryKey: [...citizenQueryKeys.caseRequests(queryScope, applicationId), language],
    queryFn: ({ signal }) => citizenApi.listCaseRequests(accessToken, applicationId!, signal, { locale: language }),
    enabled: Boolean(accessToken && applicationId),
  });

  const app = appQuery.data;
  const resolvedRequests =
    requestsQuery.data !== undefined
      ? requestsQuery.data
      : requestsQuery.isError
        ? []
        : (app?.evidenceRequests ?? []);
  const pinnedResolution = resolvePinnedOpenRequest(
    resolvedRequests,
    pinnedRequestId,
    pinnedRequestVersion
  );
  const openRequest =
    pinnedResolution.status === 'MATCHED' ? pinnedResolution.request : undefined;

  // Pin the active open request once loaded so subsequent background refetches
  // never silently retarget the user's draft note or attachment to a different request.
  useEffect(() => {
    if (!pinnedRequestId && openRequest) {
      setPinnedRequestId(openRequest.requestId);
      const initialVer = openRequest.version ?? openRequest.revision;
      setPinnedRequestVersion(
        typeof initialVer === 'number' && Number.isSafeInteger(initialVer) ? initialVer : null
      );
    }
  }, [pinnedRequestId, openRequest]);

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
      if (!app.allowedActions.includes('RESPOND_EVIDENCE')) {
        throw new ApiClientError({
          code: 'FORBIDDEN',
          message: dict.evidence.unavailableNotice,
          operationId: 'A27',
          statusCode: 403,
        });
      }
      if (requestsQuery.isError || requestsQuery.data === undefined) {
        throw new ApiClientError({
          code: 'CONFLICT_REVISION',
          message: dict.evidence.noOpenRequest,
          operationId: 'A27',
          statusCode: 409,
        });
      }
      const latestRequests = requestsQuery.data;
      const resolved = resolvePinnedOpenRequest(
        latestRequests,
        pinnedRequestId,
        pinnedRequestVersion
      );
      if (resolved.status === 'MISSING_OR_CLOSED') {
        throw new ApiClientError({
          code: 'CONFLICT_REVISION',
          message: dict.evidence.noOpenRequest,
          operationId: 'A27',
          statusCode: 409,
        });
      }
      const latestVersionForCheck = resolved.request.version ?? resolved.request.revision;
      if (
        resolved.status === 'VERSION_CHANGED' &&
        (!responseAttachment || responseAttachment.parentVersion !== latestVersionForCheck)
      ) {
        throw new ApiClientError({
          code: 'CONFLICT_REVISION',
          message: dict.evidence.missingRequestVersion,
          operationId: 'A27',
          statusCode: 409,
        });
      }
      const openReq = resolved.request;
      if (isRequestExpired(openReq.dueDate)) {
        throw new ApiClientError({
          code: 'VALIDATION_ERROR',
          message: dict.evidence.expiredNotice,
          operationId: 'A27',
          statusCode: 400,
        });
      }
      const requestVersion = openReq.version ?? openReq.revision;
      if (!Number.isSafeInteger(requestVersion) || (requestVersion as number) < 1) {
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
      const signature = buildEvidenceRetrySignature({
        applicationId: app.applicationId,
        requestId: openReq.requestId,
        expectedVersion: responseVersion,
        attachmentFileId: responseAttachment?.fileId,
        responseNote,
      });
      const retryEntry = resolveStableEvidenceIdempotencyKey(
        retryStateRef.current,
        signature,
        () => createIdempotencyKey(`evd-${openReq.requestId}`)
      );
      retryStateRef.current = retryEntry;

      return citizenApi.respondToEvidenceRequest(
        accessToken,
        app.applicationId,
        openReq.requestId,
        responseNote,
        responseVersion,
        retryEntry.key,
        {
          ...(responseAttachment ? { responseDocument: responseAttachment } : {}),
        }
      );
    },
    onSuccess: (updated) => {
      retryStateRef.current = null;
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
      if (conflict) {
        retryStateRef.current = null;
      }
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
      setPinnedRequestId(latestRequest.requestId);
      setPinnedRequestVersion(attachment.parentVersion);
      retryStateRef.current = null;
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
    const message =
      pinnedResolution.status === 'VERSION_CHANGED'
        ? dict.evidence.missingRequestVersion
        : !openRequest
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
        <Stack direction="row" spacing={1.25} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            onClick={() => navigate(`/portal/applications/${app.applicationId}`)}
          >
            {dict.common.back}
          </Button>
          {pinnedResolution.status === 'VERSION_CHANGED' && (
            <Button
              variant="contained"
              onClick={() => {
                setPinnedRequestVersion(null);
                retryStateRef.current = null;
                setErrorMsg(null);
                setIsConflictError(false);
                void appQuery.refetch();
                void requestsQuery.refetch();
              }}
            >
              {dict.common.refresh}
            </Button>
          )}
        </Stack>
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
      <Box sx={{ mb: 1.75 }}>
        <Button
          size="small"
          variant="outlined"
          startIcon={<ArrowBackOutlinedIcon sx={{ fontSize: 17 }} />}
          onClick={() => navigate(`/portal/applications/${app.applicationId}`)}
          sx={{
            px: 1.75,
            minHeight: 44,
            borderRadius: '10px',
            backgroundColor: '#FFFFFF',
            borderColor: '#D6E0E2',
            color: '#14222B',
            fontWeight: 600,
            '&:hover': { backgroundColor: '#F4F8FA', borderColor: '#B5C8CF' },
          }}
        >
          {dict.common.back}
        </Button>
      </Box>
      <PageHeader
        compact
        title={dict.evidence.title}
        subtitle={app.applicationCode}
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
                  setPinnedRequestVersion(null);
                  retryStateRef.current = null;
                  void appQuery.refetch();
                  void requestsQuery.refetch();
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
                      : `${dict.evidence.characterCount}: ${toLocaleDigits(noteCharCount, language)} / ${toLocaleDigits(MAX_RESPONSE_NOTE_CHARS, language)}`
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
                    {dict.evidence.characterCount}: {toLocaleDigits(noteCharCount, language)} / {toLocaleDigits(MAX_RESPONSE_NOTE_CHARS, language)}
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
