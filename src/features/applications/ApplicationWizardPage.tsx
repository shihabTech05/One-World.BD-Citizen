import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Snackbar,
  Stack,
  Typography,
} from '@mui/material';
import { SaveOutlined as SaveOutlinedIcon } from '@mui/icons-material';
import { ArrowBack as ArrowBackIcon } from '@mui/icons-material';
import { ArrowForward as ArrowForwardIcon } from '@mui/icons-material';
import { SendOutlined as SendOutlinedIcon } from '@mui/icons-material';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { ApiClientError } from '../../api/client/httpClient';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import { appConfig } from '../../app/configuration/env';
import { resolvePublishedNoticeVersion } from '../../api/contracts/canonicalFieldMapper';
import {
  CONSENT_NOTICE_VERSION,
  type ApplicationFormData,
  type CitizenApplication,
  type DocumentSlotCode,
  type DocumentUploadPayload,
  type DraftFormSectionId,
} from '../../api/contracts/types';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import {
  createEmptyApplicationForm,
  validateFM02,
  validateFM03,
  validateFM04,
  validateFM05,
  validateFM06Documents,
  validateFullApplication,
} from '../../utilities/validation';
import { createIdempotencyKey, toLocaleDigits } from '../../utilities/format';
import { selectDisplayName, selectLocalizedText } from '../../utilities/localizeRecord';
import { ErrorState, LoadingSkeleton, PageHeader, SectionHeader } from '../../design-system/components/FeedbackStates';
import { ConfirmDialog } from '../../design-system/components/ConfirmDialog';
import { DocumentUploader } from '../../design-system/components/DocumentUploader';
import { CitizenTextField } from '../../design-system/components/FormControls';
import { StatusChip } from '../../design-system/components/StatusChip';
import { WizardStepRail } from '../../design-system/components/WizardStepRail';
import { FM02PersonalStep } from './wizard/FM02PersonalStep';
import { FM03PassportStep } from './wizard/FM03PassportStep';
import { FM04ContactAddressStep } from './wizard/FM04ContactAddressStep';
import { FM05EmploymentStep } from './wizard/FM05EmploymentStep';
import { FM07ReviewSubmitStep } from './wizard/FM07ReviewSubmitStep';

