import React, { useMemo } from 'react';
import { Box, Grid, Stack } from '@mui/material';
import type { FM02PersonalInfo, ReferenceOption } from '../../../api/contracts/types';
import { SectionHeader } from '../../../design-system/components/FeedbackStates';
import {
  CitizenAutocompleteField,
  CitizenDateField,
  CitizenNumericField,
  CitizenSelectField,
  CitizenTextField,
  type SelectOption,
} from '../../../design-system/components/FormControls';
import { useLocalization } from '../../../localization/i18n';
import { selectLocalizedText } from '../../../utilities/localizeRecord';

export function FM02PersonalStep({
  value,
  nationalities,
  referenceLoading = false,
  referenceUnavailable = false,
  errors,
  disabled,
  onChange,
}: {
  value: FM02PersonalInfo;
  nationalities?: readonly ReferenceOption[];
  referenceLoading?: boolean;
  referenceUnavailable?: boolean;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (next: FM02PersonalInfo) => void;
}) {
  const { dict, language, t } = useLocalization();
  const nationalityOptionsRaw = nationalities ?? [];

  const nationalitySelectOptions = useMemo<readonly SelectOption[]>(
    () =>
      nationalityOptionsRaw.map((option) => ({
        value: option.code,
        label: selectLocalizedText(language, {
          en: option.labelEn,
          bn: option.labelBn,
          sr: option.labelSr,
        }),
      })),
    [nationalityOptionsRaw, language]
  );

  const genderOptions = useMemo<readonly SelectOption<FM02PersonalInfo['fm02_gender']>[]>(
    () => [
      { value: 'MALE', label: dict.wizard.fm02.genderMale },
      { value: 'FEMALE', label: dict.wizard.fm02.genderFemale },
      { value: 'OTHER', label: dict.wizard.fm02.genderOther },
    ],
    [dict]
  );

  const maritalOptions = useMemo<readonly SelectOption<FM02PersonalInfo['fm02_marital_status']>[]>(
    () => [
      { value: 'SINGLE', label: dict.wizard.fm02.maritalSingle },
      { value: 'MARRIED', label: dict.wizard.fm02.maritalMarried },
      { value: 'DIVORCED', label: dict.wizard.fm02.maritalDivorced },
      { value: 'WIDOWED', label: dict.wizard.fm02.maritalWidowed },
    ],
    [dict]
  );

  const update = <K extends keyof FM02PersonalInfo>(key: K, fieldVal: FM02PersonalInfo[K]) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <Stack spacing={4}>
      <Box>
        <SectionHeader
          stepNumber="01"
          title={dict.wizard.fm02.heading}
          subtitle={dict.wizard.fm02.identitySection}
        />
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField
              id="fm02_full_name_en"
              label={dict.wizard.fm02.fullNameEn}
              required
              disabled={disabled}
              value={value.fm02_full_name_en}
              errorText={errors.fm02_full_name_en ? t(errors.fm02_full_name_en) : undefined}
              onValueChange={(v) => update('fm02_full_name_en', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField
              id="fm02_full_name_bn"
              label={dict.wizard.fm02.fullNameBn}
              required
              disabled={disabled}
              value={value.fm02_full_name_bn}
              errorText={errors.fm02_full_name_bn ? t(errors.fm02_full_name_bn) : undefined}
              onValueChange={(v) => update('fm02_full_name_bn', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField
              id="fm02_father_name"
              label={dict.wizard.fm02.fatherName}
              required
              disabled={disabled}
              value={value.fm02_father_name}
              errorText={errors.fm02_father_name ? t(errors.fm02_father_name) : undefined}
              onValueChange={(v) => update('fm02_father_name', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField
              id="fm02_mother_name"
              label={dict.wizard.fm02.motherName}
              required
              disabled={disabled}
              value={value.fm02_mother_name}
              errorText={errors.fm02_mother_name ? t(errors.fm02_mother_name) : undefined}
              onValueChange={(v) => update('fm02_mother_name', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenDateField
              id="fm02_date_of_birth"
              label={dict.wizard.fm02.dob}
              required
              disabled={disabled}
              value={value.fm02_date_of_birth}
              errorText={errors.fm02_date_of_birth ? t(errors.fm02_date_of_birth) : undefined}
              onValueChange={(v) => update('fm02_date_of_birth', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenSelectField
              id="fm02_gender"
              label={dict.wizard.fm02.gender}
              required
              disabled={disabled}
              value={value.fm02_gender}
              options={genderOptions}
              errorText={errors.fm02_gender ? t(errors.fm02_gender) : undefined}
              onValueChange={(v) => update('fm02_gender', v)}
            />
          </Grid>
        </Grid>
      </Box>

      <Box>
        <SectionHeader
          stepNumber="02"
          title={dict.wizard.fm02.civilSection}
        />
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenSelectField
              id="fm02_marital_status"
              label={dict.wizard.fm02.maritalStatus}
              required
              disabled={disabled}
              value={value.fm02_marital_status}
              options={maritalOptions}
              errorText={errors.fm02_marital_status ? t(errors.fm02_marital_status) : undefined}
              onValueChange={(v) => update('fm02_marital_status', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenAutocompleteField
              id="fm02_nationality"
              label={dict.wizard.fm02.nationality}
              placeholder={dict.reference.searchPlaceholder}
              required
              disabled={disabled}
              loading={referenceLoading}
              isUnavailable={referenceUnavailable || (!referenceLoading && nationalitySelectOptions.length === 0)}
              loadingText={dict.reference.loadingOptions}
              noOptionsText={dict.reference.emptyOptions}
              unavailableText={dict.reference.unavailableOptions}
              invalidSavedValueText={dict.reference.invalidSavedValue}
              value={value.fm02_nationality}
              options={nationalitySelectOptions}
              errorText={errors.fm02_nationality ? t(errors.fm02_nationality) : undefined}
              onValueChange={(v) => update('fm02_nationality', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenNumericField
              id="fm02_nid_number"
              label={dict.wizard.fm02.nidNumber}
              required
              disabled={disabled}
              digitsOnly
              maxLength={17}
              value={value.fm02_nid_number}
              errorText={errors.fm02_nid_number ? t(errors.fm02_nid_number) : undefined}
              onValueChange={(v) => update('fm02_nid_number', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenNumericField
              id="fm02_birth_reg_number"
              label={dict.wizard.fm02.birthReg}
              disabled={disabled}
              digitsOnly
              maxLength={17}
              value={value.fm02_birth_reg_number}
              onValueChange={(v) => update('fm02_birth_reg_number', v)}
            />
          </Grid>
        </Grid>
      </Box>
    </Stack>
  );
}
