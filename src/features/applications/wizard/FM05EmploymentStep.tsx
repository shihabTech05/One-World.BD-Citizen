import React, { useMemo } from 'react';
import { Box, Grid, Stack } from '@mui/material';
import type { FM05EmploymentInfo } from '../../../api/contracts/types';
import { SectionHeader } from '../../../design-system/components/FeedbackStates';
import {
  CitizenNumericField,
  CitizenSelectField,
  CitizenTextField,
  type SelectOption,
} from '../../../design-system/components/FormControls';
import { useLocalization } from '../../../localization/i18n';

export function FM05EmploymentStep({
  value,
  errors,
  disabled,
  onChange,
}: {
  value: FM05EmploymentInfo;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (next: FM05EmploymentInfo) => void;
}) {
  const { dict, t } = useLocalization();
  const currencyOptions = useMemo<readonly SelectOption<string>[]>(
    () => ['BDT', 'RSD', 'EUR', 'USD'].map((code) => ({ value: code, label: code })),
    []
  );
  const update = <K extends keyof FM05EmploymentInfo>(key: K, fieldVal: FM05EmploymentInfo[K]) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <Stack spacing={4}>
      <Box>
        <SectionHeader stepNumber="04" title={dict.wizard.fm05.heading} subtitle={dict.wizard.fm05.employerSection} />
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm05_serbia_employer_name" label={dict.wizard.fm05.employerName}
              disabled={disabled} value={value.fm05_serbia_employer_name}
              errorText={errors.fm05_serbia_employer_name ? t(errors.fm05_serbia_employer_name) : undefined}
              onValueChange={(v) => update('fm05_serbia_employer_name', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm04_employer_registration_no" label={dict.wizard.fm05.employerRegistrationNo}
              disabled={disabled} value={(value.fm04_employer_registration_no ?? '')}
              errorText={errors.fm04_employer_registration_no ? t(errors.fm04_employer_registration_no) : undefined}
              onValueChange={(v) => update('fm04_employer_registration_no', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm04_employer_tax_id" label={dict.wizard.fm05.employerTaxId}
              disabled={disabled} value={(value.fm04_employer_tax_id ?? '')}
              errorText={errors.fm04_employer_tax_id ? t(errors.fm04_employer_tax_id) : undefined}
              onValueChange={(v) => update('fm04_employer_tax_id', v)} />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CitizenTextField id="fm04_employer_registered_address" label={dict.wizard.fm05.employerAddress}
              disabled={disabled} value={(value.fm04_employer_registered_address ?? '')} multiline minRows={2}
              errorText={errors.fm04_employer_registered_address ? t(errors.fm04_employer_registered_address) : undefined}
              onValueChange={(v) => update('fm04_employer_registered_address', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm04_employer_contact_name" label={dict.wizard.fm05.employerContactName}
              disabled={disabled} value={(value.fm04_employer_contact_name ?? '')}
              errorText={errors.fm04_employer_contact_name ? t(errors.fm04_employer_contact_name) : undefined}
              onValueChange={(v) => update('fm04_employer_contact_name', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm04_employer_contact_phone" label={dict.wizard.fm05.employerContactPhone}
              type="tel" disabled={disabled} value={(value.fm04_employer_contact_phone ?? '')}
              errorText={errors.fm04_employer_contact_phone ? t(errors.fm04_employer_contact_phone) : undefined}
              onValueChange={(v) => update('fm04_employer_contact_phone', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm04_employer_contact_email" label={dict.wizard.fm05.employerContactEmail}
              type="email" disabled={disabled} value={(value.fm04_employer_contact_email ?? '')}
              errorText={errors.fm04_employer_contact_email ? t(errors.fm04_employer_contact_email) : undefined}
              onValueChange={(v) => update('fm04_employer_contact_email', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm05_job_title_serbia" label={dict.wizard.fm05.jobTitleSerbia}
              disabled={disabled} value={value.fm05_job_title_serbia}
              errorText={errors.fm05_job_title_serbia ? t(errors.fm05_job_title_serbia) : undefined}
              onValueChange={(v) => update('fm05_job_title_serbia', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenNumericField id="fm05_expected_monthly_salary_eur" label={dict.wizard.fm05.salaryAmount}
              min={0.01} step={0.01} disabled={disabled} value={value.fm05_expected_monthly_salary_eur}
              errorText={errors.fm05_expected_monthly_salary_eur ? t(errors.fm05_expected_monthly_salary_eur) : undefined}
              onValueChange={(v) => update('fm05_expected_monthly_salary_eur', v)} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenSelectField id="fm04_salary_currency" label={dict.wizard.fm05.salaryCurrency}
              disabled={disabled} value={(value.fm04_salary_currency ?? '')} options={currencyOptions}
              errorText={errors.fm04_salary_currency ? t(errors.fm04_salary_currency) : undefined}
              onValueChange={(v) => update('fm04_salary_currency', v)} />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <CitizenTextField id="fm05_application_comments" label={dict.wizard.fm05.comments}
              disabled={disabled} value={(value.fm05_application_comments ?? '')} multiline minRows={3}
              errorText={errors.fm05_application_comments ? t(errors.fm05_application_comments) : undefined}
              onValueChange={(v) => update('fm05_application_comments', v)} />
          </Grid>
        </Grid>
      </Box>
    </Stack>
  );
}
