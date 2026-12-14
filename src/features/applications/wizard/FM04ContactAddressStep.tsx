import React from 'react';
import { Box, Grid, Stack } from '@mui/material';
import type { FM04ContactAddressInfo, ReferenceDataset } from '../../../api/contracts/types';
import { AddressSelector } from '../../../design-system/components/AddressSelector';
import { SectionHeader } from '../../../design-system/components/FeedbackStates';
import {
  CitizenCheckboxField,
  CitizenPhoneField,
  CitizenTextField,
} from '../../../design-system/components/FormControls';
import { useLocalization } from '../../../localization/i18n';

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
  const { dict, t } = useLocalization();

  const update = <K extends keyof FM04ContactAddressInfo>(
    key: K,
    fieldVal: FM04ContactAddressInfo[K]
  ) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <Stack spacing={4}>
      <Box>
        <SectionHeader
          stepNumber="03"
          title={dict.wizard.fm04.heading}
          subtitle={dict.wizard.fm04.contactSection}
        />
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenPhoneField
              id="fm04_mobile_number"
              label={dict.wizard.fm04.mobile}
              required
              disabled={disabled}
              value={value.fm04_mobile_number}
              errorText={errors.fm04_mobile_number ? t(errors.fm04_mobile_number) : undefined}
              onValueChange={(v) => update('fm04_mobile_number', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenPhoneField
              id="fm04_alt_mobile"
              label={dict.wizard.fm04.altMobile}
              disabled={disabled}
              value={value.fm04_alt_mobile}
              errorText={errors.fm04_alt_mobile ? t(errors.fm04_alt_mobile) : undefined}
              onValueChange={(v) => update('fm04_alt_mobile', v)}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CitizenTextField
              id="fm04_email"
              label={dict.wizard.fm04.email}
              type="email"
              required
              disabled={disabled}
              value={value.fm04_email}
              errorText={errors.fm04_email ? t(errors.fm04_email) : undefined}
              onValueChange={(v) => update('fm04_email', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField
              id="fm04_emergency_contact_name"
              label={dict.wizard.fm04.emergencyName}
              required
              disabled={disabled}
              value={value.fm04_emergency_contact_name}
              errorText={
                errors.fm04_emergency_contact_name ? t(errors.fm04_emergency_contact_name) : undefined
              }
              onValueChange={(v) => update('fm04_emergency_contact_name', v)}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenPhoneField
              id="fm04_emergency_contact_phone"
              label={dict.wizard.fm04.emergencyPhone}
              required
              disabled={disabled}
              value={value.fm04_emergency_contact_phone}
              errorText={
                errors.fm04_emergency_contact_phone
                  ? t(errors.fm04_emergency_contact_phone)
                  : undefined
              }
              onValueChange={(v) => update('fm04_emergency_contact_phone', v)}
            />
          </Grid>
        </Grid>
      </Box>

      <Box>
        <SectionHeader title={dict.wizard.fm04.presentHeading} />
        <AddressSelector
          prefix="fm04_present"
          dataset={dataset}
          referenceLoading={referenceLoading}
          referenceUnavailable={referenceUnavailable}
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
      </Box>

      <Box>
        <CitizenCheckboxField
          id="fm04_same_as_present"
          checked={value.fm04_same_as_present}
          disabled={disabled}
          label={dict.wizard.fm04.sameAsPresent}
          onCheckedChange={(checked) => update('fm04_same_as_present', checked)}
        />

        {!value.fm04_same_as_present && (
          <Box sx={{ mt: 3 }}>
            <SectionHeader title={dict.wizard.fm04.permanentHeading} />
            <AddressSelector
              prefix="fm04_permanent"
              dataset={dataset}
              referenceLoading={referenceLoading}
              referenceUnavailable={referenceUnavailable}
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
          </Box>
        )}
      </Box>
    </Stack>
  );
}
