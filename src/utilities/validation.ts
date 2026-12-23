import type {
  ApplicationDocument,
  ApplicationFormData,
  DocumentSlotDefinition,
  FM02PersonalInfo,
  FM03PassportInfo,
  FM04ContactAddressInfo,
  FM05EmploymentInfo,
  FM07DeclarationInfo,
} from '../api/contracts/types';

export type ValidationErrors = Record<string, string>;

const BD_PHONE_REGEX = /^(\+8801|01)[3-9]\d{8}$/;
const CANONICAL_PHONE_REGEX = /^\+[0-9]{7,15}$/;
const CANONICAL_SALARY_REGEX = /^[0-9]+(?:\.[0-9]{1,2})?$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NID_REGEX = /^(\d{10}|\d{13}|\d{17})$/;
const PASSPORT_REGEX = /^[A-Z][0-9A-Z]{7,8}$/;
const POSTAL_CODE_REGEX = /^\d{4}$/;

export function createEmptyApplicationForm(): ApplicationFormData {
  return {
    fm02: {
      fm03_given_names: '',
      fm03_surname: '',
      fm03_birth_surname: '',
      fm03_birth_place: '',
      fm03_birth_country_code: '',
      fm03_birth_nationality_code: '',
      fm03_current_nationalities: [],
      fm02_full_name_en: '',
      fm02_full_name_bn: '',
      fm02_father_name: '',
      fm02_mother_name: '',
      fm02_date_of_birth: '',
      fm02_gender: '',
      fm02_marital_status: '',
      fm02_nationality: '',
      fm02_nid_number: '',
      fm02_birth_reg_number: '',
    },
    fm03: {
      fm03_passport_number: '',
      fm03_passport_type: '',
      fm03_other_passport_type: '',
      fm03_issuing_country_code: '',
      fm03_issue_date: '',
      fm03_expiry_date: '',
      fm03_issuing_authority: '',
      fm03_place_of_issue: '',
      fm03_prior_schengen_serbia_travel: '',
      fm03_prior_travel_details: '',
    },
    fm04: {
      fm03_contact_route: '',
      fm03_address_country_code: '',
      fm04_mobile_number: '',
      fm04_alt_mobile: '',
      fm04_email: '',
      fm04_emergency_contact_name: '',
      fm04_emergency_contact_phone: '',
      fm04_present_division: '',
      fm04_present_district: '',
      fm04_present_upazila: '',
      fm04_present_address_line: '',
      fm04_present_postal_code: '',
      fm04_same_as_present: true,
      fm04_permanent_division: '',
      fm04_permanent_district: '',
      fm04_permanent_upazila: '',
      fm04_permanent_address_line: '',
      fm04_permanent_postal_code: '',
    },
    fm05: {
      fm04_employer_registration_no: '',
      fm04_employer_tax_id: '',
      fm04_employer_registered_address: '',
      fm04_employer_contact_name: '',
      fm04_employer_contact_phone: '',
      fm04_employer_contact_email: '',
      fm04_salary_currency: '',
      fm05_application_comments: '',
      fm05_education_level: '',
      fm05_primary_trade: '',
      fm05_experience_years: '',
      fm05_current_occupation: '',
      fm05_serbia_employer_name: '',
      fm05_serbia_employer_city: '',
      fm05_job_title_serbia: '',
      fm05_contract_reference: '',
      fm05_expected_monthly_salary_eur: '',
    },
    fm07: {
      fm07_accuracy_confirmed: false,
      fm07_terms_accepted: false,
      fm07_privacy_acknowledged: false,
    },
  };
}
const BENGALI_DIGIT_OFFSET = 0x09e6;

export function normalizeBengaliDigits(value: string): string {
  return value.replace(/[০-৯]/g, (ch) => String(ch.charCodeAt(0) - BENGALI_DIGIT_OFFSET));
}

export function normalizeBangladeshPhone(raw: string): string | null {
  const ascii = normalizeBengaliDigits(raw).trim();
  const compact = ascii.replace(/[\s\-()]/g, '');
  if (/^\+8801[3-9]\d{8}$/.test(compact)) {
    return compact;
  }
  if (/^8801[3-9]\d{8}$/.test(compact)) {
    return `+${compact}`;
  }
  if (/^01[3-9]\d{8}$/.test(compact)) {
    return `+88${compact}`;
  }
  return null;
}

