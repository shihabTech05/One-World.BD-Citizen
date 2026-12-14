import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyApplicationForm,
  isValidBdPhone,
  isValidNid,
  isValidPassport,
  validateFM02,
  validateFM03,
  validateFM04,
  validateFM05,
  validateFM06Documents,
  validateFileForSlot,
} from '../utilities/validation';
import { formatCurrencyBdt, toLocaleDigits } from '../utilities/format';
import { SYNTHETIC_REFERENCE_DATASET } from '../api/devSandbox/sandboxData';
import { en } from '../localization/en';
import { bn } from '../localization/bn';

test('BD phone, NID, and passport validators enforce strict formats', () => {
  assert.equal(isValidBdPhone('+8801712345678'), true);
  assert.equal(isValidBdPhone('01819223344'), true);
  assert.equal(isValidBdPhone('01212345678'), false);
  assert.equal(isValidBdPhone('12345'), false);

  assert.equal(isValidNid('1993269184725'), true);
  assert.equal(isValidNid('1234567890'), true);
  assert.equal(isValidNid('12345'), false);

  assert.equal(isValidPassport('A05128894'), true);
  assert.equal(isValidPassport('E07219482'), true);
  assert.equal(isValidPassport('12345678'), false);
});

test('FM02 rejects underage applicants and empty required fields', () => {
  const form = createEmptyApplicationForm();
  const emptyErrors = validateFM02(form.fm02);
  assert.ok(emptyErrors.fm02_full_name_en);
  assert.ok(emptyErrors.fm02_nid_number);

  const underageErrors = validateFM02({
    ...form.fm02,
    fm02_full_name_en: 'Test Citizen',
    fm02_full_name_bn: 'টেস্ট নাগরিক',
    fm02_father_name: 'Father Name',
    fm02_mother_name: 'Mother Name',
    fm02_date_of_birth: '2015-01-01',
    fm02_gender: 'MALE',
    fm02_marital_status: 'SINGLE',
    fm02_nid_number: '1993269184725',
  });
  assert.equal(underageErrors.fm02_date_of_birth, 'validation.ageRange');

  const missingNationality = validateFM02({
    ...form.fm02,
    fm02_full_name_en: 'Test Citizen',
    fm02_full_name_bn: 'টেস্ট নাগরিক',
    fm02_father_name: 'Father Name',
    fm02_mother_name: 'Mother Name',
    fm02_date_of_birth: '1995-01-01',
    fm02_gender: 'MALE',
    fm02_marital_status: 'SINGLE',
    fm02_nationality: '',
    fm02_nid_number: '1993269184725',
  });
  assert.equal(missingNationality.fm02_nationality, 'validation.required');
});

test('FM03 enforces conditional prior travel details and passport expiry validity', () => {
  const base = createEmptyApplicationForm().fm03;
  const errors = validateFM03({
    ...base,
    fm03_passport_number: 'A05128894',
    fm03_issue_date: '2024-01-01',
    fm03_expiry_date: '2025-01-01',
    fm03_place_of_issue: 'Dhaka',
    fm03_prior_schengen_serbia_travel: 'YES',
    fm03_prior_travel_details: '',
  });
  assert.equal(errors.fm03_expiry_date, 'validation.passportSixMonths');
  assert.equal(errors.fm03_prior_travel_details, 'validation.priorTravelDetailsRequired');
});

test('FM04 enforces permanent address conditionally and does not require excluded upazila/union fields', () => {
  const base = createEmptyApplicationForm().fm04;
  const errors = validateFM04({
    ...base,
    fm04_mobile_number: '+8801712345678',
    fm04_email: 'citizen@example.test',
    fm04_emergency_contact_name: 'Relative',
    fm04_emergency_contact_phone: '+8801812345678',
    fm04_present_division: 'DIV-DHK',
    fm04_present_district: 'DIS-DHK',
    fm04_present_upazila: '',
    fm04_present_address_line: 'House 10',
    fm04_present_postal_code: '1230',
    fm04_same_as_present: false,
  });
  assert.equal(errors.fm04_present_upazila, undefined);
  assert.equal(errors.fm04_permanent_upazila, undefined);
  assert.equal(errors.fm04_permanent_division, 'validation.required');
  assert.equal(errors.fm04_permanent_postal_code, 'validation.postalCodeFormat');
});

