import type {
  ApplicationDocument,
  ApplicationFormData,
  ApplicationStatus,
  CitizenApplication,
  ClaimStatus,
  CompanyRosterCitizenCreatePayload,
  ContactRoutePreference,
  DocumentSlotCode,
  DocumentUploadStatus,
  DraftFormSectionId,
  FM02PersonalInfo,
  FM03PassportInfo,
  FM04ContactAddressInfo,
  FM05EmploymentInfo,
  PaymentStatus,
  PublishedNoticeDescriptor,
} from './types';

/**
 * Client-editable A02 sections. FM02 service selection is fixed by the server and
 * remains in the FieldMap definition for reads, but is never emitted as a client mutation.
 * FM07 is review/finalize only (A07/A08) and MUST NEVER be dispatched to PATCH /cases/{id}/draft.
 */
export const CANONICAL_DRAFT_FORM_SECTIONS: readonly DraftFormSectionId[] = [
  'FM03',
  'FM04',
  'FM05',
] as const;

export const CANONICAL_A02_FIELD_ALLOWLIST: Readonly<Record<DraftFormSectionId, readonly string[]>> = {
  FM02: ['F-0029', 'F-0320', 'F-0321'],
  FM03: [
    'F-0005', 'F-0003', 'F-0004', 'F-0710', 'F-0006', 'F-0008', 'F-0009',
    'F-0011', 'F-0068', 'F-0069', 'F-0016', 'F-0017', 'F-0018', 'F-0217',
    'F-0019', 'F-0107', 'F-0020', 'F-0021', 'F-0336', 'F-0330', 'F-0331',
    'F-0334', 'F-0335', 'F-0010',
  ],
  FM04: ['F-0091', 'F-0122', 'F-0244', 'F-0123', 'F-0137', 'F-0139', 'F-0140', 'F-0110', 'F-0111', 'F-0799', 'R7X01'],
  FM05: ['F-0267'],
};

export function isCanonicalDraftSectionId(value: string): value is DraftFormSectionId {
  return value === 'FM03' || value === 'FM04' || value === 'FM05';
}

function hasBaselineField(
  baseline: Readonly<Record<string, unknown>> | undefined,
  fieldId: string
): boolean {
  return Boolean(baseline && Object.prototype.hasOwnProperty.call(baseline, fieldId));
}

function validateCanonicalSectionFields(
  section: DraftFormSectionId,
  source: Readonly<Record<string, unknown>> | undefined
): void {
  if (!source) return;
  const allowed = new Set(CANONICAL_A02_FIELD_ALLOWLIST[section]);
  for (const [fieldId, value] of Object.entries(source)) {
    if (!allowed.has(fieldId)) {
      throw new Error(`Unknown canonical ${section} field "${fieldId}".`);
    }
    if (section === 'FM02') {
      throw new Error('FM02 values are fixed by the server and cannot be submitted by the client.');
    }
    if (section === 'FM04' && fieldId === 'R7X01') {
      // CaseView may include this server-derived flag; it is never emitted by the client.
      continue;
    }
    if (value === undefined || value === null || value === '') continue;
    if (section === 'FM03' && fieldId === 'F-0010') {
      if (
        !Array.isArray(value) ||
        value.length > 5 ||
        value.some((code) => typeof code !== 'string' || !code.trim()) ||
        new Set(value).size !== value.length
      ) {
        throw new Error('F-0010 must contain at most five unique country codes.');
      }
      continue;
    }
    if (fieldId === 'F-0111') {
      const amount = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
      if (!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(amount) || amount.length > 15 || amount.replace('.', '').length > 14 || Number(amount) <= 0) {
        throw new Error('F-0111 must be a positive salary with at most two decimal places.');
      }
      continue;
    }
    if (fieldId === 'F-0267' && typeof value === 'string' && value.trim().length > 2000) {
      throw new Error('F-0267 exceeds the canonical 2,000-character limit.');
    }
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
      throw new Error(`${fieldId} has an invalid canonical value type.`);
    }
  }
}

