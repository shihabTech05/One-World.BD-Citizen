import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  Snackbar,
  Stack,
  Typography,
} from '@mui/material';
import { PersonAddAlt1Outlined as PersonAddAlt1OutlinedIcon } from '@mui/icons-material';
import { AddCircleOutlined as AddCircleOutlineIcon } from '@mui/icons-material';
import { EditOutlined as EditOutlinedIcon } from '@mui/icons-material';
import { VisibilityOutlined as VisibilityOutlinedIcon } from '@mui/icons-material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { appConfig } from '../../app/configuration/env';
import { buildQueryScope, citizenQueryKeys } from '../../app/configuration/queryKeys';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { DataTable, type DataTableColumn } from '../../design-system/components/DataTable';
import {
  CitizenAutocompleteField,
  CitizenCheckboxField,
  CitizenNumericField,
  CitizenPhoneField,
  CitizenTextField,
  type SelectOption,
} from '../../design-system/components/FormControls';
import { StatusChip } from '../../design-system/components/StatusChip';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import { resolvePublishedNoticeVersion } from '../../api/contracts/canonicalFieldMapper';
import {
  AUTHORITY_NOTICE_VERSION,
  type CompanyRosterCitizen,
} from '../../api/contracts/types';
import { createIdempotencyKey, toLocaleDigits } from '../../utilities/format';
import { selectDisplayName, selectLocalizedText } from '../../utilities/localizeRecord';
import { isValidBdPhone, isValidEmail, isValidNid, isValidPassport } from '../../utilities/validation';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