export function normalizeSimulationLoginCode(raw: string): string {
  return normalizeBengaliDigits(raw).trim();
}

export interface SimulationPasswordValidationResult {
  readonly valid: boolean;
  readonly code?: 'PASSWORD_POLICY' | 'PASSWORD_MISMATCH';
  readonly reason?: 'minLength' | 'maxBytes' | 'controlChars' | 'mismatch';
}

export function validateSimulationPasswordPolicy(
  password: string,
  confirmPassword?: string
): SimulationPasswordValidationResult {
  if (/[\u0000-\u001F\u007F]/.test(password)) {
    return { valid: false, code: 'PASSWORD_POLICY', reason: 'controlChars' };
  }
  if (Array.from(password).length < 8) {
    return { valid: false, code: 'PASSWORD_POLICY', reason: 'minLength' };
  }
  const utf8Bytes = new TextEncoder().encode(password).length;
  if (utf8Bytes > 72) {
    return { valid: false, code: 'PASSWORD_POLICY', reason: 'maxBytes' };
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return { valid: false, code: 'PASSWORD_MISMATCH', reason: 'mismatch' };
  }
  return { valid: true };
}

const SYNTHETIC_PROVIDER_EMAIL_PATTERNS: readonly RegExp[] = [
  /@(?:[a-z0-9-]+\.)*supabase\.(?:co|in|internal|local)$/i,
  /@(?:sim|simulation|synthetic|auth|internal|local|noreply|phone)\.[a-z0-9.-]+$/i,
  /@[a-z0-9.-]+\.(?:internal|local|invalid)$/i,
  /^(?:sim|simulation|citizen|phone|applicant)[+._-][a-z0-9._-]+@/i,
];

export function isSyntheticProviderEmailAlias(email: string | undefined | null): boolean {
  const trimmed = (email ?? '').trim().toLowerCase();
  if (!trimmed) return false;
  return SYNTHETIC_PROVIDER_EMAIL_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function sanitizeCitizenDisplayEmail(
  email: string | undefined | null,
  forceOpaque = false
): string {
  if (forceOpaque) return '';
  const trimmed = (email ?? '').trim();
  if (!trimmed || isSyntheticProviderEmailAlias(trimmed)) {
    return '';
  }
  return trimmed;
}

export function isValidBdPhone(value: string): boolean {
  return normalizeBangladeshPhone(value) !== null || BD_PHONE_REGEX.test(value.replace(/[\s-]/g, ''));
}

export function isValidEmail(value: string): boolean {
  return EMAIL_REGEX.test(value.trim());
}

export function isValidCanonicalPhone(value: string): boolean {
  return CANONICAL_PHONE_REGEX.test(value.trim());
}

export function isValidNid(value: string): boolean {
  return NID_REGEX.test(value.trim());
}

export function isValidPassport(value: string): boolean {
  return PASSPORT_REGEX.test(value.trim().toUpperCase());
}

export function validateFM02(data: FM02PersonalInfo): ValidationErrors {
  const errors: ValidationErrors = {};
  const currentNationalities = data.fm03_current_nationalities ?? [];
  if (
    currentNationalities.length > 5 ||
    currentNationalities.some((code) => !code.trim()) ||
    new Set(currentNationalities).size !== currentNationalities.length
  ) {
    errors.fm03_current_nationalities = 'validation.required';
  }
  if (!data.fm02_full_name_en.trim() || data.fm02_full_name_en.trim().length < 3) {
    errors.fm02_full_name_en = 'validation.requiredMin3';
  }
  if (!data.fm02_full_name_bn.trim()) errors.fm02_full_name_bn = 'validation.required';
  if (!data.fm02_father_name.trim()) errors.fm02_father_name = 'validation.required';
  if (!data.fm02_mother_name.trim()) errors.fm02_mother_name = 'validation.required';
  if (!data.fm02_date_of_birth.trim()) {
    errors.fm02_date_of_birth = 'validation.required';
  } else {
    const age = calculateExactAge(data.fm02_date_of_birth);
    if (age === null || age < 18 || age > 65) errors.fm02_date_of_birth = 'validation.ageRange';
  }
  if (!data.fm02_gender) errors.fm02_gender = 'validation.required';
  if (!data.fm02_marital_status) errors.fm02_marital_status = 'validation.required';
  if (!data.fm02_nationality?.trim()) errors.fm02_nationality = 'validation.required';
  if (!data.fm02_nid_number.trim()) errors.fm02_nid_number = 'validation.required';
  else if (!isValidNid(data.fm02_nid_number)) errors.fm02_nid_number = 'validation.nidFormat';
  return errors;
}

export function validateFM03(data: FM03PassportInfo): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!data.fm03_passport_number.trim()) {
    errors.fm03_passport_number = 'validation.required';
  } else if (!isValidPassport(data.fm03_passport_number)) {
    errors.fm03_passport_number = 'validation.passportFormat';
  }
  if (!data.fm03_passport_type) errors.fm03_passport_type = 'validation.required';
  if (!data.fm03_issue_date.trim()) {
    errors.fm03_issue_date = 'validation.required';
  } else {
    const issue = parseIsoCalendarDate(data.fm03_issue_date);
    if (!issue) errors.fm03_issue_date = 'validation.issueDateFuture';
    else if (issue > getTodayStartLocal()) errors.fm03_issue_date = 'validation.issueDateFuture';
  }
  if (!data.fm03_expiry_date.trim()) {
    errors.fm03_expiry_date = 'validation.required';
  } else if (data.fm03_issue_date && data.fm03_expiry_date <= data.fm03_issue_date) {
    errors.fm03_expiry_date = 'validation.expiryAfterIssue';
  } else {
    const expiry = parseIsoCalendarDate(data.fm03_expiry_date);
    const minimumExpiry = getTodayStartLocal();
    minimumExpiry.setMonth(minimumExpiry.getMonth() + 6);
    if (!expiry || expiry < minimumExpiry) errors.fm03_expiry_date = 'validation.passportSixMonths';
  }
  if (!data.fm03_place_of_issue.trim()) errors.fm03_place_of_issue = 'validation.required';
  if (!data.fm03_prior_schengen_serbia_travel) errors.fm03_prior_schengen_serbia_travel = 'validation.required';
  if (data.fm03_prior_schengen_serbia_travel === 'YES' && data.fm03_prior_travel_details.trim().length < 5) {
    errors.fm03_prior_travel_details = 'validation.priorTravelDetailsRequired';
  }
  return errors;
}

