import React, { useMemo } from 'react';
import { Box, Grid } from '@mui/material';
import type { FM03PassportInfo, ReferenceOption } from '../../../api/contracts/types';
import { SectionHeader } from '../../../design-system/components/FeedbackStates';
import {
  CitizenAutocompleteField,
  CitizenDateField,
  CitizenSelectField,
  CitizenTextField,
  type SelectOption,
} from '../../../design-system/components/FormControls';
import { useLocalization } from '../../../localization/i18n';
import { selectLocalizedText } from '../../../utilities/localizeRecord';

export function FM03PassportStep({
  value,
  nationalities,
  referenceLoading = false,
  referenceUnavailable = false,
  errors,
  disabled,
  onChange,
}: {
  value: FM03PassportInfo;
  nationalities?: readonly ReferenceOption[];
  referenceLoading?: boolean;
  referenceUnavailable?: boolean;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (next: FM03PassportInfo) => void;
}) {
  const { dict, language, t } = useLocalization();
  const passportTypeOptions = useMemo<readonly SelectOption<FM03PassportInfo['fm03_passport_type']>[]>(
    () => [
      { value: 'ORDINARY', label: dict.wizard.fm03.typeOrdinary },
      { value: 'DIPLOMATIC', label: dict.wizard.fm03.typeDiplomatic },
      { value: 'SERVICE', label: dict.wizard.fm03.typeService },
      { value: 'OTHER', label: dict.wizard.fm03.typeOther },
    ],
    [dict]
  );
  const countryOptions = useMemo<readonly SelectOption[]>(
    () =>
      (nationalities ?? []).map((option) => ({
        value: option.code,
        label: selectLocalizedText(language, { en: option.labelEn, bn: option.labelBn, sr: option.labelSr }),
      })),
    [nationalities, language]
  );
  const update = <K extends keyof FM03PassportInfo>(key: K, fieldVal: FM03PassportInfo[K]) => {
    onChange({ ...value, [key]: fieldVal });
  };

  return (
    <Box>
      <SectionHeader stepNumber="02" title={dict.wizard.fm03.heading} />
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenTextField id="fm03_passport_number" label={dict.wizard.fm03.passportNumber}
            uppercase disabled={disabled} value={value.fm03_passport_number}
            errorText={errors.fm03_passport_number ? t(errors.fm03_passport_number) : undefined}
            onValueChange={(v) => update('fm03_passport_number', v.slice(0, 9))} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenSelectField id="fm03_passport_type" label={dict.wizard.fm03.passportType}
            disabled={disabled} value={value.fm03_passport_type} options={passportTypeOptions}
            errorText={errors.fm03_passport_type ? t(errors.fm03_passport_type) : undefined}
            onValueChange={(v) => update('fm03_passport_type', v)} />
        </Grid>
        {value.fm03_passport_type === 'OTHER' && (
          <Grid size={{ xs: 12, md: 6 }}>
            <CitizenTextField id="fm03_other_passport_type" label={dict.wizard.fm03.typeOther}
              disabled={disabled} value={(value.fm03_other_passport_type ?? '')}
              onValueChange={(v) => update('fm03_other_passport_type', v)} />
          </Grid>
        )}
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenAutocompleteField id="fm03_issuing_country_code" label={dict.wizard.fm03.issuingCountry}
            placeholder={dict.reference.searchPlaceholder} disabled={disabled} loading={referenceLoading}
            isUnavailable={referenceUnavailable || (!referenceLoading && countryOptions.length === 0)}
            loadingText={dict.reference.loadingOptions} noOptionsText={dict.reference.emptyOptions}
            unavailableText={dict.reference.unavailableOptions} invalidSavedValueText={dict.reference.invalidSavedValue}
            value={(value.fm03_issuing_country_code ?? '')} options={countryOptions}
            errorText={errors.fm03_issuing_country_code ? t(errors.fm03_issuing_country_code) : undefined}
            onValueChange={(v) => update('fm03_issuing_country_code', v)} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenDateField id="fm03_issue_date" label={dict.wizard.fm03.issueDate} disabled={disabled}
            value={value.fm03_issue_date} errorText={errors.fm03_issue_date ? t(errors.fm03_issue_date) : undefined}
            onValueChange={(v) => update('fm03_issue_date', v)} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenDateField id="fm03_expiry_date" label={dict.wizard.fm03.expiryDate} disabled={disabled}
            value={value.fm03_expiry_date} errorText={errors.fm03_expiry_date ? t(errors.fm03_expiry_date) : undefined}
            onValueChange={(v) => update('fm03_expiry_date', v)} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenTextField id="fm03_issuing_authority" label={dict.wizard.fm03.issuingAuthority}
            disabled={disabled} value={value.fm03_issuing_authority}
            onValueChange={(v) => update('fm03_issuing_authority', v)} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <CitizenTextField id="fm03_place_of_issue" label={dict.wizard.fm03.placeOfIssue}
            disabled={disabled} value={value.fm03_place_of_issue}
            onValueChange={(v) => update('fm03_place_of_issue', v)} />
        </Grid>
      </Grid>
    </Box>
  );
}
