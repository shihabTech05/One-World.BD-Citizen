import React, { useMemo } from 'react';
import { Grid } from '@mui/material';
import type { ReferenceDataset } from '../../api/contracts/types';
import { useLocalization } from '../../localization/i18n';
import { selectLocalizedText } from '../../utilities/localizeRecord';
import {
  CitizenNumericField,
  CitizenSelectField,
  CitizenTextField,
  type SelectOption,
} from './FormControls';

export interface AddressValue {
  division: string;
  district: string;
  upazila: string;
  addressLine: string;
  postalCode: string;
}

export function AddressSelector({
  prefix,
  value,
  dataset,
  errors,
  disabled = false,
  onChange,
}: {
  prefix: 'fm04_present' | 'fm04_permanent';
  value: AddressValue;
  dataset: ReferenceDataset;
  errors: Record<string, string>;
  disabled?: boolean;
  onChange: (next: AddressValue) => void;
}) {
  const { language, dict, t } = useLocalization();

  const divisionOptions = useMemo<readonly SelectOption[]>(
    () =>
      dataset.divisions.map((div) => ({
        value: div.code,
        label: selectLocalizedText(language, {
          en: div.nameEn,
          bn: div.nameBn,
          sr: div.nameSr,
        }),
      })),
    [dataset.divisions, language]
  );

  const districtOptions = useMemo<readonly SelectOption[]>(
    () =>
      dataset.districts
        .filter((d) => d.divisionCode === value.division)
        .map((dis) => ({
          value: dis.code,
          label: selectLocalizedText(language, {
            en: dis.nameEn,
            bn: dis.nameBn,
            sr: dis.nameSr,
          }),
        })),
    [dataset.districts, value.division, language]
  );

  const divErr = errors[`${prefix}_division`];
  const disErr = errors[`${prefix}_district`];
  const lineErr = errors[`${prefix}_address_line`];
  const postErr = errors[`${prefix}_postal_code`];

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, sm: 6 }}>
        <CitizenSelectField
          id={`${prefix}_division`}
          label={dict.wizard.fm04.division}
          value={value.division}
          options={divisionOptions}
          disabled={disabled}
          required
          errorText={divErr ? t(divErr) : undefined}
          onValueChange={(nextDiv) =>
            onChange({
              ...value,
              division: nextDiv,
              district: '',
              upazila: '',
            })
          }
        />
      </Grid>

      <Grid size={{ xs: 12, sm: 6 }}>
        <CitizenSelectField
          id={`${prefix}_district`}
          label={dict.wizard.fm04.district}
          value={value.district}
          options={districtOptions}
          disabled={disabled || !value.division}
          required
          errorText={disErr ? t(disErr) : undefined}
          onValueChange={(nextDis) =>
            onChange({
              ...value,
              district: nextDis,
              upazila: '',
            })
          }
        />
      </Grid>

      <Grid size={{ xs: 12, sm: 8 }}>
        <CitizenTextField
          id={`${prefix}_address_line`}
          label={dict.wizard.fm04.addressLine}
          value={value.addressLine}
          disabled={disabled}
          required
          errorText={lineErr ? t(lineErr) : undefined}
          onValueChange={(nextLine) =>
            onChange({
              ...value,
              addressLine: nextLine,
            })
          }
        />
      </Grid>

      <Grid size={{ xs: 12, sm: 4 }}>
        <CitizenNumericField
          id={`${prefix}_postal_code`}
          label={dict.wizard.fm04.postalCode}
          value={value.postalCode}
          disabled={disabled}
          required
          digitsOnly
          maxLength={4}
          errorText={postErr ? t(postErr) : undefined}
          onValueChange={(nextPostal) =>
            onChange({
              ...value,
              postalCode: nextPostal,
            })
          }
        />
      </Grid>
    </Grid>
  );
}