function putString(
  target: Record<string, unknown>,
  fieldId: string,
  value: unknown,
  baseline?: Readonly<Record<string, unknown>>
): void {
  if (typeof value !== 'string') return;
  const normalized = value.trim();
  if (normalized) {
    target[fieldId] = normalized;
  } else if (hasBaselineField(baseline, fieldId)) {
    // Explicit null clears an existing SQL value; empty strings are rejected by A02.
    target[fieldId] = null;
  }
}

function buildFM03Fields(formData: Partial<ApplicationFormData>): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  const baseline = formData.canonicalDraftFields?.FM03;
  validateCanonicalSectionFields('FM03', baseline);
  const personal = formData.fm02;
  const passport = formData.fm03;
  const contactAddress = formData.fm04;
  if (personal) {
    putString(fields, 'F-0005', personal.fm03_given_names, baseline);
    putString(fields, 'F-0003', personal.fm03_surname, baseline);
    putString(fields, 'F-0004', personal.fm03_birth_surname, baseline);
    putString(fields, 'F-0710', personal.fm02_full_name_bn, baseline);
    putString(fields, 'F-0006', personal.fm02_date_of_birth, baseline);
    putString(fields, 'F-0008', personal.fm03_birth_place, baseline);
    putString(fields, 'F-0009', personal.fm03_birth_country_code, baseline);
    putString(fields, 'F-0011', personal.fm03_birth_nationality_code, baseline);
    const currentNationalities = (personal.fm03_current_nationalities ?? [])
      .filter((code) => typeof code === 'string' && code.trim())
      .map((code) => code.trim());
    if (
      currentNationalities.length > 5 ||
      new Set(currentNationalities).size !== currentNationalities.length
    ) {
      throw new Error('F-0010 must contain at most five unique country codes.');
    }
    if (currentNationalities.length || hasBaselineField(baseline, 'F-0010')) {
      fields['F-0010'] = currentNationalities;
    }
  }
  if (passport) {
    if (passport.fm03_passport_type && !['ORDINARY', 'DIPLOMATIC', 'SERVICE', 'OTHER'].includes(passport.fm03_passport_type)) {
      throw new Error('F-0016 has an unsupported passport type.');
    }
    putString(fields, 'F-0016', passport.fm03_passport_type, baseline);
    putString(fields, 'F-0017', passport.fm03_other_passport_type, baseline);
    putString(fields, 'F-0018', passport.fm03_passport_number, baseline);
    putString(fields, 'F-0217', passport.fm03_issuing_country_code, baseline);
    putString(fields, 'F-0019', passport.fm03_issuing_authority, baseline);
    putString(fields, 'F-0107', passport.fm03_place_of_issue, baseline);
    putString(fields, 'F-0020', passport.fm03_issue_date, baseline);
    putString(fields, 'F-0021', passport.fm03_expiry_date, baseline);
  }
  if (contactAddress) {
    putString(fields, 'F-0068', contactAddress.fm04_mobile_number, baseline);
    putString(fields, 'F-0069', contactAddress.fm04_email, baseline);
    putString(fields, 'F-0336', contactAddress.fm03_address_country_code, baseline);
    putString(fields, 'F-0330', contactAddress.fm04_present_division, baseline);
    putString(fields, 'F-0331', contactAddress.fm04_present_district, baseline);
    putString(fields, 'F-0334', contactAddress.fm04_present_postal_code, baseline);
    putString(fields, 'F-0335', contactAddress.fm04_present_address_line, baseline);
  }
  return fields;
}

