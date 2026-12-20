import React, { useMemo } from 'react';
import { Box, Grid, Stack } from '@mui/material';
import type { FM04ContactAddressInfo, ReferenceDataset } from '../../../api/contracts/types';
import { SectionHeader } from '../../../design-system/components/FeedbackStates';
import {
  CitizenAutocompleteField,
  CitizenPhoneField,
  CitizenSelectField,
  CitizenTextField,
  type SelectOption,
} from '../../../design-system/components/FormControls';
import { useLocalization } from '../../../localization/i18n';
import { selectLocalizedText } from '../../../utilities/localizeRecord';

export function FM04ContactAddressStep({
  value,
  dataset,
  referenceLoading = false,
  referenceUnavailable = false,
  errors,
  disabled,
  onChange,
}: {
  value: FM04ContactAddressInfo;
  dataset: ReferenceDataset;
  referenceLoading?: boolean;
  referenceUnavailable?: boolean;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (next: FM04ContactAddressInfo) => void;
}) {
  const { dict, language, t } = useLocalization();
  const countryOptions = useMemo<readonly SelectOption[]>(
    () => (dataset.nationalities ?? []).map((option) => ({
      value: option.code,
      label: selectLocalizedText(language, { en: option.labelEn, bn: option.labelBn, sr: option.labelSr }),
    })),
    [dataset.nationalities, language]
  );
  const divisionOptions = useMemo<readonly SelectOption[]>(
    () => dataset.divisions.map((division) => ({
      value: division.code,
      label: selectLocalizedText(language, { en: division.nameEn, bn: division.nameBn, sr: division.nameSr }),
    })),
    [dataset.divisions, language]
  );
  const districtOptions = useMemo<readonly SelectOption[]>(
    () => dataset.districts
      .filter((district) => !value.fm04_present_division || district.divisionCode === value.fm04_present_division)
      .map((district) => ({
        value: district.code,
        label: selectLocalizedText(language, { en: district.nameEn, bn: district.nameBn, sr: district.nameSr }),
      })),
    [dataset.districts, value.fm04_present_division, language]
  );
  const contactRouteOptions = useMemo<readonly SelectOption<NonNullable<FM04ContactAddressInfo['fm03_contact_route']>>[]>(
    () => [
      { value: 'PHONE', label: dict.wizard.fm04.contactByPhone },
      { value: 'EMAIL', label: dict.wizard.fm04.contactByEmail },
    ],
    [dict]
  );
  const update = <K extends keyof FM04ContactAddressInfo>(
    key: K,
    fieldVal: FM04ContactAddressInfo[K]
  ) => onChange({ ...value, [key]: fieldVal });

  return (
    <Stack spacing={4}>
      <Box>
        <SectionHeader stepNumber="03" title={dict.wizard.fm04.heading} subtitle={dict.wizard.fm04.contactSection} />
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenSelectField id="fm03_contact_route" label={dict.wizard.fm04.contactRoute}
              value={(value.fm03_contact_route ?? '')} options={contactRouteOptions} disabled={disabled}
              errorText={errors.fm03_contact_route ? t(errors.fm03_contact_route) : undefined}
              onValueChange={(v) => update('fm03_contact_route', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenPhoneField id="fm04_mobile_number" label={dict.wizard.fm04.mobile}
              disabled={disabled} value={value.fm04_mobile_number}
              errorText={errors.fm04_mobile_number ? t(errors.fm04_mobile_number) : undefined}
              onValueChange={(v) => update('fm04_mobile_number', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm04_email" label={dict.wizard.fm04.email} type="email"
              disabled={disabled} value={value.fm04_email}
              errorText={errors.fm04_email ? t(errors.fm04_email) : undefined}
              onValueChange={(v) => update('fm04_email', v)} />
          </Grid>
        </Grid>
      </Box>

      <Box>
        <SectionHeader title={dict.wizard.fm04.presentHeading} />
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenAutocompleteField id="fm03_address_country_code" label={dict.wizard.fm04.addressCountry}
              placeholder={dict.reference.searchPlaceholder} disabled={disabled} loading={referenceLoading}
              isUnavailable={referenceUnavailable || (!referenceLoading && countryOptions.length === 0)}
              loadingText={dict.reference.loadingOptions} noOptionsText={dict.reference.emptyOptions}
              unavailableText={dict.reference.unavailableOptions} invalidSavedValueText={dict.reference.invalidSavedValue}
              value={(value.fm03_address_country_code ?? '')} options={countryOptions}
              errorText={errors.fm03_address_country_code ? t(errors.fm03_address_country_code) : undefined}
              onValueChange={(v) => onChange({
                ...value,
                fm03_address_country_code: v,
                ...(v !== 'BD' ? { fm04_present_division: '', fm04_present_district: '' } : {}),
              })} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenAutocompleteField id="fm04_present_division" label={dict.wizard.fm04.division}
              placeholder={dict.reference.searchPlaceholder} disabled={disabled || value.fm03_address_country_code !== 'BD'} loading={referenceLoading}
              isUnavailable={referenceUnavailable || (!referenceLoading && divisionOptions.length === 0)}
              loadingText={dict.reference.loadingOptions} noOptionsText={dict.reference.emptyOptions}
              unavailableText={dict.reference.unavailableOptions} invalidSavedValueText={dict.reference.invalidSavedValue}
              value={value.fm04_present_division} options={divisionOptions}
              errorText={errors.fm04_present_division ? t(errors.fm04_present_division) : undefined}
              onValueChange={(v) => onChange({ ...value, fm04_present_division: v, fm04_present_district: '' })} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenAutocompleteField id="fm04_present_district" label={dict.wizard.fm04.district}
              placeholder={dict.reference.searchPlaceholder} disabled={disabled || value.fm03_address_country_code !== 'BD'} loading={referenceLoading}
              isUnavailable={referenceUnavailable || (!referenceLoading && districtOptions.length === 0)}
              loadingText={dict.reference.loadingOptions} noOptionsText={dict.reference.emptyOptions}
              unavailableText={dict.reference.unavailableOptions} invalidSavedValueText={dict.reference.invalidSavedValue}
              value={value.fm04_present_district} options={districtOptions}
              errorText={errors.fm04_present_district ? t(errors.fm04_present_district) : undefined}
              onValueChange={(v) => update('fm04_present_district', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm04_present_postal_code" label={dict.wizard.fm04.postalCode}
              disabled={disabled} value={value.fm04_present_postal_code}
              errorText={errors.fm04_present_postal_code ? t(errors.fm04_present_postal_code) : undefined}
              onValueChange={(v) => update('fm04_present_postal_code', v)} />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CitizenTextField id="fm04_present_address_line" label={dict.wizard.fm04.addressLine}
              disabled={disabled} value={value.fm04_present_address_line} multiline minRows={2}
              errorText={errors.fm04_present_address_line ? t(errors.fm04_present_address_line) : undefined}
              onValueChange={(v) => update('fm04_present_address_line', v)} />
          </Grid>
        </Grid>
      </Box>
    </Stack>
  );
}
