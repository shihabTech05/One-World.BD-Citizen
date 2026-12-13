import React from 'react';
import {
  FormControl,
  FormControlLabel,
  FormHelperText,
  FormLabel,
  Grid,
  MenuItem,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from '@mui/material';
import type { FM03PassportInfo } from '../../../api/contracts/types';
import { useLocalization } from '../../../localization/i18n';

export function FM03PassportStep({
  value,
  errors,
  disabled,
  onChange,
}: {
  value: FM03PassportInfo;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (next: FM03PassportInfo) => void;
}) {
  const { dict, t } = useLocalization();

  const update = <K extends keyof FM03PassportInfo>(key: K, fieldVal: FM03PassportInfo[K]) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <>
      <Typography variant="h6" sx={{ mb: 2.5 }}>
        {dict.wizard.fm03.heading}
      </Typography>
      <Grid container spacing={2.25}>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            id="fm03_passport_number"
            label={dict.wizard.fm03.passportNumber}
            required
            disabled={disabled}
            value={value.fm03_passport_number}
            error={Boolean(errors.fm03_passport_number)}
            helperText={errors.fm03_passport_number ? t(errors.fm03_passport_number) : undefined}
            onChange={(e) => update('fm03_passport_number', e.target.value.toUpperCase().slice(0, 9))}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            select
            id="fm03_passport_type"
            label={dict.wizard.fm03.passportType}
            required
            disabled={disabled}
            value={value.fm03_passport_type}
            error={Boolean(errors.fm03_passport_type)}
            helperText={errors.fm03_passport_type ? t(errors.fm03_passport_type) : undefined}
            onChange={(e) =>
              update('fm03_passport_type', e.target.value as FM03PassportInfo['fm03_passport_type'])
            }
          >
            <MenuItem value="ORDINARY">{dict.wizard.fm03.typeOrdinary}</MenuItem>
            <MenuItem value="OFFICIAL">{dict.wizard.fm03.typeOfficial}</MenuItem>
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            id="fm03_issue_date"
            label={dict.wizard.fm03.issueDate}
            type="date"
            required
            disabled={disabled}
            slotProps={{ inputLabel: { shrink: true } }}
            value={value.fm03_issue_date}
            error={Boolean(errors.fm03_issue_date)}
            helperText={errors.fm03_issue_date ? t(errors.fm03_issue_date) : undefined}
            onChange={(e) => update('fm03_issue_date', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            id="fm03_expiry_date"
            label={dict.wizard.fm03.expiryDate}
            type="date"
            required
            disabled={disabled}
            slotProps={{ inputLabel: { shrink: true } }}
            value={value.fm03_expiry_date}
            error={Boolean(errors.fm03_expiry_date)}
            helperText={errors.fm03_expiry_date ? t(errors.fm03_expiry_date) : undefined}
            onChange={(e) => update('fm03_expiry_date', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            id="fm03_issuing_authority"
            label={dict.wizard.fm03.issuingAuthority}
            disabled={disabled}
            value={value.fm03_issuing_authority}
            onChange={(e) => update('fm03_issuing_authority', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            id="fm03_place_of_issue"
            label={dict.wizard.fm03.placeOfIssue}
            required
            disabled={disabled}
            value={value.fm03_place_of_issue}
            error={Boolean(errors.fm03_place_of_issue)}
            helperText={errors.fm03_place_of_issue ? t(errors.fm03_place_of_issue) : undefined}
            onChange={(e) => update('fm03_place_of_issue', e.target.value)}
          />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <FormControl error={Boolean(errors.fm03_prior_schengen_serbia_travel)} disabled={disabled}>
            <FormLabel id="fm03_prior_travel_label">{dict.wizard.fm03.priorTravel}</FormLabel>
            <RadioGroup
              row
              aria-labelledby="fm03_prior_travel_label"
              value={value.fm03_prior_schengen_serbia_travel}
              onChange={(e) =>
                update(
                  'fm03_prior_schengen_serbia_travel',
                  e.target.value as FM03PassportInfo['fm03_prior_schengen_serbia_travel']
                )
              }
            >
              <FormControlLabel value="NO" control={<Radio />} label={dict.common.no} />
              <FormControlLabel value="YES" control={<Radio />} label={dict.common.yes} />
            </RadioGroup>
            {errors.fm03_prior_schengen_serbia_travel && (
              <FormHelperText>{t(errors.fm03_prior_schengen_serbia_travel)}</FormHelperText>
            )}
          </FormControl>
        </Grid>
        {value.fm03_prior_schengen_serbia_travel === 'YES' && (
          <Grid size={{ xs: 12 }}>
            <TextField
              id="fm03_prior_travel_details"
              label={dict.wizard.fm03.priorTravelDetails}
              multiline
              minRows={2}
              required
              disabled={disabled}
              value={value.fm03_prior_travel_details}
              error={Boolean(errors.fm03_prior_travel_details)}
              helperText={
                errors.fm03_prior_travel_details ? t(errors.fm03_prior_travel_details) : undefined
              }
              onChange={(e) => update('fm03_prior_travel_details', e.target.value)}
            />
          </Grid>
        )}
      </Grid>
    </>
  );
}