export function ApplicationWizardPage() {
  const { applicationId } = useParams<{ applicationId?: string }>();
  const [searchParams] = useSearchParams();
  const citizenRosterId = searchParams.get('citizenId') ?? undefined;
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const [activeStep, setActiveStep] = useState(0);
  const [draftApp, setDraftApp] = useState<CitizenApplication | null>(null);
  const [formData, setFormData] = useState<ApplicationFormData>(createEmptyApplicationForm);
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [revisionConflict, setRevisionConflict] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<DocumentSlotCode | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [correctionNote, setCorrectionNote] = useState('');
  const draftInitRequestedRef = useRef(false);
  const hydratedAppIdRef = useRef<string | null>(null);
  const latestDraftRef = useRef<CitizenApplication | null>(null);
  const docQueueRef = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    latestDraftRef.current = draftApp;
  }, [draftApp]);

  const refQuery = useQuery({
    queryKey: citizenQueryKeys.referenceDatasets(queryScope, language, Boolean(accessToken)),
    queryFn: ({ signal }) => citizenApi.getReferenceDatasets(signal, language, accessToken),
    enabled: Boolean(accessToken),
  });

  const existingAppQuery = useQuery({
    queryKey: citizenQueryKeys.applicationDetail(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.getApplicationDetail(accessToken, applicationId!, signal),
    enabled: Boolean(accessToken && applicationId),
  });

  const requestsQuery = useQuery({
    queryKey: citizenQueryKeys.caseRequests(queryScope, applicationId),
    queryFn: ({ signal }) => citizenApi.listCaseRequests(accessToken, applicationId!, signal),
    enabled: Boolean(
      accessToken && applicationId && draftApp?.status === 'REOPENED_FOR_CORRECTION'
    ),
  });

  const previewQuery = useQuery({
    queryKey: citizenQueryKeys.applicationPreview(queryScope, draftApp?.applicationId),
    queryFn: ({ signal }) =>
      citizenApi.getApplicationPreview(accessToken, draftApp!.applicationId, signal),
    enabled: Boolean(accessToken && draftApp?.applicationId && activeStep === 5),
  });

  useEffect(() => {
    if (activeStep !== 5 || !previewQuery.data) return;
    setDraftApp((prev) => {
      if (!prev || prev.applicationId !== previewQuery.data.applicationId) {
        return previewQuery.data;
      }
      if (
        previewQuery.data.revision > prev.revision ||
        previewQuery.data.documents.length !== prev.documents.length
      ) {
        return {
          ...previewQuery.data,
          formData: {
            ...previewQuery.data.formData,
            fm07: formData.fm07,
          },
        };
      }
      return prev;
    });
  }, [activeStep, previewQuery.data]);

  const createDraftMutation = useMutation({
    mutationFn: () =>
      citizenApi.createDraft(
        accessToken,
        { citizenRosterId },
        createIdempotencyKey('draft')
      ),
    onSuccess: (created) => {
      hydratedAppIdRef.current = created.applicationId;
      setDraftApp(created);
      setFormData(created.formData);
      queryClient.setQueryData(
        citizenQueryKeys.applicationDetail(queryScope, created.applicationId),
        created
      );
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.applications(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.dashboardSummary(queryScope) });
      navigate(`/portal/applications/${created.applicationId}/edit`, { replace: true });
    },
    onError: (err) => {
      reportClientDiagnostic('ApplicationWizardPage.createDraft', err);
      setBannerError(formatUserFacingApiError(err, dict));
    },
  });

  // Hydrate formData only once when opening an existing application by ID
  useEffect(() => {
    if (existingAppQuery.data && hydratedAppIdRef.current !== existingAppQuery.data.applicationId) {
      hydratedAppIdRef.current = existingAppQuery.data.applicationId;
      setDraftApp(existingAppQuery.data);
      setFormData(existingAppQuery.data.formData);
      setRevisionConflict(false);
    }
  }, [existingAppQuery.data]);

  // Create new server-persisted draft when landing on /portal/applications/new
  useEffect(() => {
    if (!applicationId && accessToken && !draftInitRequestedRef.current) {
      if (user?.accountType === 'COMPANY' && !citizenRosterId) {
        return;
      }
      draftInitRequestedRef.current = true;
      createDraftMutation.mutate();
    }
  }, [applicationId, accessToken, user?.accountType, citizenRosterId]);

  const handleApiError = (err: unknown) => {
    reportClientDiagnostic('ApplicationWizardPage.mutation', err);
    if (err instanceof ApiClientError && err.shape.code === 'CONFLICT_REVISION') {
      setRevisionConflict(true);
    }
    setBannerError(formatUserFacingApiError(err, dict));
  };

  const publishedNoticesQuery = useQuery({
    queryKey: ['published-notices', language],
    queryFn: ({ signal }) => citizenApi.getPublishedNotices(signal, language),
    staleTime: 5 * 60 * 1000,
  });

  const resolvedConsentVersion =
    resolvePublishedNoticeVersion(publishedNoticesQuery.data ?? [], 'CONSENT')?.versionToken ??
    (appConfig.useDevSandbox ? CONSENT_NOTICE_VERSION : '');

  const saveDraftMutation = useMutation({
    mutationFn: () => {
      if (!draftApp) throw new Error('Draft not initialized');
      const sectionsByStep: readonly (readonly DraftFormSectionId[])[] = [
        ['FM03'],
        ['FM03'],
        ['FM03'],
        ['FM04', 'FM05'],
        ['FM03', 'FM04', 'FM05'],
        ['FM03', 'FM04', 'FM05'],
      ];
      const activeFormIds = sectionsByStep[activeStep] ?? [];
      return citizenApi.saveDraft(
        accessToken,
        draftApp.applicationId,
        formData,
        draftApp.revision,
        {
          formIds: activeFormIds,
          ...(activeFormIds.includes('FM03') && formData.fm04.fm03_contact_route
            ? { contactRoute: formData.fm04.fm03_contact_route }
            : {}),
          idempotencyKey: createIdempotencyKey('draft-save'),
        }
      );
    },
    onSuccess: (updated) => {
      setDraftApp(updated);
      setRevisionConflict(false);
      setBannerError(null);
      setToastMessage(`${dict.wizard.draftSavedToast} (${dict.common.revisionLabel} ${updated.revision})`);
      queryClient.setQueryData(
        citizenQueryKeys.applicationDetail(queryScope, updated.applicationId),
        updated
      );
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.applications(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.dashboardSummary(queryScope) });
    },
    onError: handleApiError,
  });

  const cancelDraftMutation = useMutation({
    mutationFn: () => {
      if (!draftApp) throw new Error('Draft not initialized');
      return citizenApi.cancelDraft(
        accessToken,
        draftApp.applicationId,
        draftApp.revision,
        createIdempotencyKey('cancel')
      );
    },
    onSuccess: () => {
      setConfirmCancelOpen(false);
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.applications(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.dashboardSummary(queryScope) });
      navigate(user?.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual', {
        replace: true,
      });
    },
    onError: handleApiError,
  });

  const submitMutation = useMutation({
    mutationFn: () => {
      if (!draftApp) throw new Error('Draft not initialized');
      const consentAccepted = Boolean(
        formData.fm07.fm07_accuracy_confirmed &&
          formData.fm07.fm07_terms_accepted &&
          formData.fm07.fm07_privacy_acknowledged
      );
      if (draftApp.status === 'REOPENED_FOR_CORRECTION') {
        return citizenApi.resubmitReopenedCorrection(
          accessToken,
          draftApp.applicationId,
          formData,
          draftApp.revision,
          correctionNote.trim() || undefined,
          createIdempotencyKey(`reopen-${draftApp.applicationId}`),
          {
            consentVersion: resolvedConsentVersion,
            consentAccepted,
          }
        );
      }
      return citizenApi.submitApplication(
        accessToken,
        draftApp.applicationId,
        formData,
        draftApp.revision,
        createIdempotencyKey(`submit-${draftApp.applicationId}`),
        {
          consentVersion: resolvedConsentVersion,
          consentAccepted,
        }
      );
    },
    onSuccess: (submitted) => {
      const wasReopened = draftApp?.status === 'REOPENED_FOR_CORRECTION';
      setConfirmSubmitOpen(false);
      setDraftApp(submitted);
      queryClient.setQueryData(
        citizenQueryKeys.applicationDetail(queryScope, submitted.applicationId),
        submitted
      );
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.applications(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.dashboardSummary(queryScope) });
      queryClient.invalidateQueries({
        queryKey: citizenQueryKeys.caseRequests(queryScope, submitted.applicationId),
      });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.reports(queryScope) });
      queryClient.invalidateQueries({
        queryKey: citizenQueryKeys.releasedReport(queryScope, submitted.applicationId),
      });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.notifications(queryScope) });
      navigate(
        wasReopened
          ? `/portal/applications/${submitted.applicationId}`
          : `/portal/applications/${submitted.applicationId}/payment`,
        { replace: true }
      );
    },
    onError: (err) => {
      setConfirmSubmitOpen(false);
      if (err instanceof ApiClientError && err.shape.fieldErrors) {
        setStepErrors(err.shape.fieldErrors);
      }
      handleApiError(err);
    },
  });

  const enqueueDocOperation = (work: () => Promise<void>): Promise<void> => {
    const next = docQueueRef.current.then(work, work);
    docQueueRef.current = next.catch(() => {});
    return next;
  };

  const handleUploadDoc = (
    slotCode: DocumentSlotCode,
    fileMeta: DocumentUploadPayload
  ) =>
    enqueueDocOperation(async () => {
      const currentDraft = latestDraftRef.current;
      if (!currentDraft) return;
      setUploadingSlot(slotCode);
      setBannerError(null);
      try {
        const updated = await citizenApi.uploadDocument(
          accessToken,
          currentDraft.applicationId,
          slotCode,
          fileMeta,
          currentDraft.revision,
          createIdempotencyKey(`doc-${slotCode}`)
        );
        latestDraftRef.current = updated;
        setDraftApp(updated);
        setStepErrors((prev) => {
          const next = { ...prev };
          delete next[slotCode];
          return next;
        });
        queryClient.setQueryData(
          citizenQueryKeys.applicationDetail(queryScope, updated.applicationId),
          updated
        );
      } catch (err) {
        handleApiError(err);
      } finally {
        setUploadingSlot(null);
      }
    });

  const handleRemoveDoc = (documentId: string) =>
    enqueueDocOperation(async () => {
      const currentDraft = latestDraftRef.current;
      if (!currentDraft) return;
      setBannerError(null);
      try {
        const updated = await citizenApi.removeDocument(
          accessToken,
          currentDraft.applicationId,
          documentId,
          currentDraft.revision
        );
        latestDraftRef.current = updated;
        setDraftApp(updated);
        queryClient.setQueryData(
          citizenQueryKeys.applicationDetail(queryScope, updated.applicationId),
          updated
        );
      } catch (err) {
        handleApiError(err);
      }
    });

  const steps = [
    dict.wizard.stepFM02,
    dict.wizard.stepFM03,
    dict.wizard.stepFM04,
    dict.wizard.stepFM05,
    dict.wizard.stepFM06,
    dict.wizard.stepFM07,
  ];

  const validateCurrentStep = (): boolean => {
    const dataset = refQuery.data;
    let errors: Record<string, string> = {};
    if (activeStep === 0) errors = validateFM02(formData.fm02);
    else if (activeStep === 1) errors = validateFM03(formData.fm03);
    else if (activeStep === 2) errors = validateFM04(formData.fm04);
    else if (activeStep === 3) errors = validateFM05(formData.fm05);
    else if (activeStep === 4 && dataset) {
      errors = validateFM06Documents(draftApp?.documents ?? [], dataset.documentSlots);
    } else if (activeStep === 5 && dataset) {
      errors = validateFullApplication(formData, draftApp?.documents ?? [], dataset.documentSlots);
    }

    setStepErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNext = async () => {
    setBannerError(null);
    if (!validateCurrentStep()) return;
    if (
      activeStep <= 3 &&
      draftApp &&
      (draftApp.allowedActions.includes('EDIT_DRAFT') ||
        (draftApp.status === 'REOPENED_FOR_CORRECTION' &&
          draftApp.allowedActions.includes('CORRECT_REOPENED')))
    ) {
      try {
        await saveDraftMutation.mutateAsync();
      } catch {
        return;
      }
    }
    setActiveStep((prev) => Math.min(prev + 1, steps.length - 1));
  };

  const handleRequestSubmit = () => {
    setBannerError(null);
    if (!validateCurrentStep()) return;
    setConfirmSubmitOpen(true);
  };

  const dashboardHome =
    user?.accountType === 'COMPANY' ? '/portal/company' : '/portal/individual';

  // Guard: Company user attempting /portal/applications/new without selecting a roster citizen
  if (!applicationId && user?.accountType === 'COMPANY' && !citizenRosterId) {
    return (
      <Box>
        <PageHeader
          title={dict.wizard.title}
          breadcrumbs={[
            { label: dict.nav.portal, to: dashboardHome },
            { label: dict.nav.newApplication },
          ]}
        />
        <Alert
          severity="info"
          action={
            <Button variant="contained" size="small" onClick={() => navigate('/portal/company/roster')}>
              {dict.dashboard.manageRoster}
            </Button>
          }
        >
          {dict.wizard.selectRosterNotice}
        </Alert>
      </Box>
    );
  }

  if (
    refQuery.isLoading ||
    (applicationId && existingAppQuery.isLoading) ||
    createDraftMutation.isPending
  ) {
    return <LoadingSkeleton rows={6} />;
  }

  if (refQuery.error || existingAppQuery.error || !refQuery.data) {
    const errObj = refQuery.error ?? existingAppQuery.error;
    return (
      <ErrorState
        message={errObj ? formatUserFacingApiError(errObj, dict) : dict.common.somethingWentWrong}
        onRetry={() => {
          refQuery.refetch();
          if (applicationId) existingAppQuery.refetch();
        }}
      />
    );
  }

  const isReopenedCorrection = draftApp?.status === 'REOPENED_FOR_CORRECTION';
  const canEditDraft = Boolean(
    draftApp?.allowedActions.includes('EDIT_DRAFT') ||
    (isReopenedCorrection && draftApp?.allowedActions.includes('CORRECT_REOPENED'))
  );
  const isReadOnly = Boolean(draftApp && !canEditDraft);
  const resolvedRequests =
    requestsQuery.data && requestsQuery.data.length > 0
      ? requestsQuery.data
      : draftApp?.evidenceRequests ?? [];
  const reopenPrompt = resolvedRequests.find(
    (req) => req.status === 'OPEN' && req.allowReopenedCorrection
  );

  return (
    <Box>
      <PageHeader
        compact
        title={dict.wizard.title}
        subtitle={
          draftApp
            ? `${draftApp.applicationCode} · ${dict.common.revisionLabel} ${toLocaleDigits(draftApp.revision, language)}`
            : dict.wizard.subtitle
        }
        breadcrumbs={[
          { label: dict.nav.portal, to: dashboardHome },
          { label: dict.nav.applications, to: '/portal/applications' },
          { label: draftApp?.applicationCode ?? dict.nav.newApplication },
        ]}
        actions={
          draftApp && (
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <StatusChip status={draftApp.status} />
              {draftApp.status === 'DRAFT' && (
                <Button
                  variant="text"
                  color="error"
                  size="small"
                  onClick={() => setConfirmCancelOpen(true)}
                >
                  {dict.wizard.cancelDraftBtn}
                </Button>
              )}
            </Stack>
          )
        }
      />

      {draftApp?.submittedByCompanyName && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {dict.wizard.companyBehalfBanner}{' '}
          <strong>
            {selectDisplayName(
              language,
              formData.fm02.fm02_full_name_en,
              formData.fm02.fm02_full_name_bn
            )}
          </strong>{' '}
          ({draftApp.submittedByCompanyName})
        </Alert>
      )}

      {isReopenedCorrection && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
            {dict.wizard.reopenedBannerTitle}
          </Typography>
          <Typography variant="body2">
            {reopenPrompt
              ? selectLocalizedText(language, {
                  en: reopenPrompt.reasonEn,
                  bn: reopenPrompt.reasonBn,
                  sr: reopenPrompt.reasonSr,
                })
              : dict.wizard.reopenedBannerBody}
          </Typography>
        </Alert>
      )}

      {isReadOnly && (
        <Alert
          severity="warning"
          sx={{ mb: 2 }}
          action={
            <Button
              size="small"
              variant="outlined"
              onClick={() => navigate(`/portal/applications/${draftApp!.applicationId}`)}
            >
              {dict.common.view}
            </Button>
          }
        >
          {dict.wizard.lockedNotice}
        </Alert>
      )}

      {revisionConflict && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button
              size="small"
              color="inherit"
              onClick={() => {
                hydratedAppIdRef.current = null;
                existingAppQuery.refetch();
              }}
            >
              {dict.wizard.reloadLatest}
            </Button>
          }
        >
          <strong>{dict.wizard.conflictTitle}:</strong> {dict.wizard.conflictBody}
        </Alert>
      )}

      {bannerError && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setBannerError(null)}>
          {bannerError}
        </Alert>
      )}

      {/* Two-Column Figma-Aligned Wizard Shell: Sticky Vertical Stepper + White Form Surface */}
      <Stack
        direction={{ xs: 'column', lg: 'row' }}
        spacing={{ xs: 1.75, lg: 3.5 }}
        sx={{ alignItems: 'stretch' }}
      >
        <WizardStepRail
          activeStep={activeStep}
          steps={steps.map((label, idx) => ({
            id: `wizard-step-${idx}`,
            label,
            completed: idx < activeStep,
            active: idx === activeStep,
            disabled: idx > activeStep,
            hasError: idx === activeStep && Object.keys(stepErrors).length > 0,
          }))}
          onSelectStep={(idx) => {
            if (idx <= activeStep) {
              setActiveStep(idx);
              setStepErrors({});
            }
          }}
        />

        {/* Active Step Body */}
        <Card variant="outlined" sx={{ flexGrow: 1, minWidth: 0 }}>
          <CardContent sx={{ p: { xs: 2, sm: 3.5, lg: 4 }, '&:last-child': { pb: { xs: 2, sm: 3.5, lg: 4 } } }}>
            {activeStep === 0 && (
              <FM02PersonalStep
                value={formData.fm02}
                nationalities={refQuery.data.nationalities ?? []}
                referenceLoading={refQuery.isFetching}
                referenceUnavailable={Boolean(refQuery.error)}
                errors={stepErrors}
                disabled={isReadOnly}
                onChange={(fm02) => setFormData((prev) => ({ ...prev, fm02 }))}
              />
            )}

            {activeStep === 1 && (
              <FM03PassportStep
                value={formData.fm03}
                nationalities={refQuery.data.nationalities ?? []}
                referenceLoading={refQuery.isFetching}
                referenceUnavailable={Boolean(refQuery.error) || (refQuery.data.nationalities?.length ?? 0) === 0}
                errors={stepErrors}
                disabled={isReadOnly}
                onChange={(fm03) => setFormData((prev) => ({ ...prev, fm03 }))}
              />
            )}

            {activeStep === 2 && (
              <FM04ContactAddressStep
                value={formData.fm04}
                dataset={refQuery.data}
                referenceLoading={refQuery.isFetching}
                referenceUnavailable={Boolean(refQuery.error)}
                errors={stepErrors}
                disabled={isReadOnly}
                onChange={(fm04) => setFormData((prev) => ({ ...prev, fm04 }))}
              />
            )}

            {activeStep === 3 && (
              <FM05EmploymentStep
                value={formData.fm05}
                errors={stepErrors}
                disabled={isReadOnly}
                onChange={(fm05) => setFormData((prev) => ({ ...prev, fm05 }))}
              />
            )}

            {activeStep === 4 && (
              <Box>
                <SectionHeader
                  stepNumber="05"
                  title={dict.wizard.fm06.heading}
                  subtitle={dict.wizard.fm06.subtitle}
                />
                <DocumentUploader
                  slots={refQuery.data.documentSlots}
                documents={draftApp?.documents ?? []}
                readOnly={isReadOnly}
                fieldErrors={stepErrors}
                uploadingSlot={uploadingSlot}
                onUpload={handleUploadDoc}
                onRemove={handleRemoveDoc}
                onAuthorizePreview={
                  draftApp
                    ? (docId) =>
                        citizenApi.getAuthorizedDocumentPreview(
                          accessToken,
                          draftApp.applicationId,
                          docId
                        )
                    : undefined
                }
              />
            </Box>
          )}

          {activeStep === 5 && (
            <Stack spacing={3}>
              {previewQuery.error && (
                <Alert
                  severity="warning"
                  action={
                    <Button
                      size="small"
                      color="inherit"
                      onClick={() => previewQuery.refetch()}
                    >
                      {dict.wizard.fm07.previewRefreshBtn}
                    </Button>
                  }
                >
                  {dict.wizard.fm07.previewSyncError}
                </Alert>
              )}
              <FM07ReviewSubmitStep
                formData={formData}
                documents={previewQuery.data?.documents ?? draftApp?.documents ?? []}
                dataset={refQuery.data}
                errors={stepErrors}
                disabled={isReadOnly}
                consentNoticeVersion={resolvedConsentVersion}
                onJumpToStep={(idx) => {
                  setActiveStep(idx);
                  setStepErrors({});
                }}
                onChangeDeclaration={(fm07) => setFormData((prev) => ({ ...prev, fm07 }))}
              />
              {isReopenedCorrection && (
                <CitizenTextField
                  id="reopen_correction_note"
                  label={dict.wizard.correctionNoteLabel}
                  placeholder={dict.wizard.correctionNotePlaceholder}
                  multiline
                  minRows={2}
                  value={correctionNote}
                  onValueChange={setCorrectionNote}
                />
              )}
            </Stack>
          )}

            {/* Step Footer Controls */}
            <Stack
              direction={{ xs: 'column-reverse', sm: 'row' }}
              spacing={1.5}
              sx={{
                alignItems: { xs: 'stretch', sm: 'center' },
                justifyContent: 'space-between',
                mt: 4,
                pt: 3,
                borderTop: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Button
                variant="outlined"
                startIcon={<ArrowBackIcon />}
                disabled={activeStep === 0}
                onClick={() => {
                  setStepErrors({});
                  setActiveStep((prev) => Math.max(0, prev - 1));
                }}
              >
                {dict.common.back}
              </Button>

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                {!isReadOnly && (
                  <Button
                    variant="outlined"
                    startIcon={<SaveOutlinedIcon />}
                    disabled={saveDraftMutation.isPending}
                    onClick={() => saveDraftMutation.mutate()}
                  >
                    {dict.common.saveDraft}
                  </Button>
                )}

                {activeStep < steps.length - 1 ? (
                  <Button variant="contained" endIcon={<ArrowForwardIcon />} onClick={handleNext}>
                    {dict.common.next}
                  </Button>
                ) : (
                  !isReadOnly && (
                    <Button
                      variant="contained"
                      color={isReopenedCorrection ? 'warning' : 'primary'}
                      endIcon={<SendOutlinedIcon />}
                      disabled={submitMutation.isPending}
                      onClick={handleRequestSubmit}
                    >
                      {isReopenedCorrection
                        ? dict.wizard.resubmitCorrectionBtn
                        : dict.common.submit}
                    </Button>
                  )
                )}
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </Stack>

      <ConfirmDialog
        open={confirmSubmitOpen}
        title={
          isReopenedCorrection
            ? dict.wizard.resubmitConfirmTitle
            : dict.wizard.submitConfirmTitle
        }
        description={
          isReopenedCorrection
            ? dict.wizard.resubmitConfirmBody
            : dict.wizard.submitConfirmBody
        }
        confirmLabel={
          isReopenedCorrection ? dict.wizard.resubmitCorrectionBtn : dict.common.submit
        }
        loading={submitMutation.isPending}
        onConfirm={() => submitMutation.mutate()}
        onClose={() => setConfirmSubmitOpen(false)}
      />

      <ConfirmDialog
        open={confirmCancelOpen}
        title={dict.wizard.cancelDraftConfirmTitle}
        description={dict.wizard.cancelDraftConfirmBody}
        confirmLabel={dict.wizard.cancelDraftBtn}
        confirmColor="error"
        loading={cancelDraftMutation.isPending}
        onConfirm={() => cancelDraftMutation.mutate()}
        onClose={() => setConfirmCancelOpen(false)}
      />

      <Snackbar
        open={Boolean(toastMessage)}
        autoHideDuration={3000}
        onClose={() => setToastMessage(null)}
        message={toastMessage}
      />
    </Box>
  );
}
