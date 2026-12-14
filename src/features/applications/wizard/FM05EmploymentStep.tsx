import React, { useMemo } from 'react';
import { Box, Grid, Stack } from '@mui/material';
import type { FM05EmploymentInfo, ReferenceDataset } from '../../../api/contracts/types';
import { SectionHeader } from '../../../design-system/components/FeedbackStates';
import {
  CitizenAutocompleteField,
  CitizenNumericField,
  CitizenSelectField,
  CitizenTextField,
  type SelectOption,
} from '../../../design-system/components/FormControls';
import { useLocalization } from '../../../localization/i18n';
import { selectLocalizedText } from '../../../utilities/localizeRecord';

export function FM05EmploymentStep({
  value,
  dataset,
  referenceLoading = false,
  referenceUnavailable = false,
  errors,
  disabled,
  onChange,
}: {
  value: FM05EmploymentInfo;
  dataset: ReferenceDataset;
  referenceLoading?: boolean;
  referenceUnavailable?: boolean;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (next: FM05EmploymentInfo) => void;
}) {
  const { dict, language, t } = useLocalization();

  const educationOptions = useMemo<readonly SelectOption<FM05EmploymentInfo['fm05_education_level']>[]>(
    () => [
      { value: 'SECONDARY', label: dict.wizard.fm05.eduSecondary },
      { value: 'HIGHER_SECONDARY', label: dict.wizard.fm05.eduHigherSecondary },
      { value: 'VOCATIONAL', label: dict.wizard.fm05.eduVocational },
      { value: 'DIPLOMA', label: dict.wizard.fm05.eduDiploma },
      { value: 'BACHELORS', label: dict.wizard.fm05.eduBachelors },
      { value: 'MASTERS', label: dict.wizard.fm05.eduMasters },
    ],
    [dict]
  );

  const tradeOptions = useMemo<readonly SelectOption[]>(
    () =>
      dataset.trades.map((tr) => ({
        value: tr.code,
        label: selectLocalizedText(language, {
          en: tr.labelEn,
          bn: tr.labelBn,
          sr: tr.labelSr,
        }),
      })),
    [dataset.trades, language]
  );

  const cityOptions = useMemo<readonly SelectOption[]>(
    () =>
      dataset.serbiaCities.map((city) => ({
        value: city.code,
        label: selectLocalizedText(language, {
          en: city.labelEn,
          bn: city.labelBn,
          sr: city.labelSr,
        }),
      })),
    [dataset.serbiaCities, language]
  );

  const update = <K extends keyof FM05EmploymentInfo>(key: K, fieldVal: FM05EmploymentInfo[K]) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <Stack spacing={4}>
      <Box>
        <SectionHeader
          stepNumber="04"
          title={dict.wizard.fm05.heading}
          subtitle={dict.wizard.fm05.backgroundSection}
        />
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenSelectField
              id="fm05_education_level"
              label={dict.wizard.fm05.education}
              required
              disabled={disabled}
              value={value.fm05_education_level}
              options={educationOptions}
              errorText={errors.fm05_education_level ? t(errors.fm05_education_level) : undefined}
              onValueChange={(v) => update('fm05_education_level', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenAutocompleteField
              id="fm05_primary_trade"
              label={dict.wizard.fm05.trade}
              placeholder={dict.reference.searchPlaceholder}
              required
              disabled={disabled}
              loading={referenceLoading}
              isUnavailable={referenceUnavailable || (!referenceLoading && tradeOptions.length === 0)}
              loadingText={dict.reference.loadingOptions}
              noOptionsText={dict.reference.emptyOptions}
              unavailableText={dict.reference.unavailableOptions}
              invalidSavedValueText={dict.reference.invalidSavedValue}
              value={value.fm05_primary_trade}
              options={tradeOptions}
              errorText={errors.fm05_primary_trade ? t(errors.fm05_primary_trade) : undefined}
              onValueChange={(v) => update('fm05_primary_trade', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenNumericField
              id="fm05_experience_years"
              label={dict.wizard.fm05.experienceYears}
              required
              disabled={disabled}
              min={0}
              max={45}
              value={value.fm05_experience_years}
              errorText={errors.fm05_experience_years ? t(errors.fm05_experience_years) : undefined}
              onValueChange={(v) => update('fm05_experience_years', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField
              id="fm05_current_occupation"
              label={dict.wizard.fm05.currentOccupation}
              required
              disabled={disabled}
              value={value.fm05_current_occupation}
              errorText={
                errors.fm05_current_occupation ? t(errors.fm05_current_occupation) : undefined
              }
              onValueChange={(v) => update('fm05_current_occupation', v)}
            />
          </Grid>
        </Grid>
      </Box>

      <Box>
        <SectionHeader title={dict.wizard.fm05.employerSection} />
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField
              id="fm05_serbia_employer_name"
              label={dict.wizard.fm05.employerName}
              required
              disabled={disabled}
              value={value.fm05_serbia_employer_name}
              errorText={
                errors.fm05_serbia_employer_name ? t(errors.fm05_serbia_employer_name) : undefined
              }
              onValueChange={(v) => update('fm05_serbia_employer_name', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenAutocompleteField
              id="fm05_serbia_employer_city"
              label={dict.wizard.fm05.employerCity}
              placeholder={dict.reference.searchPlaceholder}
              required
              disabled={disabled}
              loading={referenceLoading}
              isUnavailable={referenceUnavailable || (!referenceLoading && cityOptions.length === 0)}
              loadingText={dict.reference.loadingOptions}
              noOptionsText={dict.reference.emptyOptions}
              unavailableText={dict.reference.unavailableOptions}
              invalidSavedValueText={dict.reference.invalidSavedValue}
              value={value.fm05_serbia_employer_city}
              options={cityOptions}
              errorText={
                errors.fm05_serbia_employer_city ? t(errors.fm05_serbia_employer_city) : undefined
              }
              onValueChange={(v) => update('fm05_serbia_employer_city', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField
              id="fm05_job_title_serbia"
              label={dict.wizard.fm05.jobTitleSerbia}
              required
              disabled={disabled}
              value={value.fm05_job_title_serbia}
              errorText={errors.fm05_job_title_serbia ? t(errors.fm05_job_title_serbia) : undefined}
              onValueChange={(v) => update('fm05_job_title_serbia', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField
              id="fm05_contract_reference"
              label={dict.wizard.fm05.contractRef}
              required
              disabled={disabled}
              value={value.fm05_contract_reference}
              errorText={
                errors.fm05_contract_reference ? t(errors.fm05_contract_reference) : undefined
              }
              onValueChange={(v) => update('fm05_contract_reference', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenNumericField
              id="fm05_expected_monthly_salary_eur"
              label={dict.wizard.fm05.salaryEur}
              required
              disabled={disabled}
              min={400}
              value={value.fm05_expected_monthly_salary_eur}
              errorText={
                errors.fm05_expected_monthly_salary_eur
                  ? t(errors.fm05_expected_monthly_salary_eur)
                  : undefined
              }
              onValueChange={(v) => update('fm05_expected_monthly_salary_eur', v)}
            />
          </Grid>
        </Grid>
      </Box>
    </Stack>
  );
}