export function CompanyRosterPage() {
  const { user, accessToken, sessionGeneration } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const queryScope = useMemo(
    () => buildQueryScope(user, sessionGeneration),
    [user, sessionGeneration]
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCitizenId, setEditingCitizenId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [fullNameEn, setFullNameEn] = useState('');
  const [fullNameBn, setFullNameBn] = useState('');
  const [passportNumber, setPassportNumber] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [tradeCategory, setTradeCategory] = useState('');
  const [authorityConfirmed, setAuthorityConfirmed] = useState(false);
  const [detailCitizenId, setDetailCitizenId] = useState<string | null>(null);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const resetDialogState = () => {
    setDialogOpen(false);
    setEditingCitizenId(null);
    setFullNameEn('');
    setFullNameBn('');
    setPassportNumber('');
    setNidNumber('');
    setPhone('');
    setEmail('');
    setTradeCategory('');
    setAuthorityConfirmed(false);
    setFormError(null);
    setFieldErrors({});
  };

  const openAddDialog = () => {
    setEditingCitizenId(null);
    setFullNameEn('');
    setFullNameBn('');
    setPassportNumber('');
    setNidNumber('');
    setPhone('');
    setEmail('');
    setTradeCategory('');
    setAuthorityConfirmed(false);
    setFormError(null);
    setFieldErrors({});
    setDialogOpen(true);
  };

  const openEditDialog = (row: CompanyRosterCitizen) => {
    setEditingCitizenId(row.citizenId);
    setFullNameEn(row.fullNameEn);
    setFullNameBn(row.fullNameBn);
    setPassportNumber(row.passportNumber);
    setNidNumber(row.nidNumber);
    setPhone(row.phone);
    setEmail(row.email);
    setTradeCategory(row.tradeCategory);
    setAuthorityConfirmed(Boolean(row.authorityConfirmed ?? true));
    setFormError(null);
    setFieldErrors({});
    setDialogOpen(true);
  };

  const [detailCasesCursor, setDetailCasesCursor] = useState<string | undefined>(undefined);

  const publishedNoticesQuery = useQuery({
    queryKey: ['published-notices', language],
    queryFn: ({ signal }) => citizenApi.getPublishedNotices(signal, language),
    staleTime: 5 * 60 * 1000,
  });

  const resolvedAuthorityNoticeVersion =
    resolvePublishedNoticeVersion(publishedNoticesQuery.data ?? [], 'AUTHORITY')?.versionToken ??
    (appConfig.useDevSandbox ? AUTHORITY_NOTICE_VERSION : '');

  const rosterQuery = useQuery({
    queryKey: [...citizenQueryKeys.companyRoster(queryScope), language],
    queryFn: ({ signal }) =>
      citizenApi.listCompanyRoster(accessToken, signal, { locale: language }),
    enabled: Boolean(accessToken),
  });

  const detailQuery = useQuery({
    queryKey: [
      ...citizenQueryKeys.companyRoster(queryScope),
      'detail',
      detailCitizenId,
      detailCasesCursor ?? 'first',
      language,
    ],
    queryFn: ({ signal }) =>
      citizenApi.getCompanyRosterCitizenDetailWithCases(accessToken, detailCitizenId!, signal, {
        locale: language,
        casesCursor: detailCasesCursor,
      }),
    enabled: Boolean(accessToken && detailCitizenId),
  });

  const refQuery = useQuery({
    queryKey: citizenQueryKeys.referenceDatasets(queryScope, language, Boolean(accessToken)),
    queryFn: ({ signal }) => citizenApi.getReferenceDatasets(signal, language, accessToken),
    enabled: Boolean(accessToken),
  });

  const addMutation = useMutation({
    mutationFn: () => {
      const authoritativeRevision = rosterQuery.data?.find(
        (row) => typeof row.revision === 'number' && Number.isSafeInteger(row.revision) && row.revision >= 1
      )?.revision;
      return citizenApi.createCompanyRosterCitizen(
        accessToken,
        {
          fullNameEn,
          fullNameBn,
          passportNumber,
          nidNumber,
          phone,
          email,
          tradeCategory,
          authorityConfirmed: true,
          authorityNoticeVersion: resolvedAuthorityNoticeVersion,
          ...(authoritativeRevision !== undefined
            ? { expectedVersion: authoritativeRevision }
            : appConfig.useDevSandbox
              ? { expectedVersion: 1 }
              : {}),
        },
        createIdempotencyKey('roster')
      );
    },
    onSuccess: (created) => {
      if (created.case) {
        queryClient.setQueryData(
          citizenQueryKeys.applicationDetail(queryScope, created.case.applicationId),
          created.case
        );
      }
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.companyRoster(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.dashboardSummary(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.applications(queryScope) });
      setToastMessage(dict.company.citizenAddedToast);
      resetDialogState();
    },
    onError: (err) => {
      reportClientDiagnostic('CompanyRosterPage.addCitizen', err);
      setFormError(formatUserFacingApiError(err, dict));
    },
  });

  const editMutation = useMutation({
    mutationFn: (citizenId: string) =>
      citizenApi.updateCompanyRosterCitizen(
        accessToken,
        citizenId,
        { fullNameEn, fullNameBn, passportNumber, nidNumber, phone, email, tradeCategory },
        createIdempotencyKey(`roster-edit-${citizenId}`)
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.companyRoster(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.dashboardSummary(queryScope) });
      queryClient.invalidateQueries({ queryKey: citizenQueryKeys.applications(queryScope) });
      setToastMessage(dict.company.citizenUpdatedToast);
      resetDialogState();
    },
    onError: (err) => {
      reportClientDiagnostic('CompanyRosterPage.editCitizen', err);
      setFormError(formatUserFacingApiError(err, dict));
    },
  });

  const handleDialogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const nextErrors: Record<string, string> = {};
    if (fullNameEn.trim().length < 3) {
      nextErrors.fullNameEn = dict.validation.requiredMin3;
    }
    if (!isValidPassport(passportNumber)) {
      nextErrors.passportNumber = dict.validation.passportFormat;
    }
    if (!isValidNid(nidNumber)) {
      nextErrors.nidNumber = dict.validation.nidFormat;
    }
    if (!isValidBdPhone(phone)) {
      nextErrors.phone = dict.validation.phoneFormat;
    }
    if (!isValidEmail(email)) {
      nextErrors.email = dict.validation.emailFormat;
    }
    if (!tradeCategory) {
      nextErrors.tradeCategory = dict.validation.required;
    }
    if (!editingCitizenId && !authorityConfirmed) {
      nextErrors.authorityConfirmed = dict.validation.required;
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    if (editingCitizenId) {
      editMutation.mutate(editingCitizenId);
    } else {
      addMutation.mutate();
    }
  };

  const isSaving = addMutation.isPending || editMutation.isPending;

  const trades = useMemo(() => refQuery.data?.trades ?? [], [refQuery.data?.trades]);

  const tradeOptions = useMemo<SelectOption[]>(
    () =>
      trades.map((tr) => ({
        value: tr.code,
        label: selectLocalizedText(language, {
          en: tr.labelEn,
          bn: tr.labelBn,
          sr: tr.labelSr,
        }),
      })),
    [trades, language]
  );

  const columns = useMemo<DataTableColumn<CompanyRosterCitizen>[]>(() => {
    const getTradeLabel = (code: string) => {
      const found = trades.find((item) => item.code === code);
      if (!found) return code;
      return selectLocalizedText(language, {
        en: found.labelEn,
        bn: found.labelBn,
        sr: found.labelSr,
      });
    };

    return [
      {
        id: 'name',
        label: dict.common.applicant,
        render: (row) => (
          <Box sx={{ maxWidth: 200 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {selectDisplayName(language, row.fullNameEn, row.fullNameBn)}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', wordBreak: 'break-word' }}>
              {row.email}
            </Typography>
          </Box>
        ),
      },
      {
        id: 'passport',
        label: dict.wizard.fm03.passportNumber,
        render: (row) => (
          <Typography variant="body2" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, whiteSpace: 'nowrap' }}>
            {row.passportMasked || row.passportNumber || '—'}
          </Typography>
        ),
      },
      {
        id: 'trade',
        label: dict.company.tradeCol,
        render: (row) => (
          <Typography variant="body2" sx={{ maxWidth: 165 }}>
            {getTradeLabel(row.tradeCategory)}
          </Typography>
        ),
      },
      {
        id: 'claimStatus',
        label: dict.company.claimStatusCol,
        render: (row) => (
          <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
            <StatusChip status={row.claimStatus} />
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, whiteSpace: 'nowrap' }}
            >
              {row.claimCode ?? '—'}
            </Typography>
          </Stack>
        ),
      },
      {
        id: 'apps',
        label: dict.company.appsCol,
        align: 'right',
        render: (row) => (
          <Typography variant="body2" className="tabular-nums">
            {toLocaleDigits(row.activeApplicationCount, language)}
          </Typography>
        ),
      },
      {
        id: 'actions',
        label: dict.common.actions,
        align: 'right',
        render: (row) => (
          <Stack direction="row" spacing={0.75} sx={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
            <Button
              size="small"
              variant="text"
              startIcon={<VisibilityOutlinedIcon />}
              sx={{ whiteSpace: 'nowrap', px: 1 }}
              onClick={() => setDetailCitizenId(row.citizenId)}
            >
              {dict.company.viewCitizenBtn}
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<EditOutlinedIcon />}
              disabled={!appConfig.useDevSandbox}
              sx={{ whiteSpace: 'nowrap', px: 1.25 }}
              onClick={() => openEditDialog(row)}
            >
              {dict.company.editCitizenBtn}
            </Button>
            <Button
              size="small"
              variant="contained"
              startIcon={<AddCircleOutlineIcon />}
              sx={{ whiteSpace: 'nowrap', px: 1.5 }}
              onClick={() => navigate(`/portal/applications/new?citizenId=${encodeURIComponent(row.citizenId)}`)}
            >
              {dict.company.startAppForCitizen}
            </Button>
          </Stack>
        ),
      },
    ];
  }, [dict, language, navigate, trades]);

  return (
    <Box>
      <PageHeader
        title={dict.company.rosterTitle}
        subtitle={dict.company.rosterSubtitle}
        breadcrumbs={[
          { label: dict.nav.portal, to: '/portal/company' },
          { label: dict.nav.roster },
        ]}
        actions={
          <Button
            variant="contained"
            startIcon={<PersonAddAlt1OutlinedIcon />}
            onClick={openAddDialog}
          >
            {dict.company.addCitizenBtn}
          </Button>
        }
      />

      {!appConfig.useDevSandbox && (
        <Alert severity="info" sx={{ mb: 2.5 }}>
          {dict.company.remoteEditDisabledNotice}
        </Alert>
      )}

      {rosterQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : rosterQuery.error ? (
        <ErrorState
          message={formatUserFacingApiError(rosterQuery.error, dict)}
          onRetry={() => rosterQuery.refetch()}
        />
      ) : (
        <DataTable
          rows={rosterQuery.data ?? []}
          columns={columns}
          rowKey={(row) => row.citizenId}
          searchPlaceholder={dict.common.search}
          searchAccessor={(row) =>
            `${row.fullNameEn} ${row.fullNameBn} ${row.passportMasked ?? ''} ${row.passportNumber} ${row.clientRef ?? ''} ${row.claimCode ?? ''}`
          }
          filterLabel={dict.company.claimStatusCol}
          filterAccessor={(row) => row.claimStatus}
          filterOptions={[
            { value: 'UNCLAIMED', label: dict.status.UNCLAIMED },
            { value: 'CLAIMED', label: dict.status.CLAIMED },
          ]}
          emptyTitle={dict.company.emptyRosterTitle}
          emptyDescription={dict.company.emptyRosterDesc}
          emptyAction={
            <Button variant="contained" onClick={openAddDialog}>
              {dict.company.addCitizenBtn}
            </Button>
          }
          renderMobileCard={(row) => (
            <Stack spacing={1.25}>
              <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {selectDisplayName(language, row.fullNameEn, row.fullNameBn)}
                </Typography>
                <StatusChip status={row.claimStatus} />
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, wordBreak: 'break-word' }}>
                {row.passportMasked || row.passportNumber || '—'} · {row.claimCode ?? '—'}
              </Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} useFlexGap>
                <Button
                  size="small"
                  variant="text"
                  startIcon={<VisibilityOutlinedIcon />}
                  onClick={() => setDetailCitizenId(row.citizenId)}
                >
                  {dict.company.viewCitizenBtn}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<EditOutlinedIcon />}
                  disabled={!appConfig.useDevSandbox}
                  onClick={() => openEditDialog(row)}
                >
                  {dict.company.editCitizenBtn}
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => navigate(`/portal/applications/new?citizenId=${encodeURIComponent(row.citizenId)}`)}
                >
                  {dict.company.startAppForCitizen}
                </Button>
              </Stack>
            </Stack>
          )}
        />
      )}

      <Dialog open={dialogOpen} onClose={resetDialogState} maxWidth="md" fullWidth>
        <DialogTitle>
          {editingCitizenId ? dict.company.editCitizenDialogTitle : dict.company.addCitizenDialogTitle}
        </DialogTitle>
        <Box component="form" onSubmit={handleDialogSubmit} noValidate>
          <DialogContent dividers sx={{ p: { xs: 2.5, sm: 3 } }}>
            <Stack spacing={2.5}>
              {formError && <Alert severity="error">{formError}</Alert>}
              <Grid container spacing={2.5}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <CitizenTextField
                    id="roster-full-name-en"
                    label={dict.auth.fullNameEnLabel}
                    required
                    value={fullNameEn}
                    errorText={fieldErrors.fullNameEn}
                    onValueChange={(val) => {
                      setFullNameEn(val);
                      clearFieldError('fullNameEn');
                    }}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <CitizenTextField
                    id="roster-full-name-bn"
                    label={dict.auth.fullNameBnLabel}
                    value={fullNameBn}
                    onValueChange={setFullNameBn}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <CitizenTextField
                    id="roster-passport"
                    label={dict.wizard.fm03.passportNumber}
                    required
                    uppercase
                    value={passportNumber}
                    errorText={fieldErrors.passportNumber}
                    onValueChange={(val) => {
                      setPassportNumber(val);
                      clearFieldError('passportNumber');
                    }}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <CitizenNumericField
                    id="roster-nid"
                    label={dict.wizard.fm02.nidNumber}
                    required
                    digitsOnly
                    maxLength={17}
                    value={nidNumber}
                    errorText={fieldErrors.nidNumber}
                    onValueChange={(val) => {
                      setNidNumber(val);
                      clearFieldError('nidNumber');
                    }}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <CitizenPhoneField
                    id="roster-phone"
                    label={dict.auth.phoneLabel}
                    required
                    value={phone}
                    errorText={fieldErrors.phone}
                    onValueChange={(val) => {
                      setPhone(val);
                      clearFieldError('phone');
                    }}
                  />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <CitizenTextField
                    id="roster-email"
                    label={dict.auth.emailLabel}
                    type="email"
                    required
                    value={email}
                    errorText={fieldErrors.email}
                    onValueChange={(val) => {
                      setEmail(val);
                      clearFieldError('email');
                    }}
                  />
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <CitizenAutocompleteField
                    id="roster-trade"
                    label={dict.company.tradeCol}
                    placeholder={dict.reference.searchPlaceholder}
                    required
                    loading={refQuery.isLoading}
                    isUnavailable={Boolean(refQuery.error) || (!refQuery.isLoading && tradeOptions.length === 0)}
                    loadingText={dict.reference.loadingOptions}
                    noOptionsText={dict.reference.emptyOptions}
                    unavailableText={dict.reference.unavailableOptions}
                    invalidSavedValueText={dict.reference.invalidSavedValue}
                    value={tradeCategory}
                    options={tradeOptions}
                    errorText={fieldErrors.tradeCategory}
                    onValueChange={(val) => {
                      setTradeCategory(val);
                      clearFieldError('tradeCategory');
                    }}
                  />
                </Grid>
                {!editingCitizenId && (
                  <Grid size={{ xs: 12 }}>
                    <CitizenCheckboxField
                      id="roster-authority-confirmed"
                      checked={authorityConfirmed}
                      label={<Typography variant="body2">{dict.company.authorityConfirmLabel}</Typography>}
                      errorText={fieldErrors.authorityConfirmed}
                      onCheckedChange={(checked) => {
                        setAuthorityConfirmed(checked);
                        clearFieldError('authorityConfirmed');
                      }}
                    />
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      {dict.company.authorityNoticeVersionLabel}: {resolvedAuthorityNoticeVersion || '—'}
                    </Typography>
                    {!appConfig.useDevSandbox &&
                      !publishedNoticesQuery.isLoading &&
                      !resolvedAuthorityNoticeVersion && (
                        <Alert severity="warning" sx={{ mt: 1 }}>
                          {dict.company.authorityNoticeUnavailable}
                        </Alert>
                      )}
                  </Grid>
                )}
              </Grid>
            </Stack>
          </DialogContent>
          <DialogActions
            sx={{
              px: 3,
              py: 2,
              flexDirection: { xs: 'column-reverse', sm: 'row' },
              gap: 1,
              '& > :not(style) ~ :not(style)': { ml: { xs: 0, sm: 1 } },
            }}
          >
            <Button variant="outlined" onClick={resetDialogState} sx={{ width: { xs: '100%', sm: 'auto' } }}>
              {dict.common.cancel}
            </Button>
            <Button type="submit" variant="contained" disabled={isSaving} sx={{ width: { xs: '100%', sm: 'auto' } }}>
              {editingCitizenId ? dict.company.saveCitizenBtn : dict.company.addCitizenBtn}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog
        open={Boolean(detailCitizenId)}
        onClose={() => {
          setDetailCitizenId(null);
          setDetailCasesCursor(undefined);
        }}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>{dict.company.detailDialogTitle}</DialogTitle>
        <DialogContent dividers sx={{ p: { xs: 2.5, sm: 3 } }}>
          {detailQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : detailQuery.error ? (
            <ErrorState
              message={formatUserFacingApiError(detailQuery.error, dict)}
              onRetry={() => detailQuery.refetch()}
            />
          ) : detailQuery.data ? (
            <Stack spacing={2}>
              {!appConfig.useDevSandbox && (
                <Alert severity="info">{dict.company.detailRemoteMaskedNote}</Alert>
              )}
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  {selectDisplayName(
                    language,
                    detailQuery.data.citizen.fullNameEn,
                    detailQuery.data.citizen.fullNameBn
                  )}
                </Typography>
                <StatusChip status={detailQuery.data.citizen.claimStatus} />
              </Stack>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary">
                    {dict.company.detailPassportLabel}
                  </Typography>
                  <Typography variant="body1" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, fontWeight: 600 }}>
                    {detailQuery.data.citizen.passportMasked || detailQuery.data.citizen.passportNumber || '—'}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary">
                    {dict.company.detailNidLabel}
                  </Typography>
                  <Typography variant="body1" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, fontWeight: 600 }}>
                    {detailQuery.data.citizen.nidMasked || detailQuery.data.citizen.nidNumber || '—'}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary">
                    {dict.company.detailPhoneLabel}
                  </Typography>
                  <Typography variant="body1" sx={{ fontWeight: 600 }}>
                    {detailQuery.data.citizen.phone || '—'}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary">
                    {dict.auth.emailLabel}
                  </Typography>
                  <Typography variant="body1" sx={{ fontWeight: 600 }}>
                    {detailQuery.data.citizen.email || '—'}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary">
                    {dict.company.detailTradeLabel}
                  </Typography>
                  <Typography variant="body1" sx={{ fontWeight: 600 }}>
                    {(() => {
                      const found = trades.find((t) => t.code === detailQuery.data!.citizen.tradeCategory);
                      return found
                        ? selectLocalizedText(language, {
                            en: found.labelEn,
                            bn: found.labelBn,
                            sr: found.labelSr,
                          })
                        : detailQuery.data!.citizen.tradeCategory || '—';
                    })()}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary">
                    {dict.company.detailClaimCodeLabel}
                  </Typography>
                  <Typography variant="body1" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, fontWeight: 600 }}>
                    {detailQuery.data.citizen.claimCode ?? '—'}
                  </Typography>
                </Grid>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Typography variant="caption" color="text.secondary">
                    {dict.company.appsCol}
                  </Typography>
                  <Typography variant="body1" className="tabular-nums" sx={{ fontWeight: 600 }}>
                    {toLocaleDigits(detailQuery.data.citizen.activeApplicationCount, language)}
                  </Typography>
                </Grid>
                {detailQuery.data.citizen.authorityNoticeVersion && (
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <Typography variant="caption" color="text.secondary">
                      {dict.company.authorityNoticeVersionLabel}
                    </Typography>
                    <Typography variant="body1" sx={{ fontWeight: 600 }}>
                      {detailQuery.data.citizen.authorityNoticeVersion}
                    </Typography>
                  </Grid>
                )}
              </Grid>
              <Stack spacing={1} sx={{ pt: 1 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {dict.company.appsCol} ({toLocaleDigits(detailQuery.data.cases.total ?? detailQuery.data.cases.items.length, language)})
                </Typography>
                {detailQuery.data.cases.items.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    {dict.company.noLinkedCasesYet}
                  </Typography>
                ) : (
                  detailQuery.data.cases.items.map((caseRow) => (
                    <Stack
                      key={caseRow.applicationId}
                      direction="row"
                      spacing={1}
                      sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        p: 1.25,
                        borderRadius: 1.5,
                        border: '1px solid',
                        borderColor: 'divider',
                      }}
                    >
                      <Typography variant="body2" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, fontWeight: 600 }}>
                        {caseRow.applicationCode}
                      </Typography>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <StatusChip status={caseRow.status} />
                        <Button
                          size="small"
                          variant="text"
                          onClick={() => {
                            setDetailCitizenId(null);
                            setDetailCasesCursor(undefined);
                            navigate(`/portal/applications/${caseRow.applicationId}`);
                          }}
                        >
                          {dict.common.view}
                        </Button>
                      </Stack>
                    </Stack>
                  ))
                )}
                {(detailCasesCursor || detailQuery.data.cases.nextCursor) && (
                  <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                    {detailCasesCursor && (
                      <Button
                        size="small"
                        variant="text"
                        onClick={() => setDetailCasesCursor(undefined)}
                      >
                        {dict.company.resetCasesPage}
                      </Button>
                    )}
                    {detailQuery.data.cases.nextCursor && (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => setDetailCasesCursor(detailQuery.data!.cases.nextCursor)}
                      >
                        {dict.common.next}
                      </Button>
                    )}
                  </Stack>
                )}
              </Stack>
            </Stack>
          ) : null}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button
            variant="outlined"
            onClick={() => {
              setDetailCitizenId(null);
              setDetailCasesCursor(undefined);
            }}
          >
            {dict.common.close}
          </Button>
          {detailQuery.data && (
            <Button
              variant="contained"
              startIcon={<AddCircleOutlineIcon />}
              onClick={() => {
                const targetId = detailQuery.data!.citizen.citizenId;
                setDetailCitizenId(null);
                setDetailCasesCursor(undefined);
                navigate(`/portal/applications/new?citizenId=${encodeURIComponent(targetId)}`);
              }}
            >
              {dict.company.startAppForCitizen}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(toastMessage)}
        autoHideDuration={3000}
        onClose={() => setToastMessage(null)}
        message={toastMessage}
      />
    </Box>
  );
}
