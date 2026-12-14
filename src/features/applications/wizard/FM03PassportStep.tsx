import React, { useMemo } from 'react';
import { Box, Grid } from '@mui/material';
import type { FM03PassportInfo } from '../../../api/contracts/types';
import { SectionHeader } from '../../../design-system/components/FeedbackStates';
import {
  CitizenDateField,
  CitizenRadioGroup,
  CitizenSelectField,
  CitizenTextField,
  type SelectOption,
} from '../../../design-system/components/FormControls';
import { useLocalization } from '../../../localization/i18n';

export function FM03PassportStep({
  value,
  errors,
  disabled,
  onChange,
}: {
  value: FM03PassportInfo;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (next: FM03PassportInfo) => void;
}) {
  const { dict, t } = useLocalization();

  const passportTypeOptions = useMemo<readonly SelectOption<FM03PassportInfo['fm03_passport_type']>[]>(
    () => [
      { value: 'ORDINARY', label: dict.wizard.fm03.typeOrdinary },
      { value: 'OFFICIAL', label: dict.wizard.fm03.typeOfficial },
    ],
    [dict]
  );

  const priorTravelOptions = useMemo<
    readonly SelectOption<FM03PassportInfo['fm03_prior_schengen_serbia_travel']>[]
  >(
    () => [
      { value: 'NO', label: dict.common.no },
      { value: 'YES', label: dict.common.yes },
    ],
    [dict]
  );

  const update = <K extends keyof FM03PassportInfo>(key: K, fieldVal: FM03PassportInfo[K]) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <Box>
      <SectionHeader
        stepNumber="02"
        title={dict.wizard.fm03.heading}
      />
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenTextField
            id="fm03_passport_number"
            label={dict.wizard.fm03.passportNumber}
            required
            uppercase
            disabled={disabled}
            value={value.fm03_passport_number}
            errorText={errors.fm03_passport_number ? t(errors.fm03_passport_number) : undefined}
            onValueChange={(v) => update('fm03_passport_number', v.slice(0, 9))}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenSelectField
            id="fm03_passport_type"
            label={dict.wizard.fm03.passportType}
            required
            disabled={disabled}
            value={value.fm03_passport_type}
            options={passportTypeOptions}
            errorText={errors.fm03_passport_type ? t(errors.fm03_passport_type) : undefined}
            onValueChange={(v) => update('fm03_passport_type', v)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenDateField
            id="fm03_issue_date"
            label={dict.wizard.fm03.issueDate}
            required
            disabled={disabled}
            value={value.fm03_issue_date}
            errorText={errors.fm03_issue_date ? t(errors.fm03_issue_date) : undefined}
            onValueChange={(v) => update('fm03_issue_date', v)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenDateField
            id="fm03_expiry_date"
            label={dict.wizard.fm03.expiryDate}
            required
            disabled={disabled}
            value={value.fm03_expiry_date}
            errorText={errors.fm03_expiry_date ? t(errors.fm03_expiry_date) : undefined}
            onValueChange={(v) => update('fm03_expiry_date', v)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenTextField
            id="fm03_issuing_authority"
            label={dict.wizard.fm03.issuingAuthority}
            disabled={disabled}
            value={value.fm03_issuing_authority}
            onValueChange={(v) => update('fm03_issuing_authority', v)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenTextField
            id="fm03_place_of_issue"
            label={dict.wizard.fm03.placeOfIssue}
            required
            disabled={disabled}
            value={value.fm03_place_of_issue}
            errorText={errors.fm03_place_of_issue ? t(errors.fm03_place_of_issue) : undefined}
            onValueChange={(v) => update('fm03_place_of_issue', v)}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <CitizenRadioGroup
            id="fm03_prior_travel"
            label={dict.wizard.fm03.priorTravel}
            value={value.fm03_prior_schengen_serbia_travel}
            options={priorTravelOptions}
            disabled={disabled}
            errorText={
              errors.fm03_prior_schengen_serbia_travel
                ? t(errors.fm03_prior_schengen_serbia_travel)
                : undefined
            }
            onValueChange={(v) => update('fm03_prior_schengen_serbia_travel', v)}
          />
        </Grid>
        {value.fm03_prior_schengen_serbia_travel === 'YES' && (
          <Grid size={{ xs: 12 }}>
            <CitizenTextField
              id="fm03_prior_travel_details"
              label={dict.wizard.fm03.priorTravelDetails}
              multiline
              minRows={3}
              required
              disabled={disabled}
              value={value.fm03_prior_travel_details}
              errorText={
                errors.fm03_prior_travel_details ? t(errors.fm03_prior_travel_details) : undefined
              }
              onValueChange={(v) => update('fm03_prior_travel_details', v)}
            />
          </Grid>
        )}
      </Grid>
    </Box>
  );
}