function buildFM04Fields(formData: Partial<ApplicationFormData>): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  const baseline = formData.canonicalDraftFields?.FM04;
  validateCanonicalSectionFields('FM04', baseline);
  const employment = formData.fm05;
  if (employment) {
    putString(fields, 'F-0091', employment.fm05_serbia_employer_name, baseline);
    putString(fields, 'F-0122', employment.fm04_employer_registration_no, baseline);
    putString(fields, 'F-0244', employment.fm04_employer_tax_id, baseline);
    putString(fields, 'F-0123', employment.fm04_employer_registered_address, baseline);
    putString(fields, 'F-0137', employment.fm04_employer_contact_name, baseline);
    putString(fields, 'F-0139', employment.fm04_employer_contact_phone, baseline);
    putString(fields, 'F-0140', employment.fm04_employer_contact_email, baseline);
    putString(fields, 'F-0110', employment.fm05_job_title_serbia, baseline);
    const amount = employment.fm05_expected_monthly_salary_eur.trim();
    const currency = (employment.fm04_salary_currency ?? '').trim();
    if (amount && currency) {
      if (!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(amount) || amount.length > 15 || amount.replace('.', '').length > 14 || Number(amount) <= 0) {
        throw new Error('F-0111 must be a positive salary with at most two decimal places.');
      }
      // SQL intake_field_text expects the canonical salary as a decimal string.
      fields['F-0111'] = amount;
      putString(fields, 'F-0799', currency, baseline);
    } else if (amount || currency) {
      throw new Error('F-0111 and F-0799 must be provided together.');
    } else if (hasBaselineField(baseline, 'F-0111') || hasBaselineField(baseline, 'F-0799')) {
      fields['F-0111'] = null;
      fields['F-0799'] = null;
    }
  }
  return fields;
}

export function serializeCanonicalDraftSectionFields(
  formId: DraftFormSectionId,
  formData: Partial<ApplicationFormData>
): Record<string, unknown> {
  if (formId === 'FM02') {
    throw new Error('FM02 service selection is fixed by the server and cannot be submitted through A02.');
  }
  if (formId === 'FM03') return buildFM03Fields(formData);
  if (formId === 'FM04') return buildFM04Fields(formData);
  const fields: Record<string, unknown> = {};
  const baseline = formData.canonicalDraftFields?.FM05;
  validateCanonicalSectionFields('FM05', baseline);
  putString(fields, 'F-0267', formData.fm05?.fm05_application_comments, baseline);
  return fields;
}

/**
 * Builds the exact canonical A02 PATCH /cases/{caseId}/draft request body.
 * contactRoute is restricted to FM03 and the two server-supported values.
 */
export function buildCanonicalA02DraftBody(params: {
  formId: DraftFormSectionId;
  formData: Partial<ApplicationFormData>;
  contactRoute?: ContactRoutePreference;
}): {
  formId: DraftFormSectionId;
  fields: Record<string, unknown>;
  contactRoute?: ContactRoutePreference;
} {
  if (params.contactRoute !== undefined && params.formId !== 'FM03') {
    throw new Error('contactRoute is only permitted on FM03 draft mutations.');
  }
  if (params.contactRoute !== undefined && !['EMAIL', 'PHONE'].includes(params.contactRoute)) {
    throw new Error('contactRoute must be EMAIL or PHONE.');
  }
  const fields = serializeCanonicalDraftSectionFields(params.formId, params.formData);
  return {
    formId: params.formId,
    fields,
    ...(params.formId === 'FM03' && params.contactRoute ? { contactRoute: params.contactRoute } : {}),
  };
}

/**
 * Maps collected Company Roster applicant details to canonical FM02–FM05 draft sections
 * for transfer AFTER OW13-A04 POST /company/citizens creates the citizen + DRAFT case.
 */
export function buildDraftFormDataFromRosterPayload(
  payload: CompanyRosterCitizenCreatePayload
): Partial<ApplicationFormData> {
  return {
    fm02: {
      fm03_given_names: '',
      fm03_surname: '',
      fm03_birth_surname: '',
      fm03_birth_place: '',
      fm03_birth_country_code: '',
      fm03_birth_nationality_code: '',
      fm02_full_name_en: payload.fullNameEn.trim(),
      fm02_full_name_bn: payload.fullNameBn.trim(),
      fm02_father_name: '',
      fm02_mother_name: '',
      fm02_date_of_birth: '',
      fm02_gender: '',
      fm02_marital_status: '',
      fm02_nationality: '',
      fm02_nid_number: payload.nidNumber.trim(),
      fm02_birth_reg_number: '',
    },
    fm03: {
      fm03_passport_number: payload.passportNumber.trim().toUpperCase(),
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
      fm04_mobile_number: payload.phone.trim(),
      fm04_alt_mobile: '',
      fm04_email: payload.email.trim(),
      fm04_emergency_contact_name: '',
      fm04_emergency_contact_phone: '',
      fm04_present_division: '',
      fm04_present_district: '',
      fm04_present_upazila: '',
      fm04_present_address_line: '',
      fm04_present_postal_code: '',
      fm04_same_as_present: false,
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
      fm05_primary_trade: payload.tradeCategory.trim(),
      fm05_experience_years: '',
      fm05_current_occupation: '',
      fm05_serbia_employer_name: '',
      fm05_serbia_employer_city: '',
      fm05_job_title_serbia: '',
      fm05_contract_reference: '',
      fm05_expected_monthly_salary_eur: '',
    },
  };
}