export function validateFM04(data: FM04ContactAddressInfo): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!data.fm04_mobile_number.trim()) errors.fm04_mobile_number = 'validation.required';
  else if (!isValidCanonicalPhone(data.fm04_mobile_number)) {
    errors.fm04_mobile_number = 'validation.phoneFormat';
  }
  if (data.fm04_alt_mobile.trim() && !isValidCanonicalPhone(data.fm04_alt_mobile)) {
    errors.fm04_alt_mobile = 'validation.phoneFormat';
  }
  if (!data.fm04_email.trim()) errors.fm04_email = 'validation.required';
  else if (!isValidEmail(data.fm04_email)) {
    errors.fm04_email = 'validation.emailFormat';
  }
  if (!data.fm04_emergency_contact_name.trim()) errors.fm04_emergency_contact_name = 'validation.required';
  if (!data.fm04_emergency_contact_phone.trim()) errors.fm04_emergency_contact_phone = 'validation.required';
  else if (!isValidCanonicalPhone(data.fm04_emergency_contact_phone)) {
    errors.fm04_emergency_contact_phone = 'validation.phoneFormat';
  }
  if (!data.fm04_present_division) errors.fm04_present_division = 'validation.required';
  if (!data.fm04_present_district) errors.fm04_present_district = 'validation.required';
  if (!data.fm04_present_address_line.trim()) errors.fm04_present_address_line = 'validation.required';
  if (!POSTAL_CODE_REGEX.test(data.fm04_present_postal_code.trim())) {
    errors.fm04_present_postal_code = 'validation.postalCodeFormat';
  }
  if (!data.fm04_same_as_present) {
    if (!data.fm04_permanent_division) errors.fm04_permanent_division = 'validation.required';
    if (!data.fm04_permanent_district) errors.fm04_permanent_district = 'validation.required';
    if (!data.fm04_permanent_address_line.trim()) errors.fm04_permanent_address_line = 'validation.required';
    if (!POSTAL_CODE_REGEX.test(data.fm04_permanent_postal_code.trim())) {
      errors.fm04_permanent_postal_code = 'validation.postalCodeFormat';
    }
  }
  return errors;
}

