import React, { useMemo } from 'react';
import { Grid, MenuItem, TextField } from '@mui/material';
import type { ReferenceDataset } from '../../api/contracts/types';
import { useLocalization } from '../../localization/i18n';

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

  const availableDistricts = useMemo(
    () => dataset.districts.filter((d) => d.divisionCode === value.division),
    [dataset.districts, value.division]
  );

  const availableUpazilas = useMemo(
    () => dataset.upazilas.filter((u) => u.districtCode === value.district),
    [dataset.upazilas, value.district]
  );

  const divErr = errors[`${prefix}_division`];
  const disErr = errors[`${prefix}_district`];
  const upzErr = errors[`${prefix}_upazila`];
  const lineErr = errors[`${prefix}_address_line`];
  const postErr = errors[`${prefix}_postal_code`];

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, sm: 4 }}>
        <TextField
          select
          id={`${prefix}_division`}
          label={dict.wizard.fm04.division}
          value={value.division}
          disabled={disabled}
          required
          error={Boolean(divErr)}
          helperText={divErr ? t(divErr) : undefined}
          onChange={(e) =>
            onChange({
              ...value,
              division: e.target.value,
              district: '',
              upazila: '',
            })
          }
        >
          {dataset.divisions.map((div) => (
            <MenuItem key={div.code} value={div.code}>
              {language === 'bn' ? div.nameBn : div.nameEn}
            </MenuItem>
          ))}
        </TextField>
      </Grid>

      <Grid size={{ xs: 12, sm: 4 }}>
        <TextField
          select
          id={`${prefix}_district`}
          label={dict.wizard.fm04.district}
          value={value.district}
          disabled={disabled || !value.division}
          required
          error={Boolean(disErr)}
          helperText={disErr ? t(disErr) : undefined}
          onChange={(e) =>
            onChange({
              ...value,
              district: e.target.value,
              upazila: '',
            })
          }
        >
          {availableDistricts.map((dis) => (
            <MenuItem key={dis.code} value={dis.code}>
              {language === 'bn' ? dis.nameBn : dis.nameEn}
            </MenuItem>
          ))}
        </TextField>
      </Grid>

      <Grid size={{ xs: 12, sm: 4 }}>
        <TextField
          select
          id={`${prefix}_upazila`}
          label={dict.wizard.fm04.upazila}
          value={value.upazila}
          disabled={disabled || !value.district}
          required
          error={Boolean(upzErr)}
          helperText={upzErr ? t(upzErr) : undefined}
          onChange={(e) =>
            onChange({
              ...value,
              upazila: e.target.value,
            })
          }
        >
          {availableUpazilas.map((upz) => (
            <MenuItem key={upz.code} value={upz.code}>
              {language === 'bn' ? upz.nameBn : upz.nameEn}
            </MenuItem>
          ))}
        </TextField>
      </Grid>

      <Grid size={{ xs: 12, sm: 8 }}>
        <TextField
          id={`${prefix}_address_line`}
          label={dict.wizard.fm04.addressLine}
          value={value.addressLine}
          disabled={disabled}
          required
          error={Boolean(lineErr)}
          helperText={lineErr ? t(lineErr) : undefined}
          onChange={(e) =>
            onChange({
              ...value,
              addressLine: e.target.value,
            })
          }
        />
      </Grid>

      <Grid size={{ xs: 12, sm: 4 }}>
        <TextField
          id={`${prefix}_postal_code`}
          label={dict.wizard.fm04.postalCode}
          value={value.postalCode}
          disabled={disabled}
          required
          error={Boolean(postErr)}
          helperText={postErr ? t(postErr) : undefined}
          slotProps={{ htmlInput: { maxLength: 4, inputMode: 'numeric' } }}
          onChange={(e) =>
            onChange({
              ...value,
              postalCode: e.target.value.replace(/\D/g, '').slice(0, 4),
            })
          }
        />
      </Grid>
    </Grid>
  );
}