/**
 * Serializes canonical FM08 evidence response fields for A27 POST /me/requests/{requestId}/response.
 */
export function serializeCanonicalFM08Fields(params: {
  responseNote: string;
  responseDocumentId?: string;
}): Record<string, unknown> {
  // Authoritative FM08 / submit_evidence_response permits only F-0473 (text)
  // and F-0474 (one document UUID linked to this REQUEST_RESPONSE parent).
  // Never send workspace aliases or let extra fields override a user's response.
  const fields: Record<string, unknown> = {};
  const note = params.responseNote.trim();
  if (note.length > 2000) {
    throw new Error('Evidence response exceeds the canonical 2000-character limit.');
  }
  const documentId = params.responseDocumentId;
  if (note) fields['F-0473'] = note;
  if (documentId !== undefined && documentId !== null) {
    if (typeof documentId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(documentId)) {
      throw new Error('FM08 response document must be a canonical document UUID.');
    }
    fields['F-0474'] = documentId;
  }
  return fields;
}

/**
 * Stable UUIDv4 command-key registry so lost-response retries on the same
 * (applicationId, formId, expectedVersion) reuse the exact same requestKey until confirmed.
 */
const pendingDraftRequestKeys = new Map<string, string>();

function makeDraftCommandScopeKey(
  applicationId: string,
  formId: DraftFormSectionId,
  expectedVersion: number
): string {
  return `${applicationId}::${formId}::v${expectedVersion}`;
}

export function getOrCreateStableDraftRequestKey(
  applicationId: string,
  formId: DraftFormSectionId,
  expectedVersion: number,
  uuidGenerator: () => string
): string {
  const scopeKey = makeDraftCommandScopeKey(applicationId, formId, expectedVersion);
  const existing = pendingDraftRequestKeys.get(scopeKey);
  if (existing) {
    return existing;
  }
  const generated = uuidGenerator();
  pendingDraftRequestKeys.set(scopeKey, generated);
  return generated;
}

export function clearStableDraftRequestKey(
  applicationId: string,
  formId: DraftFormSectionId,
  expectedVersion: number
): void {
  pendingDraftRequestKeys.delete(makeDraftCommandScopeKey(applicationId, formId, expectedVersion));
}

export function clearAllStableDraftRequestKeys(): void {
  pendingDraftRequestKeys.clear();
}

/**
 * Resolves the authoritative published NOTICE version string from live GET /help items.
 * Never fabricates a version when no matching published notice exists.
 */
export function resolvePublishedNoticeVersion(
  notices: readonly PublishedNoticeDescriptor[],
  kind: 'CONSENT' | 'AUTHORITY'
): PublishedNoticeDescriptor | null {
  const published = notices.filter(
    (item) =>
      item.status.toUpperCase() === 'PUBLISHED' &&
      (item.category.toUpperCase() === 'NOTICE' || item.category.toUpperCase() === 'LEGAL')
  );
  if (published.length === 0) {
    return null;
  }

  const matcher =
    kind === 'CONSENT'
      ? /consent|application|declaration|submission/i
      : /representation|authority|company\s+authority|citizen\s+representation/i;

  const exact = published.find((item) => matcher.test(item.title));
  if (exact) {
    return exact;
  }

  if (kind === 'AUTHORITY') {
    const companyEnrollment = published.find((item) => /company|enrollment/i.test(item.title));
    if (companyEnrollment) {
      return companyEnrollment;
    }
  }

  return null;
}

