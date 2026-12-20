import React, { useMemo } from 'react';
import { Box, Grid, Stack } from '@mui/material';
import type { FM02PersonalInfo, ReferenceOption } from '../../../api/contracts/types';
import { SectionHeader } from '../../../design-system/components/FeedbackStates';
import {
  CitizenAutocompleteField,
  CitizenDateField,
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
  const nationalityOptions = useMemo<readonly SelectOption[]>(
    () =>
      (nationalities ?? []).map((option) => ({
        value: option.code,
        label: selectLocalizedText(language, {
          en: option.labelEn,
          bn: option.labelBn,
          sr: option.labelSr,
        }),
      })),
    [nationalities, language]
  );
  const update = <K extends keyof FM02PersonalInfo>(key: K, fieldVal: FM02PersonalInfo[K]) => {
    onChange({ ...value, [key]: fieldVal });
  };
  const currentNationalities = value.fm03_current_nationalities ?? [];
  const visibleNationalityInputs = Math.min(5, Math.max(1, currentNationalities.length + 1));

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
            <CitizenTextField id="fm03_given_names" label={dict.wizard.fm02.givenNames} disabled={disabled}
              value={(value.fm03_given_names ?? '')} errorText={errors.fm03_given_names ? t(errors.fm03_given_names) : undefined}
              onValueChange={(v) => update('fm03_given_names', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm03_surname" label={dict.wizard.fm02.surname} disabled={disabled}
              value={(value.fm03_surname ?? '')} errorText={errors.fm03_surname ? t(errors.fm03_surname) : undefined}
              onValueChange={(v) => update('fm03_surname', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm03_birth_surname" label={dict.wizard.fm02.birthSurname} disabled={disabled}
              value={(value.fm03_birth_surname ?? '')} errorText={errors.fm03_birth_surname ? t(errors.fm03_birth_surname) : undefined}
              onValueChange={(v) => update('fm03_birth_surname', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm02_full_name_bn" label={dict.wizard.fm02.fullNameBn} disabled={disabled}
              value={value.fm02_full_name_bn} errorText={errors.fm02_full_name_bn ? t(errors.fm02_full_name_bn) : undefined}
              onValueChange={(v) => update('fm02_full_name_bn', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenDateField id="fm02_date_of_birth" label={dict.wizard.fm02.dob} disabled={disabled}
              value={value.fm02_date_of_birth} errorText={errors.fm02_date_of_birth ? t(errors.fm02_date_of_birth) : undefined}
              onValueChange={(v) => update('fm02_date_of_birth', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm03_birth_place" label={dict.wizard.fm02.birthPlace} disabled={disabled}
              value={(value.fm03_birth_place ?? '')} errorText={errors.fm03_birth_place ? t(errors.fm03_birth_place) : undefined}
              onValueChange={(v) => update('fm03_birth_place', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenAutocompleteField id="fm03_birth_country_code" label={dict.wizard.fm02.birthCountry}
              placeholder={dict.reference.searchPlaceholder} disabled={disabled} loading={referenceLoading}
              isUnavailable={referenceUnavailable || (!referenceLoading && nationalityOptions.length === 0)}
              loadingText={dict.reference.loadingOptions} noOptionsText={dict.reference.emptyOptions}
              unavailableText={dict.reference.unavailableOptions} invalidSavedValueText={dict.reference.invalidSavedValue}
              value={(value.fm03_birth_country_code ?? '')} options={nationalityOptions}
              errorText={errors.fm03_birth_country_code ? t(errors.fm03_birth_country_code) : undefined}
              onValueChange={(v) => update('fm03_birth_country_code', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenAutocompleteField id="fm03_birth_nationality_code" label={dict.wizard.fm02.birthNationality}
              placeholder={dict.reference.searchPlaceholder} disabled={disabled} loading={referenceLoading}
              isUnavailable={referenceUnavailable || (!referenceLoading && nationalityOptions.length === 0)}
              loadingText={dict.reference.loadingOptions} noOptionsText={dict.reference.emptyOptions}
              unavailableText={dict.reference.unavailableOptions} invalidSavedValueText={dict.reference.invalidSavedValue}
              value={(value.fm03_birth_nationality_code ?? '')} options={nationalityOptions}
              errorText={errors.fm03_birth_nationality_code ? t(errors.fm03_birth_nationality_code) : undefined}
              onValueChange={(v) => update('fm03_birth_nationality_code', v)} />
          </Grid>
        </Grid>
      </Box>
      <Box>
        <SectionHeader title={dict.wizard.fm02.civilSection} subtitle={dict.wizard.fm02.currentNationalities} />
        <Grid container spacing={2.5}>
          {Array.from({ length: visibleNationalityInputs }, (_, index) => (
            <Grid size={{ xs: 12, md: 6 }} key={index}>
              <CitizenAutocompleteField
                id={`fm03_current_nationality_${index + 1}`}
                label={`${dict.wizard.fm02.currentNationalities} ${index + 1}`}
                placeholder={dict.reference.searchPlaceholder}
                disabled={disabled}
                loading={referenceLoading}
                isUnavailable={referenceUnavailable || (!referenceLoading && nationalityOptions.length === 0)}
                loadingText={dict.reference.loadingOptions}
                noOptionsText={dict.reference.emptyOptions}
                unavailableText={dict.reference.unavailableOptions}
                invalidSavedValueText={dict.reference.invalidSavedValue}
                value={currentNationalities[index] ?? ''}
                options={nationalityOptions}
                onValueChange={(next) => {
                  const updated = [...currentNationalities];
                  updated[index] = next;
                  update('fm03_current_nationalities', updated.filter(Boolean).slice(0, 5));
                }}
              />
            </Grid>
          ))}
        </Grid>
      </Box>
    </Stack>
  );
}