test('FM05 enforces a positive canonical salary, currency, and required employer details', () => {
  const base = createEmptyApplicationForm().fm05;
  const errors = validateFM05({
    ...base,
    fm05_education_level: 'DIPLOMA',
    fm05_primary_trade: 'TRD-ELEC',
    fm05_experience_years: '4',
    fm05_current_occupation: 'Electrician',
    fm05_serbia_employer_name: 'Balkan Grid',
    fm05_serbia_employer_city: 'SRB-BG',
    fm05_job_title_serbia: 'Technician',
    fm05_contract_reference: 'REF-100',
    fm04_salary_currency: 'EUR',
    fm05_expected_monthly_salary_eur: '0',
  });
  assert.equal(errors.fm05_expected_monthly_salary_eur, 'validation.salaryMinimum');

  const positiveErrors = validateFM05({
    ...base,
    fm05_education_level: 'DIPLOMA',
    fm05_primary_trade: 'TRD-ELEC',
    fm05_experience_years: '4',
    fm05_current_occupation: 'Electrician',
    fm05_serbia_employer_name: 'Balkan Grid',
    fm05_serbia_employer_city: 'SRB-BG',
    fm05_job_title_serbia: 'Technician',
    fm05_contract_reference: 'REF-100',
    fm04_salary_currency: 'EUR',
    fm05_expected_monthly_salary_eur: '0.01',
  });
  assert.equal(positiveErrors.fm05_expected_monthly_salary_eur, undefined);
});

test('FM06 validates required document slots and file size/type constraints', () => {
  const missingErrors = validateFM06Documents([], SYNTHETIC_REFERENCE_DATASET.documentSlots);
  assert.equal(missingErrors.DOC_PASSPORT_BIO, 'validation.documentRequired');
  assert.equal(missingErrors.DOC_TRADE_CERT, undefined);

  const photoSlot = SYNTHETIC_REFERENCE_DATASET.documentSlots.find((s) => s.slotCode === 'DOC_PHOTO')!;
  assert.equal(
    validateFileForSlot({ name: 'bad.pdf', type: 'application/pdf', size: 1000 }, photoSlot),
    'validation.invalidFileType'
  );
  assert.equal(
    validateFileForSlot({ name: 'huge.jpg', type: 'image/jpeg', size: 4 * 1024 * 1024 }, photoSlot),
    'validation.fileTooLarge'
  );
  assert.equal(
    validateFileForSlot({ name: 'ok.jpg', type: 'image/jpeg', size: 500_000 }, photoSlot),
    null
  );
});

test('Reference geography dataset matches Ledger counts (8 divisions, 64 districts, 249 nationalities, 8 slots, 0 upazilas)', () => {
  assert.equal(SYNTHETIC_REFERENCE_DATASET.divisions.length, 8);
  assert.equal(SYNTHETIC_REFERENCE_DATASET.districts.length, 64);
  assert.equal(SYNTHETIC_REFERENCE_DATASET.upazilas.length, 0);
  assert.equal(SYNTHETIC_REFERENCE_DATASET.nationalities?.length, 249);
  assert.equal(SYNTHETIC_REFERENCE_DATASET.documentSlots.length, 8);
  assert.ok(SYNTHETIC_REFERENCE_DATASET.documentSlots.some((s) => s.slotCode === 'DOC_POA'));
  assert.ok(SYNTHETIC_REFERENCE_DATASET.documentSlots.some((s) => s.slotCode === 'DOC_SUPPORTING'));
});

test('Bengali numeral/currency formatting for BDT 1,100 schedule and EN/BN dictionary key parity', () => {
  assert.equal(toLocaleDigits('1100', 'bn'), '১১০০');
  assert.equal(formatCurrencyBdt(1100, 'en'), 'BDT 1,100');
  assert.equal(formatCurrencyBdt(1100, 'bn'), '৳ ১,১০০');
  assert.deepEqual(Object.keys(en).sort(), Object.keys(bn).sort());
  assert.deepEqual(Object.keys(en.status).sort(), Object.keys(bn.status).sort());
});