function createEmptyApplicationFormData(): ApplicationFormData {
  return {
    fm02: {
      fm03_given_names: '',
      fm03_surname: '',
      fm03_birth_surname: '',
      fm03_birth_place: '',
      fm03_birth_country_code: '',
      fm03_birth_nationality_code: '',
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
      fm04_same_as_present: false,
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
function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Adapts a canonical backend CaseView (which may use `caseId`/`caseCode`/`version` or omit
 * nested arrays not yet populated on a freshly created draft) into the strict CitizenApplication
 * shape WITHOUT inventing non-existent business facts. If the input already matches full
 * CitizenApplication keys, it is returned untouched for full runtime validation.
 */
export function normalizeCaseViewToApplicationInput(raw: unknown): unknown {
  if (!isPlainRecord(raw)) return raw;

  // Full legacy application projections still pass through to the strict validator.
  if (
    typeof raw.applicationId === 'string' &&
    typeof raw.applicationCode === 'string' &&
    typeof raw.revision === 'number' &&
    isPlainRecord(raw.formData)
  ) {
    return raw;
  }

  // Canonical API CaseView. Never synthesize owner, payment, lock or timestamp facts.
  const caseId = typeof raw.caseId === 'string' ? raw.caseId : undefined;
  const reference = typeof raw.reference === 'string' ? raw.reference : undefined;
  const applicationVersionId = typeof raw.applicationVersionId === 'string' ? raw.applicationVersionId : undefined;
  const revision = typeof raw.revision === 'number' ? raw.revision : undefined;
  const status = typeof raw.status === 'string' ? raw.status : undefined;
  const stableFields = isPlainRecord(raw.fields) ? raw.fields : undefined;
  if (
    !caseId ||
    !reference ||
    revision === undefined ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    !status ||
    !stableFields ||
    !Array.isArray(raw.documents) ||
    !Array.isArray(raw.allowedActions)
  ) {
    return raw;
  }

  const formData = createEmptyApplicationFormData();
  const canonicalDraftFields: Partial<Record<DraftFormSectionId, Readonly<Record<string, unknown>>>> = {};
  for (const section of ['FM02', 'FM03', 'FM04', 'FM05'] as const) {
    const sectionFields: Record<string, unknown> = {};
    for (const fieldId of CANONICAL_A02_FIELD_ALLOWLIST[section]) {
      if (Object.prototype.hasOwnProperty.call(stableFields, fieldId)) {
        sectionFields[fieldId] = stableFields[fieldId];
      }
    }
    canonicalDraftFields[section] = sectionFields;
  }
  formData.canonicalDraftFields = canonicalDraftFields;

  const textField = (fieldId: string): string => {
    const value = stableFields[fieldId];
    return typeof value === 'string' ? value : '';
  };
  formData.fm02.fm03_given_names = textField('F-0005');
  formData.fm02.fm03_surname = textField('F-0003');
  formData.fm02.fm03_birth_surname = textField('F-0004');
  formData.fm02.fm02_full_name_bn = textField('F-0710');
  formData.fm02.fm02_date_of_birth = textField('F-0006');
  formData.fm02.fm03_birth_place = textField('F-0008');
  formData.fm02.fm03_birth_country_code = textField('F-0009');
  formData.fm02.fm03_birth_nationality_code = textField('F-0011');
  const nationalities = stableFields['F-0010'];
  formData.fm02.fm03_current_nationalities =
    Array.isArray(nationalities) && nationalities.every((code) => typeof code === 'string')
      ? [...nationalities]
      : [];
  formData.fm02.fm02_nationality = formData.fm02.fm03_current_nationalities[0] ?? '';
  formData.fm03.fm03_passport_type = textField('F-0016') as FM03PassportInfo['fm03_passport_type'];
  formData.fm03.fm03_other_passport_type = textField('F-0017');
  formData.fm03.fm03_passport_number = textField('F-0018');
  formData.fm03.fm03_issuing_country_code = textField('F-0217');
  formData.fm03.fm03_issuing_authority = textField('F-0019');
  formData.fm03.fm03_place_of_issue = textField('F-0107');
  formData.fm03.fm03_issue_date = textField('F-0020');
  formData.fm03.fm03_expiry_date = textField('F-0021');
  formData.fm04.fm04_mobile_number = textField('F-0068');
  formData.fm04.fm04_email = textField('F-0069');
  formData.fm04.fm03_address_country_code = textField('F-0336');
  formData.fm04.fm04_present_division = textField('F-0330');
  formData.fm04.fm04_present_district = textField('F-0331');
  formData.fm04.fm04_present_postal_code = textField('F-0334');
  formData.fm04.fm04_present_address_line = textField('F-0335');
  formData.fm05.fm05_serbia_employer_name = textField('F-0091');
  formData.fm05.fm04_employer_registration_no = textField('F-0122');
  formData.fm05.fm04_employer_tax_id = textField('F-0244');
  formData.fm05.fm04_employer_registered_address = textField('F-0123');
  formData.fm05.fm04_employer_contact_name = textField('F-0137');
  formData.fm05.fm04_employer_contact_phone = textField('F-0139');
  formData.fm05.fm04_employer_contact_email = textField('F-0140');
  formData.fm05.fm05_job_title_serbia = textField('F-0110');
  const salary = stableFields['F-0111'];
  formData.fm05.fm05_expected_monthly_salary_eur =
    typeof salary === 'number' && Number.isFinite(salary) ? String(salary) : '';
  formData.fm05.fm04_salary_currency = textField('F-0799');
  formData.fm05.fm05_application_comments = textField('F-0267');

  const documentSlotByField: Record<string, DocumentSlotCode> = {
    'F-0001': 'DOC_PHOTO',
    'F-0260': 'DOC_PASSPORT_BIO',
    'F-0261': 'DOC_SUPPORTING',
    'F-0262': 'DOC_SUPPORTING',
    'F-0263': 'DOC_JOB_OFFER',
    'F-0264': 'DOC_POA',
    'F-0265': 'DOC_SUPPORTING',
    'F-0266': 'DOC_SUPPORTING',
  };
  const documents: ApplicationDocument[] = [];
  for (const item of raw.documents) {
    if (!isPlainRecord(item)) return raw;
    const fileId = typeof item.fileId === 'string' ? item.fileId : undefined;
    const fieldId = typeof item.fieldId === 'string' ? item.fieldId : undefined;
    const slotCode = fieldId ? documentSlotByField[fieldId] : undefined;
    const fileName = typeof item.filename === 'string' ? item.filename : undefined;
    const mimeType = typeof item.mimeType === 'string' ? item.mimeType : undefined;
    const sizeBytes = typeof item.sizeBytes === 'number' ? item.sizeBytes : undefined;
    const version = typeof item.version === 'number' ? item.version : undefined;
    const rawStatus = typeof item.status === 'string' ? item.status : undefined;
    const status: DocumentUploadStatus | undefined =
      rawStatus === 'ATTACHED' || rawStatus === 'CLEAN' || rawStatus === 'UPLOADED'
        ? 'UPLOADED'
        : rawStatus === 'VERIFIED' || rawStatus === 'REJECTED_RESUBMIT_REQUIRED'
          ? rawStatus
          : undefined;
    if (!fileId || !fieldId || !slotCode || !fileName || !mimeType || sizeBytes === undefined || version === undefined || !status) {
      return raw;
    }
    documents.push({
      documentId: fileId,
      slotCode,
      fieldId,
      ...(typeof item.linkId === 'string' ? { linkId: item.linkId } : {}),
      ...(typeof item.sha256 === 'string' ? { sha256: item.sha256 } : {}),
      fileName,
      mimeType,
      fileSizeBytes: sizeBytes,
      status,
      version,
    });
  }

  const serverActions = new Set(raw.allowedActions.filter((action): action is string => typeof action === 'string'));
  const allowedActions = new Set<CitizenApplication['allowedActions'][number]>();
  const actionMap: Record<string, CitizenApplication['allowedActions'][number]> = {
    A02: 'EDIT_DRAFT',
    A03: 'CANCEL_DRAFT',
    A08: 'SUBMIT_APPLICATION',
    A09: 'INITIATE_PAYMENT',
    A14: 'VIEW_RECEIPT',
    A27: 'RESPOND_EVIDENCE',
    A80: 'VIEW_REPORT',
    EDIT_DRAFT: 'EDIT_DRAFT',
    CANCEL_DRAFT: 'CANCEL_DRAFT',
    SUBMIT_APPLICATION: 'SUBMIT_APPLICATION',
    INITIATE_PAYMENT: 'INITIATE_PAYMENT',
    VIEW_RECEIPT: 'VIEW_RECEIPT',
    RESPOND_EVIDENCE: 'RESPOND_EVIDENCE',
    CORRECT_REOPENED: 'CORRECT_REOPENED',
    VIEW_REPORT: 'VIEW_REPORT',
  };
  for (const action of serverActions) {
    const mapped = actionMap[action];
    if (mapped) allowedActions.add(mapped);
  }

  const createdAt =
    typeof raw.createdAt === 'string'
      ? raw.createdAt
      : typeof stableFields['F-0323'] === 'string'
        ? stableFields['F-0323']
        : undefined;
  const submittedAt =
    typeof raw.submittedAt === 'string'
      ? raw.submittedAt
      : typeof stableFields['F-0325'] === 'string'
        ? stableFields['F-0325']
        : undefined;
  const ownerAccountType =
    raw.ownerAccountType === 'INDIVIDUAL' || raw.ownerAccountType === 'COMPANY'
      ? raw.ownerAccountType
      : undefined;
  const paymentStatus =
    typeof raw.paymentStatus === 'string' &&
    ['UNPAID', 'ORDER_CREATED', 'PAID', 'FAILED', 'EXPIRED', 'CANCELLED'].includes(raw.paymentStatus)
      ? (raw.paymentStatus as PaymentStatus)
      : undefined;
  const citizenClaimStatus =
    raw.citizenClaimStatus === 'UNCLAIMED' ||
    raw.citizenClaimStatus === 'PENDING_VERIFICATION' ||
    raw.citizenClaimStatus === 'CLAIMED'
      ? (raw.citizenClaimStatus as ClaimStatus)
      : undefined;

  return {
    ...raw,
    applicationId: caseId,
    applicationCode: reference,
    ...(applicationVersionId ? { applicationVersionId } : {}),
    revision,
    ...(ownerAccountType ? { ownerAccountType } : {}),
    ...(typeof raw.ownerUserId === 'string' ? { ownerUserId: raw.ownerUserId } : {}),
    ...(typeof raw.submittedByCompanyId === 'string' ? { submittedByCompanyId: raw.submittedByCompanyId } : {}),
    ...(typeof raw.submittedByCompanyName === 'string' ? { submittedByCompanyName: raw.submittedByCompanyName } : {}),
    ...(typeof raw.citizenRosterId === 'string' ? { citizenRosterId: raw.citizenRosterId } : {}),
    ...(citizenClaimStatus ? { citizenClaimStatus } : {}),
    status,
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(typeof raw.isLocked === 'boolean' ? { isLocked: raw.isLocked } : {}),
    ...(createdAt ? { createdAt } : {}),
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt } : {}),
    ...(submittedAt ? { submittedAt } : {}),
    formData,
    documents,
    timeline: Array.isArray(raw.timeline) ? raw.timeline : [],
    evidenceRequests: Array.isArray(raw.evidenceRequests) ? raw.evidenceRequests : [],
    ...(raw.payment !== undefined ? { payment: raw.payment } : {}),
    reports: Array.isArray(raw.reports) ? raw.reports : [],
    projectionPartial: !Array.isArray(raw.timeline) || !Array.isArray(raw.evidenceRequests) || !Array.isArray(raw.reports),
    allowedActions: [...allowedActions],
  };
}
