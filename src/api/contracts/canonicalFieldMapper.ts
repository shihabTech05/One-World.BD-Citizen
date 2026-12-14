import type {
  ApplicationFormData,
  ApplicationStatus,
  CitizenApplication,
  ClaimStatus,
  CompanyRosterCitizenCreatePayload,
  ContactRoutePreference,
  DraftFormSectionId,
  FM02PersonalInfo,
  FM03PassportInfo,
  FM04ContactAddressInfo,
  FM05EmploymentInfo,
  PaymentStatus,
  PublishedNoticeDescriptor,
} from './types';

/**
 * Canonical A02 draft form sections strictly allowed by backend contract: FM02, FM03, FM04, FM05.
 * FM07 is review/finalize only (A07/A08) and MUST NEVER be dispatched to PATCH /cases/{id}/draft.
 */
export const CANONICAL_DRAFT_FORM_SECTIONS: readonly DraftFormSectionId[] = [
  'FM02',
  'FM03',
  'FM04',
  'FM05',
] as const;

/**
 * Explicitly excluded UI-only FM04 keys that must never leak into canonical remote A02 payloads.
 */
export const EXCLUDED_FM04_UI_KEYS = new Set<string>([
  'fm04_present_upazila',
  'fm04_permanent_upazila',
  'fm04_same_as_present',
]);

const FM02_CANONICAL_KEYS: readonly (keyof FM02PersonalInfo)[] = [
  'fm02_full_name_en',
  'fm02_full_name_bn',
  'fm02_father_name',
  'fm02_mother_name',
  'fm02_date_of_birth',
  'fm02_gender',
  'fm02_marital_status',
  'fm02_nationality',
  'fm02_nid_number',
  'fm02_birth_reg_number',
] as const;

const FM03_CANONICAL_KEYS: readonly (keyof FM03PassportInfo)[] = [
  'fm03_passport_number',
  'fm03_passport_type',
  'fm03_issue_date',
  'fm03_expiry_date',
  'fm03_issuing_authority',
  'fm03_place_of_issue',
  'fm03_prior_schengen_serbia_travel',
  'fm03_prior_travel_details',
] as const;

const FM04_CANONICAL_KEYS: readonly (keyof FM04ContactAddressInfo)[] = [
  'fm04_mobile_number',
  'fm04_alt_mobile',
  'fm04_email',
  'fm04_emergency_contact_name',
  'fm04_emergency_contact_phone',
  'fm04_present_division',
  'fm04_present_district',
  'fm04_present_address_line',
  'fm04_present_postal_code',
  'fm04_permanent_division',
  'fm04_permanent_district',
  'fm04_permanent_address_line',
  'fm04_permanent_postal_code',
] as const;

const FM05_CANONICAL_KEYS: readonly (keyof FM05EmploymentInfo)[] = [
  'fm05_education_level',
  'fm05_primary_trade',
  'fm05_experience_years',
  'fm05_current_occupation',
  'fm05_serbia_employer_name',
  'fm05_serbia_employer_city',
  'fm05_job_title_serbia',
  'fm05_contract_reference',
  'fm05_expected_monthly_salary_eur',
] as const;

export function isCanonicalDraftSectionId(value: string): value is DraftFormSectionId {
  return value === 'FM02' || value === 'FM03' || value === 'FM04' || value === 'FM05';
}

/**
 * Serializes a single canonical draft form section (FM02, FM03, FM04, or FM05)
 * to a strict whitelisted FieldMap, stripping excluded UI-only fields such as
 * fm04_present_upazila, fm04_permanent_upazila, and fm04_same_as_present.
 */
export function serializeCanonicalDraftSectionFields(
  formId: DraftFormSectionId,
  formData: Partial<ApplicationFormData>
): Record<string, string | number | boolean> {
  const fields: Record<string, string | number | boolean> = {};

  if (formId === 'FM02' && formData.fm02) {
    for (const key of FM02_CANONICAL_KEYS) {
      const value = formData.fm02[key];
      if (value !== undefined && value !== null) {
        fields[key] = typeof value === 'string' ? value.trim() : value;
      }
    }
    return fields;
  }

  if (formId === 'FM03' && formData.fm03) {
    for (const key of FM03_CANONICAL_KEYS) {
      const value = formData.fm03[key];
      if (value !== undefined && value !== null) {
        fields[key] = typeof value === 'string' ? value.trim() : value;
      }
    }
    return fields;
  }

  if (formId === 'FM04' && formData.fm04) {
    const src = formData.fm04;
    const sameAsPresent = Boolean(src.fm04_same_as_present);
    for (const key of FM04_CANONICAL_KEYS) {
      if (EXCLUDED_FM04_UI_KEYS.has(key)) {
        continue;
      }
      let value = src[key];
      if (sameAsPresent) {
        if (key === 'fm04_permanent_division') value = src.fm04_present_division;
        if (key === 'fm04_permanent_district') value = src.fm04_present_district;
        if (key === 'fm04_permanent_address_line') value = src.fm04_present_address_line;
        if (key === 'fm04_permanent_postal_code') value = src.fm04_present_postal_code;
      }
      if (value !== undefined && value !== null) {
        fields[key] = typeof value === 'string' ? value.trim() : value;
      }
    }
    return fields;
  }

  if (formId === 'FM05' && formData.fm05) {
    for (const key of FM05_CANONICAL_KEYS) {
      const value = formData.fm05[key];
      if (value !== undefined && value !== null) {
        fields[key] = typeof value === 'string' ? value.trim() : value;
      }
    }
    return fields;
  }

  return fields;
}

