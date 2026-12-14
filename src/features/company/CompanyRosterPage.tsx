import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { PersonAddAlt1Outlined as PersonAddAlt1OutlinedIcon } from '@mui/icons-material';
import { AddCircleOutlined as AddCircleOutlineIcon } from '@mui/icons-material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { citizenApi } from '../../api/endpoints/citizenApi';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocalization } from '../../localization/i18n';
import { ErrorState, LoadingSkeleton, PageHeader } from '../../design-system/components/FeedbackStates';
import { DataTable, type DataTableColumn } from '../../design-system/components/DataTable';
import {
  CitizenNumericField,
  CitizenPhoneField,
  CitizenSelectField,
  CitizenTextField,
  type SelectOption,
} from '../../design-system/components/FormControls';
import { StatusChip } from '../../design-system/components/StatusChip';
import {
  formatUserFacingApiError,
  reportClientDiagnostic,
} from '../../api/contracts/runtimeValidators';
import type { CompanyRosterCitizen } from '../../api/contracts/types';
import { createIdempotencyKey, toLocaleDigits } from '../../utilities/format';
import { selectDisplayName, selectLocalizedText } from '../../utilities/localizeRecord';
import { isValidBdPhone, isValidEmail, isValidNid, isValidPassport } from '../../utilities/validation';
import { DESIGN_TOKENS } from '../../design-system/tokens/tokens';

export function CompanyRosterPage() {
  const { user, accessToken } = useAuth();
  const { dict, language } = useLocalization();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [addOpen, setAddOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [fullNameEn, setFullNameEn] = useState('');
  const [fullNameBn, setFullNameBn] = useState('');
  const [passportNumber, setPassportNumber] = useState('');
  const [nidNumber, setNidNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [tradeCategory, setTradeCategory] = useState('');

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const resetDialogState = () => {
    setAddOpen(false);
    setFullNameEn('');
    setFullNameBn('');
    setPassportNumber('');
    setNidNumber('');
    setPhone('');
    setEmail('');
    setTradeCategory('');
    setFormError(null);
    setFieldErrors({});
  };

  const rosterQuery = useQuery({
    queryKey: ['company-roster', user?.companyId],
    queryFn: ({ signal }) => citizenApi.listCompanyRoster(accessToken, signal),
    enabled: Boolean(accessToken),
  });

  const refQuery = useQuery({
    queryKey: ['reference-datasets', language, user?.userId],
    queryFn: ({ signal }) => citizenApi.getReferenceDatasets(signal, language, accessToken),
    enabled: Boolean(accessToken),
  });

  const addMutation = useMutation({
    mutationFn: () =>
      citizenApi.addCompanyRosterCitizen(
        accessToken,
        { fullNameEn, fullNameBn, passportNumber, nidNumber, phone, email, tradeCategory },
        createIdempotencyKey('roster')
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['company-roster'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      resetDialogState();
    },
    onError: (err) => {
      reportClientDiagnostic('CompanyRosterPage.addCitizen', err);
      setFormError(formatUserFacingApiError(err, dict));
    },
  });

  const handleAddSubmit = (e: React.FormEvent) => {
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
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }
    addMutation.mutate();
  };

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
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {selectDisplayName(language, row.fullNameEn, row.fullNameBn)}
            </Typography>
            <Typography variant="caption" color="text.secondary">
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
            {row.passportNumber}
          </Typography>
        ),
      },
      {
        id: 'trade',
        label: dict.company.tradeCol,
        render: (row) => <Typography variant="body2">{getTradeLabel(row.tradeCategory)}</Typography>,
      },
      {
        id: 'claimCode',
        label: dict.company.claimCodeCol,
        render: (row) => (
          <Typography variant="body2" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont, whiteSpace: 'nowrap' }}>
            {row.claimCode ?? '—'}
          </Typography>
        ),
      },
      {
        id: 'claimStatus',
        label: dict.company.claimStatusCol,
        render: (row) => <StatusChip status={row.claimStatus} />,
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
          <Button
            size="small"
            variant="contained"
            startIcon={<AddCircleOutlineIcon />}
            onClick={() => navigate(`/portal/applications/new?citizenId=${encodeURIComponent(row.citizenId)}`)}
          >
            {dict.company.startAppForCitizen}
          </Button>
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
            onClick={() => setAddOpen(true)}
          >
            {dict.company.addCitizenBtn}
          </Button>
        }
      />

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
          searchAccessor={(row) => `${row.fullNameEn} ${row.fullNameBn} ${row.passportNumber} ${row.claimCode ?? ''}`}
          filterLabel={dict.company.claimStatusCol}
          filterAccessor={(row) => row.claimStatus}
          filterOptions={[
            { value: 'UNCLAIMED', label: dict.status.UNCLAIMED },
            { value: 'CLAIMED', label: dict.status.CLAIMED },
          ]}
          emptyTitle={dict.company.emptyRosterTitle}
          emptyDescription={dict.company.emptyRosterDesc}
          emptyAction={
            <Button variant="contained" onClick={() => setAddOpen(true)}>
              {dict.company.addCitizenBtn}
            </Button>
          }
          renderMobileCard={(row) => (
            <Stack spacing={1.25}>
              <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {selectDisplayName(language, row.fullNameEn, row.fullNameBn)}
                </Typography>
                <StatusChip status={row.claimStatus} />
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ fontFamily: DESIGN_TOKENS.typography.monoFont }}>
                {row.passportNumber} · {row.claimCode}
              </Typography>
              <Box>
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => navigate(`/portal/applications/new?citizenId=${encodeURIComponent(row.citizenId)}`)}
                >
                  {dict.company.startAppForCitizen}
                </Button>
              </Box>
            </Stack>
          )}
        />
      )}

      <Dialog open={addOpen} onClose={resetDialogState} maxWidth="sm" fullWidth>
        <DialogTitle>{dict.company.addCitizenDialogTitle}</DialogTitle>
        <Box component="form" onSubmit={handleAddSubmit} noValidate>
          <DialogContent dividers>
            <Stack spacing={2}>
              {formError && <Alert severity="error">{formError}</Alert>}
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
              <CitizenTextField
                id="roster-full-name-bn"
                label={dict.auth.fullNameBnLabel}
                value={fullNameBn}
                onValueChange={setFullNameBn}
              />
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
              <CitizenSelectField
                id="roster-trade"
                label={dict.company.tradeCol}
                required
                value={tradeCategory}
                options={tradeOptions}
                errorText={fieldErrors.tradeCategory}
                onValueChange={(val) => {
                  setTradeCategory(val);
                  clearFieldError('tradeCategory');
                }}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button variant="outlined" onClick={resetDialogState}>
              {dict.common.cancel}
            </Button>
            <Button type="submit" variant="contained" disabled={addMutation.isPending}>
              {dict.company.addCitizenBtn}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  );
}
