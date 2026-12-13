import React from 'react';
import { Grid, MenuItem, TextField, Typography } from '@mui/material';
import type { FM05EmploymentInfo, ReferenceDataset } from '../../../api/contracts/types';
import { useLocalization } from '../../../localization/i18n';
import { selectLocalizedText } from '../../../utilities/localizeRecord';

export function FM05EmploymentStep({
  value,
  dataset,
  errors,
  disabled,
  onChange,
}: {
  value: FM05EmploymentInfo;
  dataset: ReferenceDataset;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (next: FM05EmploymentInfo) => void;
}) {
  const { dict, language, t } = useLocalization();

  const update = <K extends keyof FM05EmploymentInfo>(key: K, fieldVal: FM05EmploymentInfo[K]) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <>
      <Typography variant="h6" sx={{ mb: 2.5 }}>
        {dict.wizard.fm05.heading}
      </Typography>
      <Grid container spacing={2.25}>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            select
            id="fm05_education_level"
            label={dict.wizard.fm05.education}
            required
            disabled={disabled}
            value={value.fm05_education_level}
            error={Boolean(errors.fm05_education_level)}
            helperText={errors.fm05_education_level ? t(errors.fm05_education_level) : undefined}
            onChange={(e) =>
              update(
                'fm05_education_level',
                e.target.value as FM05EmploymentInfo['fm05_education_level']
              )
            }
          >
            <MenuItem value="SECONDARY">{dict.wizard.fm05.eduSecondary}</MenuItem>
            <MenuItem value="HIGHER_SECONDARY">{dict.wizard.fm05.eduHigherSecondary}</MenuItem>
            <MenuItem value="VOCATIONAL">{dict.wizard.fm05.eduVocational}</MenuItem>
            <MenuItem value="DIPLOMA">{dict.wizard.fm05.eduDiploma}</MenuItem>
            <MenuItem value="BACHELORS">{dict.wizard.fm05.eduBachelors}</MenuItem>
            <MenuItem value="MASTERS">{dict.wizard.fm05.eduMasters}</MenuItem>
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            select
            id="fm05_primary_trade"
            label={dict.wizard.fm05.trade}
            required
            disabled={disabled}
            value={value.fm05_primary_trade}
            error={Boolean(errors.fm05_primary_trade)}
            helperText={errors.fm05_primary_trade ? t(errors.fm05_primary_trade) : undefined}
            onChange={(e) => update('fm05_primary_trade', e.target.value)}
          >
            {dataset.trades.map((tr) => (
              <MenuItem key={tr.code} value={tr.code}>
                {selectLocalizedText(language, {
                  en: tr.labelEn,
                  bn: tr.labelBn,
                  sr: tr.labelSr,
                })}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            id="fm05_experience_years"
            label={dict.wizard.fm05.experienceYears}
            type="number"
            required
            disabled={disabled}
            slotProps={{ htmlInput: { min: 0, max: 45 } }}
            value={value.fm05_experience_years}
            error={Boolean(errors.fm05_experience_years)}
            helperText={errors.fm05_experience_years ? t(errors.fm05_experience_years) : undefined}
            onChange={(e) => update('fm05_experience_years', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 8 }}>
          <TextField
            id="fm05_current_occupation"
            label={dict.wizard.fm05.currentOccupation}
            required
            disabled={disabled}
            value={value.fm05_current_occupation}
            error={Boolean(errors.fm05_current_occupation)}
            helperText={
              errors.fm05_current_occupation ? t(errors.fm05_current_occupation) : undefined
            }
            onChange={(e) => update('fm05_current_occupation', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            id="fm05_serbia_employer_name"
            label={dict.wizard.fm05.employerName}
            required
            disabled={disabled}
            value={value.fm05_serbia_employer_name}
            error={Boolean(errors.fm05_serbia_employer_name)}
            helperText={
              errors.fm05_serbia_employer_name ? t(errors.fm05_serbia_employer_name) : undefined
            }
            onChange={(e) => update('fm05_serbia_employer_name', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            select
            id="fm05_serbia_employer_city"
            label={dict.wizard.fm05.employerCity}
            required
            disabled={disabled}
            value={value.fm05_serbia_employer_city}
            error={Boolean(errors.fm05_serbia_employer_city)}
            helperText={
              errors.fm05_serbia_employer_city ? t(errors.fm05_serbia_employer_city) : undefined
            }
            onChange={(e) => update('fm05_serbia_employer_city', e.target.value)}
          >
            {dataset.serbiaCities.map((city) => (
              <MenuItem key={city.code} value={city.code}>
                {selectLocalizedText(language, {
                  en: city.labelEn,
                  bn: city.labelBn,
                  sr: city.labelSr,
                })}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField
            id="fm05_job_title_serbia"
            label={dict.wizard.fm05.jobTitleSerbia}
            required
            disabled={disabled}
            value={value.fm05_job_title_serbia}
            error={Boolean(errors.fm05_job_title_serbia)}
            helperText={errors.fm05_job_title_serbia ? t(errors.fm05_job_title_serbia) : undefined}
            onChange={(e) => update('fm05_job_title_serbia', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField
            id="fm05_contract_reference"
            label={dict.wizard.fm05.contractRef}
            required
            disabled={disabled}
            value={value.fm05_contract_reference}
            error={Boolean(errors.fm05_contract_reference)}
            helperText={
              errors.fm05_contract_reference ? t(errors.fm05_contract_reference) : undefined
            }
            onChange={(e) => update('fm05_contract_reference', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField
            id="fm05_expected_monthly_salary_eur"
            label={dict.wizard.fm05.salaryEur}
            type="number"
            required
            disabled={disabled}
            slotProps={{ htmlInput: { min: 400 } }}
            value={value.fm05_expected_monthly_salary_eur}
            error={Boolean(errors.fm05_expected_monthly_salary_eur)}
            helperText={
              errors.fm05_expected_monthly_salary_eur
                ? t(errors.fm05_expected_monthly_salary_eur)
                : undefined
            }
            onChange={(e) => update('fm05_expected_monthly_salary_eur', e.target.value)}
          />
        </Grid>
      </Grid>
    </>
  );
}
