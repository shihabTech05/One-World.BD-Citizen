import React from 'react';
import {
  Alert,
  Box,
  Button,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import { EditOutlined as EditOutlinedIcon } from '@mui/icons-material';
import {
  CONSENT_NOTICE_VERSION,
  type ApplicationDocument,
  type ApplicationFormData,
  type FM07DeclarationInfo,
  type ReferenceDataset,
} from '../../../api/contracts/types';
import { SectionHeader } from '../../../design-system/components/FeedbackStates';
import { CitizenCheckboxField } from '../../../design-system/components/FormControls';
import { StatusChip } from '../../../design-system/components/StatusChip';
import { DESIGN_TOKENS } from '../../../design-system/tokens/tokens';
import { useLocalization } from '../../../localization/i18n';
import { formatCurrencyEur } from '../../../utilities/format';
import { selectLocalizedText } from '../../../utilities/localizeRecord';

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <Grid size={{ xs: 12, md: 6 }}>
      <Typography variant="body2" color="text.secondary" sx={{ display: 'block' }}>
        {label}
      </Typography>
      <Typography variant="body1" sx={{ fontWeight: 600, mt: 0.25 }}>
        {value || '—'}
      </Typography>
    </Grid>
  );
}

function ReviewSummarySection({
  title,
  editLabel,
  onEdit,
  disabled,
  children,
}: {
  title: string;
  editLabel: string;
  onEdit: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <Box
      sx={{
        p: { xs: 2.25, sm: 3 },
        borderRadius: `${DESIGN_TOKENS.radius.lg}px`,
        backgroundColor: DESIGN_TOKENS.colors.canvas,
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack
        direction="row"
        spacing={1.5}
        useFlexGap
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          mb: 2,
          pb: 1.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        {!disabled && (
          <Button variant="outlined" size="small" startIcon={<EditOutlinedIcon />} onClick={onEdit}>
            {editLabel}
          </Button>
        )}
      </Stack>
      {children}
    </Box>
  );
}

export function FM07ReviewSubmitStep({
  formData,
  documents,
  dataset,
  errors,
  disabled,
  consentNoticeVersion,
  onJumpToStep,
  onChangeDeclaration,
}: {
  formData: ApplicationFormData;
  documents: readonly ApplicationDocument[];
  dataset: ReferenceDataset;
  errors: Record<string, string>;
  disabled: boolean;
  consentNoticeVersion?: string;
  onJumpToStep: (stepIndex: number) => void;
  onChangeDeclaration: (next: FM07DeclarationInfo) => void;
}) {
  const { dict, language, t } = useLocalization();

  const getDiv = (code: string) => {
    const f = dataset.divisions.find((d) => d.code === code);
    return f ? selectLocalizedText(language, { en: f.nameEn, bn: f.nameBn, sr: f.nameSr }) : code;
  };
  const getDis = (code: string) => {
    const f = dataset.districts.find((d) => d.code === code);
    return f ? selectLocalizedText(language, { en: f.nameEn, bn: f.nameBn, sr: f.nameSr }) : code;
  };
  const getNationality = (codeOrLabel: string) => {
    const normalized = codeOrLabel === 'Bangladeshi' ? 'BD' : codeOrLabel;
    const f = dataset.nationalities?.find(
      (n) => n.code === normalized || n.labelEn === codeOrLabel
    );
    return f
      ? selectLocalizedText(language, { en: f.labelEn, bn: f.labelBn, sr: f.labelSr })
      : codeOrLabel;
  };
  const getTrade = (code: string) => {
    const f = dataset.trades.find((tr) => tr.code === code);
    return f
      ? selectLocalizedText(language, { en: f.labelEn, bn: f.labelBn, sr: f.labelSr })
      : code;
  };
  const getCity = (code: string) => {
    const f = dataset.serbiaCities.find((c) => c.code === code);
    return f
      ? selectLocalizedText(language, { en: f.labelEn, bn: f.labelBn, sr: f.labelSr })
      : code;
  };

  const errorCount = Object.keys(errors).length;

  return (
    <Stack spacing={3}>
      <SectionHeader
        stepNumber="06"
        title={dict.wizard.fm07.heading}
        subtitle={dict.wizard.fm07.subtitle}
      />

      {errorCount > 0 && <Alert severity="error">{dict.wizard.fm07.completeRequiredAlert}</Alert>}

      <ReviewSummarySection
        title={dict.wizard.fm02.heading}
        editLabel={dict.wizard.fm07.editSection}
        onEdit={() => onJumpToStep(0)}
        disabled={disabled}
      >
        <Grid container spacing={2}>
          <ReviewRow label={dict.wizard.fm02.fullNameEn} value={formData.fm02.fm02_full_name_en} />
          <ReviewRow label={dict.wizard.fm02.fullNameBn} value={formData.fm02.fm02_full_name_bn} />
          <ReviewRow label={dict.wizard.fm02.fatherName} value={formData.fm02.fm02_father_name} />
          <ReviewRow label={dict.wizard.fm02.motherName} value={formData.fm02.fm02_mother_name} />
          <ReviewRow label={dict.wizard.fm02.dob} value={formData.fm02.fm02_date_of_birth} />
          <ReviewRow
            label={dict.wizard.fm02.nationality}
            value={getNationality(formData.fm02.fm02_nationality)}
          />
          <ReviewRow label={dict.wizard.fm02.nidNumber} value={formData.fm02.fm02_nid_number} />
        </Grid>
      </ReviewSummarySection>

      <ReviewSummarySection
        title={dict.wizard.fm03.heading}
        editLabel={dict.wizard.fm07.editSection}
        onEdit={() => onJumpToStep(1)}
        disabled={disabled}
      >
        <Grid container spacing={2}>
          <ReviewRow label={dict.wizard.fm03.passportNumber} value={formData.fm03.fm03_passport_number} />
          <ReviewRow label={dict.wizard.fm03.placeOfIssue} value={formData.fm03.fm03_place_of_issue} />
          <ReviewRow label={dict.wizard.fm03.issueDate} value={formData.fm03.fm03_issue_date} />
          <ReviewRow label={dict.wizard.fm03.expiryDate} value={formData.fm03.fm03_expiry_date} />
        </Grid>
      </ReviewSummarySection>

      <ReviewSummarySection
        title={dict.wizard.fm04.heading}
        editLabel={dict.wizard.fm07.editSection}
        onEdit={() => onJumpToStep(2)}
        disabled={disabled}
      >
        <Grid container spacing={2}>
          <ReviewRow label={dict.wizard.fm04.mobile} value={formData.fm04.fm04_mobile_number} />
          <ReviewRow label={dict.wizard.fm04.email} value={formData.fm04.fm04_email} />
          <ReviewRow
            label={dict.wizard.fm04.presentHeading}
            value={[
              formData.fm04.fm04_present_address_line,
              getDis(formData.fm04.fm04_present_district),
              getDiv(formData.fm04.fm04_present_division),
              formData.fm04.fm04_present_postal_code,
            ]
              .filter(Boolean)
              .join(', ')}
          />
          {!formData.fm04.fm04_same_as_present && (
            <ReviewRow
              label={dict.wizard.fm04.permanentHeading}
              value={[
                formData.fm04.fm04_permanent_address_line,
                getDis(formData.fm04.fm04_permanent_district),
                getDiv(formData.fm04.fm04_permanent_division),
                formData.fm04.fm04_permanent_postal_code,
              ]
                .filter(Boolean)
                .join(', ')}
            />
          )}
          <ReviewRow
            label={dict.wizard.fm04.emergencyName}
            value={`${formData.fm04.fm04_emergency_contact_name} (${formData.fm04.fm04_emergency_contact_phone})`}
          />
        </Grid>
      </ReviewSummarySection>

      <ReviewSummarySection
        title={dict.wizard.fm05.heading}
        editLabel={dict.wizard.fm07.editSection}
        onEdit={() => onJumpToStep(3)}
        disabled={disabled}
      >
        <Grid container spacing={2}>
          <ReviewRow label={dict.wizard.fm05.trade} value={getTrade(formData.fm05.fm05_primary_trade)} />
          <ReviewRow label={dict.wizard.fm05.employerName} value={formData.fm05.fm05_serbia_employer_name} />
          <ReviewRow label={dict.wizard.fm05.employerCity} value={getCity(formData.fm05.fm05_serbia_employer_city)} />
          <ReviewRow label={dict.wizard.fm05.jobTitleSerbia} value={formData.fm05.fm05_job_title_serbia} />
          <ReviewRow label={dict.wizard.fm05.contractRef} value={formData.fm05.fm05_contract_reference} />
          <ReviewRow
            label={dict.wizard.fm05.salaryEur}
            value={
              formData.fm05.fm05_expected_monthly_salary_eur
                ? formatCurrencyEur(Number(formData.fm05.fm05_expected_monthly_salary_eur), language)
                : '—'
            }
          />
        </Grid>
      </ReviewSummarySection>

      <ReviewSummarySection
        title={dict.wizard.fm06.heading}
        editLabel={dict.wizard.fm07.editSection}
        onEdit={() => onJumpToStep(4)}
        disabled={disabled}
      >
        <Stack spacing={1.25}>
          {dataset.documentSlots.map((slot) => {
            const doc = documents.find((d) => d.slotCode === slot.slotCode);
            return (
              <Stack
                key={slot.slotCode}
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between' }}
              >
                <Typography variant="body1">
                  {dict.wizard.fm06.slots[slot.slotCode]}{' '}
                  {doc ? (
                    <Box component="span" sx={{ color: 'text.secondary', fontSize: '0.875rem' }}>
                      ({doc.fileName})
                    </Box>
                  ) : (
                    ''
                  )}
                </Typography>
                <StatusChip status={doc ? doc.status : 'MISSING'} />
              </Stack>
            );
          })}
        </Stack>
      </ReviewSummarySection>

      {/* Mandatory Declarations */}
      <Box
        sx={{
          p: { xs: 2.25, sm: 3 },
          borderRadius: `${DESIGN_TOKENS.radius.lg}px`,
          backgroundColor: DESIGN_TOKENS.colors.heroSurface,
          border: '1px solid',
          borderColor: DESIGN_TOKENS.colors.borderStrong,
        }}
      >
        <Typography variant="subtitle1" sx={{ mb: 0.5, fontWeight: 700 }}>
          {dict.wizard.fm07.declarationHeading}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
          {dict.wizard.fm07.consentVersionLabel}: {consentNoticeVersion !== undefined ? consentNoticeVersion || '—' : CONSENT_NOTICE_VERSION}
        </Typography>
        <Stack spacing={1.25}>
          <CitizenCheckboxField
            id="fm07_accuracy_confirmed"
            checked={formData.fm07.fm07_accuracy_confirmed}
            disabled={disabled}
            label={<Typography variant="body1">{dict.wizard.fm07.accuracyConfirm}</Typography>}
            errorText={
              errors.fm07_accuracy_confirmed ? t(errors.fm07_accuracy_confirmed) : undefined
            }
            onCheckedChange={(checked) =>
              onChangeDeclaration({
                ...formData.fm07,
                fm07_accuracy_confirmed: checked,
              })
            }
          />
          <CitizenCheckboxField
            id="fm07_terms_accepted"
            checked={formData.fm07.fm07_terms_accepted}
            disabled={disabled}
            label={<Typography variant="body1">{dict.wizard.fm07.termsAccept}</Typography>}
            errorText={errors.fm07_terms_accepted ? t(errors.fm07_terms_accepted) : undefined}
            onCheckedChange={(checked) =>
              onChangeDeclaration({
                ...formData.fm07,
                fm07_terms_accepted: checked,
              })
            }
          />
          <CitizenCheckboxField
            id="fm07_privacy_acknowledged"
            checked={formData.fm07.fm07_privacy_acknowledged}
            disabled={disabled}
            label={<Typography variant="body1">{dict.wizard.fm07.privacyAck}</Typography>}
            errorText={
              errors.fm07_privacy_acknowledged ? t(errors.fm07_privacy_acknowledged) : undefined
            }
            onCheckedChange={(checked) =>
              onChangeDeclaration({
                ...formData.fm07,
                fm07_privacy_acknowledged: checked,
              })
            }
          />
        </Stack>
      </Box>
    </Stack>
  );
}
