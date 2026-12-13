import React from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Divider,
  FormControlLabel,
  FormHelperText,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import type {
  ApplicationDocument,
  ApplicationFormData,
  FM07DeclarationInfo,
  ReferenceDataset,
} from '../../../api/contracts/types';
import { useLocalization } from '../../../localization/i18n';
import { StatusChip } from '../../../design-system/components/StatusChip';
import { formatCurrencyEur } from '../../../utilities/format';
import { selectLocalizedText } from '../../../utilities/localizeRecord';

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <Grid size={{ xs: 12, sm: 6 }}>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {value || '—'}
      </Typography>
    </Grid>
  );
}

export function FM07ReviewSubmitStep({
  formData,
  documents,
  dataset,
  errors,
  disabled,
  onJumpToStep,
  onChangeDeclaration,
}: {
  formData: ApplicationFormData;
  documents: readonly ApplicationDocument[];
  dataset: ReferenceDataset;
  errors: Record<string, string>;
  disabled: boolean;
  onJumpToStep: (stepIndex: number) => void;
  onChangeDeclaration: (next: FM07DeclarationInfo) => void;
}) {
  const { dict, language, t } = useLocalization();

  const getDiv = (code: string) => {
    const f = dataset.divisions.find((d) => d.code === code);
    return f ? selectLocalizedText(language, { en: f.nameEn, bn: f.nameBn, sr: f.nameSr }) : code;
  };
  const getDis = (code: string) => {
    const f = dataset.districts.find((d) => d.code === code);
    return f ? selectLocalizedText(language, { en: f.nameEn, bn: f.nameBn, sr: f.nameSr }) : code;
  };
  const getNationality = (codeOrLabel: string) => {
    const normalized = codeOrLabel === 'Bangladeshi' ? 'BD' : codeOrLabel;
    const f = dataset.nationalities?.find(
      (n) => n.code === normalized || n.labelEn === codeOrLabel
    );
    return f
      ? selectLocalizedText(language, { en: f.labelEn, bn: f.labelBn, sr: f.labelSr })
      : codeOrLabel;
  };
  const getTrade = (code: string) => {
    const f = dataset.trades.find((tr) => tr.code === code);
    return f
      ? selectLocalizedText(language, { en: f.labelEn, bn: f.labelBn, sr: f.labelSr })
      : code;
  };
  const getCity = (code: string) => {
    const f = dataset.serbiaCities.find((c) => c.code === code);
    return f
      ? selectLocalizedText(language, { en: f.labelEn, bn: f.labelBn, sr: f.labelSr })
      : code;
  };

  const errorCount = Object.keys(errors).length;

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h6">{dict.wizard.fm07.heading}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {dict.wizard.fm07.subtitle}
        </Typography>
      </Box>

      {errorCount > 0 && <Alert severity="error">{dict.wizard.fm07.completeRequiredAlert}</Alert>}

      {/* FM02 Summary */}
      <Box>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between",  mb: 1.5 }}>
          <Typography variant="subtitle1">{dict.wizard.fm02.heading}</Typography>
          {!disabled && (
            <Button size="small" onClick={() => onJumpToStep(0)}>
              {dict.wizard.fm07.editSection}
            </Button>
          )}
        </Stack>
        <Grid container spacing={1.5}>
          <ReviewRow label={dict.wizard.fm02.fullNameEn} value={formData.fm02.fm02_full_name_en} />
          <ReviewRow label={dict.wizard.fm02.fullNameBn} value={formData.fm02.fm02_full_name_bn} />
          <ReviewRow label={dict.wizard.fm02.fatherName} value={formData.fm02.fm02_father_name} />
          <ReviewRow label={dict.wizard.fm02.motherName} value={formData.fm02.fm02_mother_name} />
          <ReviewRow label={dict.wizard.fm02.dob} value={formData.fm02.fm02_date_of_birth} />
          <ReviewRow
            label={dict.wizard.fm02.nationality}
            value={getNationality(formData.fm02.fm02_nationality)}
          />
          <ReviewRow label={dict.wizard.fm02.nidNumber} value={formData.fm02.fm02_nid_number} />
        </Grid>
      </Box>

      <Divider />

      {/* FM03 Summary */}
      <Box>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between",  mb: 1.5 }}>
          <Typography variant="subtitle1">{dict.wizard.fm03.heading}</Typography>
          {!disabled && (
            <Button size="small" onClick={() => onJumpToStep(1)}>
              {dict.wizard.fm07.editSection}
            </Button>
          )}
        </Stack>
        <Grid container spacing={1.5}>
          <ReviewRow label={dict.wizard.fm03.passportNumber} value={formData.fm03.fm03_passport_number} />
          <ReviewRow label={dict.wizard.fm03.placeOfIssue} value={formData.fm03.fm03_place_of_issue} />
          <ReviewRow label={dict.wizard.fm03.issueDate} value={formData.fm03.fm03_issue_date} />
          <ReviewRow label={dict.wizard.fm03.expiryDate} value={formData.fm03.fm03_expiry_date} />
        </Grid>
      </Box>

      <Divider />

      {/* FM04 Summary */}
      <Box>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between",  mb: 1.5 }}>
          <Typography variant="subtitle1">{dict.wizard.fm04.heading}</Typography>
          {!disabled && (
            <Button size="small" onClick={() => onJumpToStep(2)}>
              {dict.wizard.fm07.editSection}
            </Button>
          )}
        </Stack>
        <Grid container spacing={1.5}>
          <ReviewRow label={dict.wizard.fm04.mobile} value={formData.fm04.fm04_mobile_number} />
          <ReviewRow label={dict.wizard.fm04.email} value={formData.fm04.fm04_email} />
          <ReviewRow
            label={dict.wizard.fm04.presentHeading}
            value={[
              formData.fm04.fm04_present_address_line,
              getDis(formData.fm04.fm04_present_district),
              getDiv(formData.fm04.fm04_present_division),
              formData.fm04.fm04_present_postal_code,
            ]
              .filter(Boolean)
              .join(', ')}
          />
          <ReviewRow
            label={dict.wizard.fm04.emergencyName}
            value={`${formData.fm04.fm04_emergency_contact_name} (${formData.fm04.fm04_emergency_contact_phone})`}
          />
        </Grid>
      </Box>

      <Divider />

      {/* FM05 Summary */}
      <Box>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between",  mb: 1.5 }}>
          <Typography variant="subtitle1">{dict.wizard.fm05.heading}</Typography>
          {!disabled && (
            <Button size="small" onClick={() => onJumpToStep(3)}>
              {dict.wizard.fm07.editSection}
            </Button>
          )}
        </Stack>
        <Grid container spacing={1.5}>
          <ReviewRow label={dict.wizard.fm05.trade} value={getTrade(formData.fm05.fm05_primary_trade)} />
          <ReviewRow label={dict.wizard.fm05.employerName} value={formData.fm05.fm05_serbia_employer_name} />
          <ReviewRow label={dict.wizard.fm05.employerCity} value={getCity(formData.fm05.fm05_serbia_employer_city)} />
          <ReviewRow label={dict.wizard.fm05.jobTitleSerbia} value={formData.fm05.fm05_job_title_serbia} />
          <ReviewRow label={dict.wizard.fm05.contractRef} value={formData.fm05.fm05_contract_reference} />
          <ReviewRow
            label={dict.wizard.fm05.salaryEur}
            value={
              formData.fm05.fm05_expected_monthly_salary_eur
                ? formatCurrencyEur(Number(formData.fm05.fm05_expected_monthly_salary_eur), language)
                : '—'
            }
          />
        </Grid>
      </Box>

      <Divider />

      {/* FM06 Document Summary */}
      <Box>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between",  mb: 1.5 }}>
          <Typography variant="subtitle1">{dict.wizard.fm06.heading}</Typography>
          {!disabled && (
            <Button size="small" onClick={() => onJumpToStep(4)}>
              {dict.wizard.fm07.editSection}
            </Button>
          )}
        </Stack>
        <Stack spacing={1}>
          {dataset.documentSlots.map((slot) => {
            const doc = documents.find((d) => d.slotCode === slot.slotCode);
            return (
              <Stack
                key={slot.slotCode}
                direction="row"
                spacing={2}
               sx={{ alignItems: "center", justifyContent: "space-between" }}>
                <Typography variant="body2">
                  {dict.wizard.fm06.slots[slot.slotCode]}{' '}
                  {doc ? `(${doc.fileName})` : ''}
                </Typography>
                <StatusChip status={doc ? doc.status : 'MISSING'} />
              </Stack>
            );
          })}
        </Stack>
      </Box>

      <Divider />

      {/* Declarations */}
      <Box>
        <Typography variant="subtitle1" sx={{ mb: 1.5 }}>
          {dict.wizard.fm07.declarationHeading}
        </Typography>
        <Stack spacing={1}>
          <Box>
            <FormControlLabel
              control={
                <Checkbox
                  id="fm07_accuracy_confirmed"
                  checked={formData.fm07.fm07_accuracy_confirmed}
                  disabled={disabled}
                  onChange={(e) =>
                    onChangeDeclaration({
                      ...formData.fm07,
                      fm07_accuracy_confirmed: e.target.checked,
                    })
                  }
                />
              }
              label={<Typography variant="body2">{dict.wizard.fm07.accuracyConfirm}</Typography>}
            />
            {errors.fm07_accuracy_confirmed && (
              <FormHelperText error sx={{ ml: 4 }}>
                {t(errors.fm07_accuracy_confirmed)}
              </FormHelperText>
            )}
          </Box>
          <Box>
            <FormControlLabel
              control={
                <Checkbox
                  id="fm07_terms_accepted"
                  checked={formData.fm07.fm07_terms_accepted}
                  disabled={disabled}
                  onChange={(e) =>
                    onChangeDeclaration({
                      ...formData.fm07,
                      fm07_terms_accepted: e.target.checked,
                    })
                  }
                />
              }
              label={<Typography variant="body2">{dict.wizard.fm07.termsAccept}</Typography>}
            />
            {errors.fm07_terms_accepted && (
              <FormHelperText error sx={{ ml: 4 }}>
                {t(errors.fm07_terms_accepted)}
              </FormHelperText>
            )}
          </Box>
          <Box>
            <FormControlLabel
              control={
                <Checkbox
                  id="fm07_privacy_acknowledged"
                  checked={formData.fm07.fm07_privacy_acknowledged}
                  disabled={disabled}
                  onChange={(e) =>
                    onChangeDeclaration({
                      ...formData.fm07,
                      fm07_privacy_acknowledged: e.target.checked,
                    })
                  }
                />
              }
              label={<Typography variant="body2">{dict.wizard.fm07.privacyAck}</Typography>}
            />
            {errors.fm07_privacy_acknowledged && (
              <FormHelperText error sx={{ ml: 4 }}>
                {t(errors.fm07_privacy_acknowledged)}
              </FormHelperText>
            )}
          </Box>
        </Stack>
      </Box>
    </Stack>
  );
}
