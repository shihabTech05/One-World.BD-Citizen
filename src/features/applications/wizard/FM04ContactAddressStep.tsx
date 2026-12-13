import React from 'react';
import { Checkbox, Divider, FormControlLabel, Grid, TextField, Typography } from '@mui/material';
import type { FM04ContactAddressInfo, ReferenceDataset } from '../../../api/contracts/types';
import { useLocalization } from '../../../localization/i18n';
import { AddressSelector } from '../../../design-system/components/AddressSelector';

export function FM04ContactAddressStep({
  value,
  dataset,
  errors,
  disabled,
  onChange,
}: {
  value: FM04ContactAddressInfo;
  dataset: ReferenceDataset;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (next: FM04ContactAddressInfo) => void;
}) {
  const { dict, t } = useLocalization();

  const update = <K extends keyof FM04ContactAddressInfo>(
    key: K,
    fieldVal: FM04ContactAddressInfo[K]
  ) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <>
      <Typography variant="h6" sx={{ mb: 2.5 }}>
        {dict.wizard.fm04.heading}
      </Typography>
      <Grid container spacing={2.25}>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField
            id="fm04_mobile_number"
            label={dict.wizard.fm04.mobile}
            placeholder="+8801712345678"
            required
            disabled={disabled}
            value={value.fm04_mobile_number}
            error={Boolean(errors.fm04_mobile_number)}
            helperText={errors.fm04_mobile_number ? t(errors.fm04_mobile_number) : undefined}
            onChange={(e) => update('fm04_mobile_number', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField
            id="fm04_alt_mobile"
            label={dict.wizard.fm04.altMobile}
            disabled={disabled}
            value={value.fm04_alt_mobile}
            error={Boolean(errors.fm04_alt_mobile)}
            helperText={errors.fm04_alt_mobile ? t(errors.fm04_alt_mobile) : undefined}
            onChange={(e) => update('fm04_alt_mobile', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <TextField
            id="fm04_email"
            label={dict.wizard.fm04.email}
            type="email"
            required
            disabled={disabled}
            value={value.fm04_email}
            error={Boolean(errors.fm04_email)}
            helperText={errors.fm04_email ? t(errors.fm04_email) : undefined}
            onChange={(e) => update('fm04_email', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            id="fm04_emergency_contact_name"
            label={dict.wizard.fm04.emergencyName}
            required
            disabled={disabled}
            value={value.fm04_emergency_contact_name}
            error={Boolean(errors.fm04_emergency_contact_name)}
            helperText={
              errors.fm04_emergency_contact_name ? t(errors.fm04_emergency_contact_name) : undefined
            }
            onChange={(e) => update('fm04_emergency_contact_name', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            id="fm04_emergency_contact_phone"
            label={dict.wizard.fm04.emergencyPhone}
            placeholder="+8801712345678"
            required
            disabled={disabled}
            value={value.fm04_emergency_contact_phone}
            error={Boolean(errors.fm04_emergency_contact_phone)}
            helperText={
              errors.fm04_emergency_contact_phone
                ? t(errors.fm04_emergency_contact_phone)
                : undefined
            }
            onChange={(e) => update('fm04_emergency_contact_phone', e.target.value)}
          />
        </Grid>
      </Grid>

      <Divider sx={{ my: 3 }} />
      <Typography variant="subtitle1" sx={{ mb: 2 }}>
        {dict.wizard.fm04.presentHeading}
      </Typography>
      <AddressSelector
        prefix="fm04_present"
        dataset={dataset}
        errors={errors}
        disabled={disabled}
        value={{
          division: value.fm04_present_division,
          district: value.fm04_present_district,
          upazila: value.fm04_present_upazila,
          addressLine: value.fm04_present_address_line,
          postalCode: value.fm04_present_postal_code,
        }}
        onChange={(addr) =>
          onChange({
            ...value,
            fm04_present_division: addr.division,
            fm04_present_district: addr.district,
            fm04_present_upazila: addr.upazila,
            fm04_present_address_line: addr.addressLine,
            fm04_present_postal_code: addr.postalCode,
          })
        }
      />

      <Divider sx={{ my: 3 }} />
      <FormControlLabel
        control={
          <Checkbox
            id="fm04_same_as_present"
            checked={value.fm04_same_as_present}
            disabled={disabled}
            onChange={(e) => update('fm04_same_as_present', e.target.checked)}
          />
        }
        label={dict.wizard.fm04.sameAsPresent}
      />

      {!value.fm04_same_as_present && (
        <>
          <Typography variant="subtitle1" sx={{ mt: 2, mb: 2 }}>
            {dict.wizard.fm04.permanentHeading}
          </Typography>
          <AddressSelector
            prefix="fm04_permanent"
            dataset={dataset}
            errors={errors}
            disabled={disabled}
            value={{
              division: value.fm04_permanent_division,
              district: value.fm04_permanent_district,
              upazila: value.fm04_permanent_upazila,
              addressLine: value.fm04_permanent_address_line,
              postalCode: value.fm04_permanent_postal_code,
            }}
            onChange={(addr) =>
              onChange({
                ...value,
                fm04_permanent_division: addr.division,
                fm04_permanent_district: addr.district,
                fm04_permanent_upazila: addr.upazila,
                fm04_permanent_address_line: addr.addressLine,
                fm04_permanent_postal_code: addr.postalCode,
              })
            }
          />
        </>
      )}
    </>
  );
}
