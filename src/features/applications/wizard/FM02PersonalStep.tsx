import React from 'react';
import { Grid, MenuItem, TextField, Typography } from '@mui/material';
import type { FM02PersonalInfo, ReferenceOption } from '../../../api/contracts/types';
import { useLocalization } from '../../../localization/i18n';
import { selectLocalizedText } from '../../../utilities/localizeRecord';

const FALLBACK_NATIONALITIES: readonly ReferenceOption[] = [
  {
    code: 'BD',
    labelEn: 'Bangladesh (Bangladeshi)',
    labelBn: 'বাংলাদেশ (বাংলাদেশি)',
    labelSr: 'Бангладеш (бангладешки)',
  },
];

export function FM02PersonalStep({
  value,
  nationalities,
  errors,
  disabled,
  onChange,
}: {
  value: FM02PersonalInfo;
  nationalities?: readonly ReferenceOption[];
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (next: FM02PersonalInfo) => void;
}) {
  const { dict, language, t } = useLocalization();
  const nationalityOptions = nationalities && nationalities.length > 0 ? nationalities : FALLBACK_NATIONALITIES;
  const rawNat = value.fm02_nationality === 'Bangladeshi' ? 'BD' : value.fm02_nationality;
  const selectedNationality = nationalityOptions.some((opt) => opt.code === rawNat) ? rawNat : 'BD';

  const update = <K extends keyof FM02PersonalInfo>(key: K, fieldVal: FM02PersonalInfo[K]) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <>
      <Typography variant="h6" sx={{ mb: 2.5 }}>
        {dict.wizard.fm02.heading}
      </Typography>
      <Grid container spacing={2.25}>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            id="fm02_full_name_en"
            label={dict.wizard.fm02.fullNameEn}
            required
            disabled={disabled}
            value={value.fm02_full_name_en}
            error={Boolean(errors.fm02_full_name_en)}
            helperText={errors.fm02_full_name_en ? t(errors.fm02_full_name_en) : undefined}
            onChange={(e) => update('fm02_full_name_en', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            id="fm02_full_name_bn"
            label={dict.wizard.fm02.fullNameBn}
            required
            disabled={disabled}
            value={value.fm02_full_name_bn}
            error={Boolean(errors.fm02_full_name_bn)}
            helperText={errors.fm02_full_name_bn ? t(errors.fm02_full_name_bn) : undefined}
            onChange={(e) => update('fm02_full_name_bn', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            id="fm02_father_name"
            label={dict.wizard.fm02.fatherName}
            required
            disabled={disabled}
            value={value.fm02_father_name}
            error={Boolean(errors.fm02_father_name)}
            helperText={errors.fm02_father_name ? t(errors.fm02_father_name) : undefined}
            onChange={(e) => update('fm02_father_name', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            id="fm02_mother_name"
            label={dict.wizard.fm02.motherName}
            required
            disabled={disabled}
            value={value.fm02_mother_name}
            error={Boolean(errors.fm02_mother_name)}
            helperText={errors.fm02_mother_name ? t(errors.fm02_mother_name) : undefined}
            onChange={(e) => update('fm02_mother_name', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            id="fm02_date_of_birth"
            label={dict.wizard.fm02.dob}
            type="date"
            required
            disabled={disabled}
            slotProps={{ inputLabel: { shrink: true } }}
            value={value.fm02_date_of_birth}
            error={Boolean(errors.fm02_date_of_birth)}
            helperText={errors.fm02_date_of_birth ? t(errors.fm02_date_of_birth) : undefined}
            onChange={(e) => update('fm02_date_of_birth', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            select
            id="fm02_gender"
            label={dict.wizard.fm02.gender}
            required
            disabled={disabled}
            value={value.fm02_gender}
            error={Boolean(errors.fm02_gender)}
            helperText={errors.fm02_gender ? t(errors.fm02_gender) : undefined}
            onChange={(e) => update('fm02_gender', e.target.value as FM02PersonalInfo['fm02_gender'])}
          >
            <MenuItem value="MALE">{dict.wizard.fm02.genderMale}</MenuItem>
            <MenuItem value="FEMALE">{dict.wizard.fm02.genderFemale}</MenuItem>
            <MenuItem value="OTHER">{dict.wizard.fm02.genderOther}</MenuItem>
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            select
            id="fm02_marital_status"
            label={dict.wizard.fm02.maritalStatus}
            required
            disabled={disabled}
            value={value.fm02_marital_status}
            error={Boolean(errors.fm02_marital_status)}
            helperText={errors.fm02_marital_status ? t(errors.fm02_marital_status) : undefined}
            onChange={(e) =>
              update('fm02_marital_status', e.target.value as FM02PersonalInfo['fm02_marital_status'])
            }
          >
            <MenuItem value="SINGLE">{dict.wizard.fm02.maritalSingle}</MenuItem>
            <MenuItem value="MARRIED">{dict.wizard.fm02.maritalMarried}</MenuItem>
            <MenuItem value="DIVORCED">{dict.wizard.fm02.maritalDivorced}</MenuItem>
            <MenuItem value="WIDOWED">{dict.wizard.fm02.maritalWidowed}</MenuItem>
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            select
            id="fm02_nationality"
            label={dict.wizard.fm02.nationality}
            required
            disabled={disabled}
            value={selectedNationality}
            error={Boolean(errors.fm02_nationality)}
            helperText={errors.fm02_nationality ? t(errors.fm02_nationality) : undefined}
            onChange={(e) => update('fm02_nationality', e.target.value)}
          >
            {nationalityOptions.map((option) => (
              <MenuItem key={option.code} value={option.code}>
                {selectLocalizedText(language, {
                  en: option.labelEn,
                  bn: option.labelBn,
                  sr: option.labelSr,
                })}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            id="fm02_nid_number"
            label={dict.wizard.fm02.nidNumber}
            required
            disabled={disabled}
            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            value={value.fm02_nid_number}
            error={Boolean(errors.fm02_nid_number)}
            helperText={errors.fm02_nid_number ? t(errors.fm02_nid_number) : undefined}
            onChange={(e) => update('fm02_nid_number', e.target.value.replace(/\D/g, '').slice(0, 17))}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            id="fm02_birth_reg_number"
            label={dict.wizard.fm02.birthReg}
            disabled={disabled}
            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            value={value.fm02_birth_reg_number}
            onChange={(e) => update('fm02_birth_reg_number', e.target.value.replace(/\D/g, '').slice(0, 17))}
          />
        </Grid>
      </Grid>
    </>
  );
}