export function validateFM05(data: FM05EmploymentInfo): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!data.fm05_education_level) errors.fm05_education_level = 'validation.required';
  if (!data.fm05_primary_trade) errors.fm05_primary_trade = 'validation.required';
  const experience = Number(data.fm05_experience_years);
  if (data.fm05_experience_years.trim() === '' || !Number.isFinite(experience) || experience < 0 || experience > 45) {
    errors.fm05_experience_years = 'validation.experienceRange';
  }
  if (!data.fm05_current_occupation.trim()) errors.fm05_current_occupation = 'validation.required';
  if (!data.fm05_serbia_employer_name.trim()) errors.fm05_serbia_employer_name = 'validation.required';
  if (!data.fm05_serbia_employer_city) errors.fm05_serbia_employer_city = 'validation.required';
  if (!data.fm05_job_title_serbia.trim()) errors.fm05_job_title_serbia = 'validation.required';
  if (!data.fm05_contract_reference.trim()) errors.fm05_contract_reference = 'validation.required';
  const amount = data.fm05_expected_monthly_salary_eur.trim();
  const currency = (data.fm04_salary_currency ?? '').trim();
  const contactPhone = (data.fm04_employer_contact_phone ?? '').trim();
  if (contactPhone && !isValidCanonicalPhone(contactPhone)) {
    errors.fm04_employer_contact_phone = 'validation.phoneFormat';
  }
  if (amount) {
    const value = Number(amount);
    const validShape =
      CANONICAL_SALARY_REGEX.test(amount) &&
      amount.length <= 15 &&
      amount.replace('.', '').length <= 14;
    if (!validShape) {
      errors.fm05_expected_monthly_salary_eur = 'validation.salaryFormat';
    } else if (!Number.isFinite(value) || value <= 0) {
      errors.fm05_expected_monthly_salary_eur = 'validation.salaryMinimum';
    }
    if (!currency) errors.fm04_salary_currency = 'validation.required';
  } else {
    errors.fm05_expected_monthly_salary_eur = 'validation.required';
    if (!currency) errors.fm04_salary_currency = 'validation.required';
  }
  return errors;
}

export function validateFM06Documents(
  documents: readonly ApplicationDocument[],
  slots: readonly DocumentSlotDefinition[]
): ValidationErrors {
  const errors: ValidationErrors = {};
  for (const slot of slots) {
    if (!slot.required) continue;
    const match = documents.find(
      (doc) => doc.slotCode === slot.slotCode && doc.status !== 'MISSING' && doc.status !== 'REJECTED_RESUBMIT_REQUIRED'
    );
    if (!match) {
      errors[slot.slotCode] = 'validation.documentRequired';
    }
  }
  return errors;
}

export function validateFM07(data: FM07DeclarationInfo): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!data.fm07_accuracy_confirmed) errors.fm07_accuracy_confirmed = 'validation.declarationRequired';
  if (!data.fm07_terms_accepted) errors.fm07_terms_accepted = 'validation.declarationRequired';
  if (!data.fm07_privacy_acknowledged) errors.fm07_privacy_acknowledged = 'validation.declarationRequired';
  return errors;
}

export function parseIsoCalendarDate(raw: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return dt;
}

function getTodayStartLocal(referenceDate = new Date()): Date {
  return new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
}

export function calculateExactAge(dobIso: string, referenceDate = new Date()): number | null {
  const dob = parseIsoCalendarDate(dobIso);
  if (!dob) return null;
  const today = getTodayStartLocal(referenceDate);
  if (dob > today) return -1;
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age;
}

export function validateFileForSlot(
  file: { name: string; type: string; size: number },
  slot: DocumentSlotDefinition
): string | null {
  if (file.size <= 0) {
    return 'validation.emptyFile';
  }
  if (!slot.acceptedMimeTypes.includes(file.type)) {
    return 'validation.invalidFileType';
  }
  if (file.size > slot.maxSizeMb * 1024 * 1024) {
    return 'validation.fileTooLarge';
  }
  return null;
}

export function validateFullApplication(
  formData: ApplicationFormData,
  documents: readonly ApplicationDocument[],
  slots: readonly DocumentSlotDefinition[]
): ValidationErrors {
  return {
    ...validateFM02(formData.fm02),
    ...validateFM03(formData.fm03),
    ...validateFM04(formData.fm04),
    ...validateFM05(formData.fm05),
    ...validateFM06Documents(documents, slots),
    ...validateFM07(formData.fm07),
  };
}