/**
 * Builds the exact canonical A02 PATCH /cases/{id}/draft request body.
 * `contactRoute` is strictly permitted ONLY when `formId === 'FM03'`.
 */
export function buildCanonicalA02DraftBody(params: {
  formId: DraftFormSectionId;
  formData: Partial<ApplicationFormData>;
  contactRoute?: ContactRoutePreference;
}): {
  formId: DraftFormSectionId;
  fields: Record<string, string | number | boolean>;
  contactRoute?: ContactRoutePreference;
} {
  if (params.contactRoute !== undefined && params.formId !== 'FM03') {
    throw new Error('contactRoute is only permitted on FM03 draft mutations.');
  }
  const fields = serializeCanonicalDraftSectionFields(params.formId, params.formData);
  return {
    formId: params.formId,
    fields,
    ...(params.formId === 'FM03' && params.contactRoute
      ? { contactRoute: params.contactRoute }
      : {}),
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
      fm02_full_name_en: payload.fullNameEn.trim(),
      fm02_full_name_bn: payload.fullNameBn.trim(),
      fm02_father_name: '',
      fm02_mother_name: '',
      fm02_date_of_birth: '',
      fm02_gender: '',
      fm02_marital_status: '',
      fm02_nationality: 'Bangladesh',
      fm02_nid_number: payload.nidNumber.trim(),
      fm02_birth_reg_number: '',
    },
    fm03: {
      fm03_passport_number: payload.passportNumber.trim().toUpperCase(),
      fm03_passport_type: 'ORDINARY',
      fm03_issue_date: '',
      fm03_expiry_date: '',
      fm03_issuing_authority: '',
      fm03_place_of_issue: '',
      fm03_prior_schengen_serbia_travel: '',
      fm03_prior_travel_details: '',
    },
    fm04: {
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
  replacementSlotDocuments?: readonly string[];
  extraFields?: Readonly<Record<string, unknown>>;
}): Record<string, unknown> {
  // Authoritative FM08 / submit_evidence_response permits only F-0473 (text)
  // and F-0474 (one document UUID linked to this REQUEST_RESPONSE parent).
  // Never send workspace aliases or let extra fields override a user's response.
  const fields: Record<string, unknown> = {};
  const note = params.responseNote.trim();
  if (note.length > 2000) {
    throw new Error('Evidence response exceeds the canonical 2000-character limit.');
  }
  const supplied = params.extraFields ?? {};
  if (Object.keys(supplied).some((key) => key !== 'F-0473' && key !== 'F-0474')) {
    throw new Error('Unknown FM08 evidence field.');
  }
  if ('F-0473' in supplied && supplied['F-0473'] !== note) {
    throw new Error('Conflicting FM08 evidence response text.');
  }
  const documentIds = params.replacementSlotDocuments ?? [];
  if (documentIds.length > 1) {
    throw new Error('FM08 permits one request-scoped response document.');
  }
  if (documentIds.length && 'F-0474' in supplied && supplied['F-0474'] !== documentIds[0]) {
    throw new Error('Conflicting FM08 evidence response document.');
  }
  const documentId = documentIds[0] ?? supplied['F-0474'];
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
      fm03_issue_date: '',
      fm03_expiry_date: '',
      fm03_issuing_authority: '',
      fm03_place_of_issue: '',
      fm03_prior_schengen_serbia_travel: '',
      fm03_prior_travel_details: '',
    },
    fm04: {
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
export function normalizeCaseViewToApplicationInput(
  raw: unknown,
  fallback?: Partial<Pick<CitizenApplication, 'ownerAccountType' | 'ownerUserId' | 'submittedByCompanyId' | 'formData'>>
): unknown {
  if (!isPlainRecord(raw)) {
    return raw;
  }
  // Already a full CitizenApplication payload — let validateCitizenApplication inspect raw directly.
  if (
    typeof raw.applicationId === 'string' &&
    typeof raw.applicationCode === 'string' &&
    typeof raw.ownerAccountType === 'string' &&
    typeof raw.ownerUserId === 'string' &&
    isPlainRecord(raw.formData)
  ) {
    return raw;
  }

  // Canonical backend CaseView projection: requires caseId or applicationId and valid revision/version.
  const applicationId =
    typeof raw.applicationId === 'string'
      ? raw.applicationId
      : typeof raw.caseId === 'string'
        ? raw.caseId
        : undefined;
  const revision =
    typeof raw.revision === 'number'
      ? raw.revision
      : typeof raw.version === 'number'
        ? raw.version
        : undefined;

  if (!applicationId || revision === undefined) {
    return raw;
  }

  const nowIso = new Date().toISOString();
  const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : nowIso;
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : createdAt;
  const status = (typeof raw.status === 'string' ? raw.status : 'DRAFT') as ApplicationStatus;
  const paymentStatus = (
    typeof raw.paymentStatus === 'string' ? raw.paymentStatus : 'UNPAID'
  ) as PaymentStatus;
  const ownerAccountType =
    raw.ownerAccountType === 'INDIVIDUAL' || raw.ownerAccountType === 'COMPANY'
      ? raw.ownerAccountType
      : fallback?.ownerAccountType ?? (typeof raw.companyId === 'string' ? 'COMPANY' : 'INDIVIDUAL');
  const ownerUserId =
    typeof raw.ownerUserId === 'string'
      ? raw.ownerUserId
      : typeof raw.citizenAccountId === 'string'
        ? raw.citizenAccountId
        : typeof raw.citizenId === 'string'
          ? raw.citizenId
          : fallback?.ownerUserId ?? applicationId;

  const baseForm = createEmptyApplicationFormData();
  const mergedForm: ApplicationFormData = {
    fm02: {
      ...baseForm.fm02,
      ...(fallback?.formData?.fm02 ?? {}),
      ...(isPlainRecord(raw.formData) && isPlainRecord(raw.formData.fm02) ? raw.formData.fm02 : {}),
    },
    fm03: {
      ...baseForm.fm03,
      ...(fallback?.formData?.fm03 ?? {}),
      ...(isPlainRecord(raw.formData) && isPlainRecord(raw.formData.fm03) ? raw.formData.fm03 : {}),
    },
    fm04: {
      ...baseForm.fm04,
      ...(fallback?.formData?.fm04 ?? {}),
      ...(isPlainRecord(raw.formData) && isPlainRecord(raw.formData.fm04) ? raw.formData.fm04 : {}),
    },
    fm05: {
      ...baseForm.fm05,
      ...(fallback?.formData?.fm05 ?? {}),
      ...(isPlainRecord(raw.formData) && isPlainRecord(raw.formData.fm05) ? raw.formData.fm05 : {}),
    },
    fm07: {
      ...baseForm.fm07,
      ...(fallback?.formData?.fm07 ?? {}),
      ...(isPlainRecord(raw.formData) && isPlainRecord(raw.formData.fm07) ? raw.formData.fm07 : {}),
    },
  };

  // Merge flat canonical section fields map if backend CaseView returns `forms` or `fields`.
  if (isPlainRecord(raw.forms)) {
    for (const section of CANONICAL_DRAFT_FORM_SECTIONS) {
      const sectionData = raw.forms[section];
      if (isPlainRecord(sectionData)) {
        const lower = section.toLowerCase() as 'fm02' | 'fm03' | 'fm04' | 'fm05';
        Object.assign(mergedForm[lower], sectionData);
      }
    }
  }

  const submittedByCompanyId =
    typeof raw.submittedByCompanyId === 'string'
      ? raw.submittedByCompanyId
      : typeof raw.companyId === 'string'
        ? raw.companyId
        : fallback?.submittedByCompanyId;

  const citizenClaimStatus: ClaimStatus =
    raw.citizenClaimStatus === 'UNCLAIMED' ||
    raw.citizenClaimStatus === 'PENDING_VERIFICATION' ||
    raw.citizenClaimStatus === 'CLAIMED'
      ? raw.citizenClaimStatus
      : ownerAccountType === 'COMPANY'
        ? 'UNCLAIMED'
        : 'CLAIMED';

  return {
    ...raw,
    applicationId,
    applicationCode:
      typeof raw.applicationCode === 'string'
        ? raw.applicationCode
        : typeof raw.caseCode === 'string'
          ? raw.caseCode
          : typeof raw.referenceCode === 'string'
            ? raw.referenceCode
            : applicationId,
    revision,
    ownerAccountType,
    ownerUserId,
    ...(submittedByCompanyId ? { submittedByCompanyId } : {}),
    ...(typeof raw.citizenId === 'string' && !raw.citizenRosterId
      ? { citizenRosterId: raw.citizenId }
      : {}),
    citizenClaimStatus,
    status,
    paymentStatus,
    isLocked: typeof raw.isLocked === 'boolean' ? raw.isLocked : status !== 'DRAFT' && status !== 'REOPENED_FOR_CORRECTION',
    createdAt,
    updatedAt,
    formData: mergedForm,
    documents: Array.isArray(raw.documents) ? raw.documents : [],
    timeline: Array.isArray(raw.timeline) ? raw.timeline : [],
    evidenceRequests: Array.isArray(raw.evidenceRequests) ? raw.evidenceRequests : [],
    reports: Array.isArray(raw.reports) ? raw.reports : [],
    allowedActions: Array.isArray(raw.allowedActions) ? raw.allowedActions : [],
  };
}
