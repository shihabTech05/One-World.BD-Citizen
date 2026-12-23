export type LanguageCode = 'en' | 'bn' | 'sr';

export type AccountType = 'INDIVIDUAL' | 'COMPANY';

export type ApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED_PENDING_PAYMENT'
  | 'PAID_PENDING_ACTIVATION'
  | 'PAID_PENDING_REVIEW'
  | 'BD_OFFICE_INTAKE'
  | 'EVIDENCE_REQUESTED'
  | 'REOPENED_FOR_CORRECTION'
  | 'SERBIA_OFFICE_PROCESSING'
  | 'READY_FOR_TRANSFER'
  | 'TRANSFERRED'
  | 'REPORT_RELEASED'
  | 'CANCELLED';

export type PaymentStatus =
  | 'UNPAID'
  | 'ORDER_CREATED'
  | 'PAID'
  | 'FAILED'
  | 'EXPIRED'
  | 'CANCELLED';

export type DocumentSlotCode =
  | 'DOC_PASSPORT_BIO'
  | 'DOC_NID'
  | 'DOC_PHOTO'
  | 'DOC_JOB_OFFER'
  | 'DOC_POLICE_CLEARANCE'
  | 'DOC_TRADE_CERT'
  | 'DOC_POA'
  | 'DOC_SUPPORTING';

export type DocumentUploadStatus =
  | 'MISSING'
  | 'UPLOADED'
  | 'VERIFIED'
  | 'REJECTED_RESUBMIT_REQUIRED';

export type ReportStatus = 'RELEASED' | 'SUPERSEDED' | 'WITHDRAWN' | 'REVOKED';

export type EvidenceRequestStatus = 'OPEN' | 'SUBMITTED' | 'RESOLVED';

export type ClaimStatus = 'UNCLAIMED' | 'PENDING_VERIFICATION' | 'CLAIMED';

export type CitizenPermission =
  | 'CITIZEN_PORTAL_ACCESS'
  | 'MANAGE_INDIVIDUAL_APPLICATIONS'
  | 'MANAGE_COMPANY_ROSTER'
  | 'SUBMIT_ROSTER_APPLICATIONS'
  | 'SIMULATE_PAYMENT'
  | 'VIEW_VERIFICATION_REPORTS'
  | 'RESPOND_EVIDENCE';

export interface CompanyAccessRecord {
  readonly companyId: string;
  readonly companyName?: string;
  readonly companyRegNumber?: string;
  readonly representativeTitle?: string;
  readonly role?: string;
  readonly status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED' | 'INACTIVE';
  readonly permissions?: readonly CitizenPermission[];
}

export type AccountAccessStatus =
  | 'ACTIVE'
  | 'PRE_ENROLLMENT'
  | 'PENDING_ACTIVATION'
  | 'SUSPENDED'
  | 'INACTIVE'
  | 'REVOKED'
  | 'LOCKED';

export type AccountAccessScope = 'ACTIVATED' | 'PRE_ENROLLMENT';

export interface SessionAccessProjection {
  readonly subjectId: string;
  readonly activeRoles: readonly string[];
  readonly allowedWorkspaces: readonly string[];
  readonly accountStatus?: AccountAccessStatus;
  readonly isActive?: boolean;
  readonly accountActivated?: boolean;
  readonly isPreEnrollment?: boolean;
  readonly accessScope?: AccountAccessScope;
  readonly allowedActions?: readonly string[];
  readonly sessionId?: string;
  readonly accountType?: AccountType;
  readonly permissions?: readonly CitizenPermission[];
  readonly companyId?: string;
  readonly companyName?: string;
  readonly companyRegNumber?: string;
  readonly representativeTitle?: string;
  readonly clientReference?: string;
  readonly companyAccess?: readonly CompanyAccessRecord[];
  /** Authoritative A85 preference attached to the managed session projection. */
  readonly preferredLanguage?: LanguageCode;
}

export interface AuthSession {
  readonly sessionId: string;
  /** Authoritative backend/JWT `session_id` claim when present; null when absent (never fabricated). */
  readonly managedSessionId?: string | null;
  /** Authoritative identity subject (`sub` / user id). */
  readonly subjectId?: string;
  /** Local monotonically generated client session generation identifier (distinct from managedSessionId). */
  readonly sessionGenerationId?: string;
  readonly accessToken: string;
  readonly refreshToken?: string;
  readonly expiresAt: string;
  readonly restoredFromCookie?: boolean;
  readonly authTransport?: 'MANAGED_SUPABASE' | 'REMOTE_GATEWAY' | 'DEV_SANDBOX';
  readonly authMode?: 'MANAGED_PASSWORD' | 'SIMULATION_CODE' | 'SIMULATION_PASSWORD';
  readonly accountContext?: AccountType;
  readonly activeCaseId?: string;
  readonly user: AuthUserProfile;
}

export interface AuthUserProfile {
  readonly userId: string;
  readonly clientReference?: string;
  readonly accountType: AccountType;
  readonly accountStatus?: AccountAccessStatus;
  readonly accessScope?: AccountAccessScope;
  readonly allowedActions?: readonly string[];
  readonly fullNameEn: string;
  readonly fullNameBn: string;
  readonly email: string;
  readonly phone: string;
  readonly emailVerified: boolean;
  readonly phoneVerified: boolean;
  readonly accountActivated: boolean;
  readonly preferredLanguage: LanguageCode;
  readonly permissions?: readonly CitizenPermission[];
  readonly companyId?: string;
  readonly companyName?: string;
  readonly companyRegNumber?: string;
  readonly representativeTitle?: string;
}

/** Authoritative A85/A20 AccountView. Not a replacement for managed Auth identity. */
export interface HostedAccountPreferences {
  readonly accountId: string;
  readonly revision: number;
  readonly status: 'ACTIVE' | 'PENDING_ACTIVATION';
  readonly clientRef?: string;
  readonly preferredLanguage: 'EN' | 'BN';
  readonly allowedActions: readonly string[];
}

export interface AuthLoginPayload {
  readonly identifier: string;
  readonly email?: string;
  readonly password: string;
}

export interface AuthSimulationCodeLoginPayload {
  readonly loginCode: string;
}

/** Rev04 candidate v50 / backend v27 managed session payload returned by set-password & login. */
export interface SimulationManagedSessionPayload {
  readonly access_token: string;
  readonly refresh_token: string;
  readonly token_type?: string;
  readonly expires_in?: number;
  readonly expires_at?: number | string;
  readonly session_id?: string;
  readonly user?: Readonly<Record<string, unknown>>;
}

export interface SimulationFirstTimeRequest {
  readonly phone: string;
  readonly code: string;
}

export type SimulationFirstTimeResponse =
  | {
      readonly next: 'CREATE_PASSWORD';
      readonly setupToken: string;
      readonly expiresAt?: string;
      readonly expiresInSeconds?: number;
      readonly caseId?: string;
    }
  | {
      readonly next: 'LOGIN';
    };

export interface SimulationSetPasswordRequest {
  readonly setupToken: string;
  readonly password: string;
  readonly confirmPassword: string;
}

export interface SimulationSetPasswordResponse {
  readonly next: 'PROFILE';
  readonly session: SimulationManagedSessionPayload;
  readonly caseId?: string;
}

export interface SimulationLoginRequest {
  readonly phone: string;
  readonly password: string;
}

export interface SimulationLoginResponse {
  readonly next?: 'PROFILE' | 'PORTAL';
  readonly session: SimulationManagedSessionPayload;
  readonly caseId?: string;
}

export type SimulationForgotPasswordRequest = Record<string, never>;

export interface SimulationForgotPasswordResponse {
  readonly available: false;
  readonly code?: string;
  readonly message?: string;
}

export interface SimulationProfileDocument {
  readonly fileId: string;
  readonly fieldId: string;
  readonly reference: string;
  readonly result: string;
  readonly version: number;
  readonly simulatedReference: boolean;
}

export interface SimulationCaseProfileProjection {
  readonly clientRef: string;
  readonly caseId: string;
  readonly applicationVersionId: string;
  readonly reference: string;
  readonly personal: Readonly<Record<string, unknown>>;
  readonly submittingCompany?: Readonly<Record<string, unknown>> | string;
  readonly declaredEmployer?: Readonly<Record<string, unknown>> | string;
  readonly documents: readonly SimulationProfileDocument[];
  readonly status: string;
  readonly officeStage: string;
  readonly allowedActions: readonly string[];
}

export interface AuthRecoveryRequestResponse {
  readonly accepted: boolean;
  readonly recoveryToken: string;
  readonly expiresAt: string;
  readonly cooldownSeconds: number;
  readonly devRecoveryOtpHint?: string;
}

export interface AuthRecoveryConfirmResponse {
  readonly recovered: boolean;
}

export interface AuthResendVerificationResponse {
  readonly sent: boolean;
  readonly cooldownSeconds: number;
  readonly devOtpHint?: string;
}

export interface AuthClaimRecoveryRequest {
  readonly clientReference: string;
  readonly passportNumber?: string;
}

export interface AuthClaimRecoveryResponse {
  readonly accepted: boolean;
  readonly cooldownSeconds?: number;
}

/**
 * Fallback constants used ONLY in local dev-sandbox when live GET /help NOTICE items are not queried.
 * Remote production flows MUST resolve authoritative published versions from GET /help NOTICE items.
 */
export const CONSENT_NOTICE_VERSION = 'v1.0-2026';
export const AUTHORITY_NOTICE_VERSION = 'v1.0-2026';

export interface PublishedNoticeDescriptor {
  readonly contentId: string;
  readonly title: string;
  readonly category: string;
  readonly status: string;
  readonly locale: string;
  readonly version: number | string;
  readonly revision?: number;
  readonly versionToken: string;
  readonly publishedAt?: string;
}

export interface ClaimActivationResult {
  readonly accountView?: HostedAccountPreferences;
  readonly session?: AuthSession;
  readonly claimedApplicationId?: string;
  readonly refreshedFromManagedSession?: boolean;
}

export interface EvidenceRequestResponseView {
  readonly requestId: string;
  readonly applicationId: string;
  readonly status: EvidenceRequestStatus;
  readonly version: number;
  readonly respondedAt?: string;
  readonly applicantResponseNote?: string;
  readonly updatedCase?: CitizenApplication;
}

export type DraftFormSectionId = 'FM02' | 'FM03' | 'FM04' | 'FM05';

export type ContactRoutePreference = 'EMAIL' | 'PHONE';

export interface CompanyRosterCitizen {
  readonly citizenId: string;
  readonly companyId: string;
  readonly fullNameEn: string;
  readonly fullNameBn: string;
  readonly passportNumber: string;
  readonly passportMasked?: string;
  readonly nidNumber: string;
  readonly nidMasked?: string;
  readonly phone: string;
  readonly email: string;
  readonly tradeCategory: string;
  readonly claimStatus: ClaimStatus;
  readonly claimCode?: string;
  readonly activeApplicationCount: number;
  readonly addedAt: string;
  readonly revision?: number;
  readonly authorityConfirmed?: boolean;
  readonly authorityNoticeVersion?: string;
  readonly clientRef?: string;
  readonly status?: string;
}

export interface CompanyCitizensListQuery {
  readonly search?: string;
  readonly status?: string;
  readonly sort?: string;
  readonly limit?: number;
  readonly cursor?: string;
  readonly locale?: LanguageCode;
}

export interface CompanyCitizenPage {
  readonly items: readonly CompanyRosterCitizen[];
  readonly total?: number;
  readonly nextCursor?: string;
}

export interface CompanyCaseRow {
  readonly applicationId: string;
  readonly applicationCode: string;
  readonly status: ApplicationStatus;
  readonly paymentStatus?: PaymentStatus;
  readonly revision: number;
  readonly updatedAt?: string;
  readonly createdAt?: string;
  readonly isLocked?: boolean;
}

export interface CompanyCasePage {
  readonly items: readonly CompanyCaseRow[];
  readonly total?: number;
  readonly nextCursor?: string;
}

export interface CompanyCitizenDetailResponse {
  readonly citizen: CompanyRosterCitizen;
  readonly cases: CompanyCasePage;
}

export interface CompanyCitizenCreateResponse {
  readonly citizen: CompanyRosterCitizen;
  readonly case?: CitizenApplication;
}

export interface CompanyRosterCitizenCreatePayload {
  readonly fullNameEn: string;
  readonly fullNameBn: string;
  readonly passportNumber: string;
  readonly nidNumber: string;
  readonly phone: string;
  readonly email: string;
  readonly tradeCategory: string;
  readonly authorityConfirmed?: boolean;
  readonly authorityNoticeVersion?: string;
  readonly expectedVersion?: number;
}

export interface CompanyRosterCitizenUpdatePayload {
  readonly fullNameEn: string;
  readonly fullNameBn: string;
  readonly passportNumber: string;
  readonly nidNumber: string;
  readonly phone: string;
  readonly email: string;
  readonly tradeCategory: string;
}

export interface EvidenceResponseDocumentReference {
  readonly fileId: string;
  readonly fieldId: 'F-0474';
  readonly parentType: 'REQUEST_RESPONSE';
  readonly parentId: string;
  readonly parentVersion: number;
}

export interface EvidenceResponseOptions {
  readonly baseUrlOverride?: string;
  /** A05 FileView scope returned by uploadEvidenceResponseDocument for this exact request. */
  readonly responseDocument?: EvidenceResponseDocumentReference;
}

export interface FM02PersonalInfo {
  /** Canonical FM03 fields; legacy aliases remain local-only during migration. */
  fm03_given_names?: string;
  fm03_surname?: string;
  fm03_birth_surname?: string;
  fm03_birth_place?: string;
  fm03_birth_country_code?: string;
  fm03_birth_nationality_code?: string;
  fm03_current_nationalities?: string[];
  fm02_full_name_en: string;
  fm02_full_name_bn: string;
  fm02_father_name: string;
  fm02_mother_name: string;
  fm02_date_of_birth: string;
  fm02_gender: 'MALE' | 'FEMALE' | 'OTHER' | '';
  fm02_marital_status: 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED' | '';
  fm02_nationality: string;
  fm02_nid_number: string;
  fm02_birth_reg_number: string;
}

export interface FM03PassportInfo {
  fm03_passport_number: string;
  fm03_passport_type: 'ORDINARY' | 'DIPLOMATIC' | 'SERVICE' | 'OTHER' | '';
  fm03_other_passport_type?: string;
  fm03_issuing_country_code?: string;
  fm03_issue_date: string;
  fm03_expiry_date: string;
  fm03_issuing_authority: string;
  fm03_place_of_issue: string;
  fm03_prior_schengen_serbia_travel: 'YES' | 'NO' | '';
  fm03_prior_travel_details: string;
}

export interface FM04ContactAddressInfo {
  /** Canonical FM03 contact/address values. */
  fm03_contact_route?: ContactRoutePreference | '';
  fm03_address_country_code?: string;
  fm04_mobile_number: string;
  fm04_alt_mobile: string;
  fm04_email: string;
  fm04_emergency_contact_name: string;
  fm04_emergency_contact_phone: string;
  fm04_present_division: string;
  fm04_present_district: string;
  fm04_present_upazila: string;
  fm04_present_address_line: string;
  fm04_present_postal_code: string;
  fm04_same_as_present: boolean;
  fm04_permanent_division: string;
  fm04_permanent_district: string;
  fm04_permanent_upazila: string;
  fm04_permanent_address_line: string;
  fm04_permanent_postal_code: string;
}

export interface FM05EmploymentInfo {
  /** Canonical FM04 employer/employment values. */
  fm04_employer_registration_no?: string;
  fm04_employer_tax_id?: string;
  fm04_employer_registered_address?: string;
  fm04_employer_contact_name?: string;
  fm04_employer_contact_phone?: string;
  fm04_employer_contact_email?: string;
  fm04_salary_currency?: string;
  /** Canonical FM05 application comment. */
  fm05_application_comments?: string;
  fm05_education_level: 'SECONDARY' | 'HIGHER_SECONDARY' | 'DIPLOMA' | 'BACHELORS' | 'MASTERS' | 'VOCATIONAL' | '';
  fm05_primary_trade: string;
  fm05_experience_years: string;
  fm05_current_occupation: string;
  fm05_serbia_employer_name: string;
  fm05_serbia_employer_city: string;
  fm05_job_title_serbia: string;
  fm05_contract_reference: string;
  fm05_expected_monthly_salary_eur: string;
}

export interface FM07DeclarationInfo {
  fm07_accuracy_confirmed: boolean;
  fm07_terms_accepted: boolean;
  fm07_privacy_acknowledged: boolean;
}

export interface ApplicationFormData {
  fm02: FM02PersonalInfo;
  fm03: FM03PassportInfo;
  fm04: FM04ContactAddressInfo;
  fm05: FM05EmploymentInfo;
  fm07: FM07DeclarationInfo;
  /** Baseline canonical values read from CaseView, used only to serialize explicit clears. */
  canonicalDraftFields?: Partial<Record<DraftFormSectionId, Readonly<Record<string, unknown>>>>;
}

export interface ApplicationDocument {
  readonly documentId: string;
  readonly slotCode: DocumentSlotCode;
  readonly fieldId?: string;
  readonly linkId?: string;
  readonly sha256?: string;
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly status: DocumentUploadStatus;
  readonly uploadedAt?: string;
  readonly version: number;
  readonly rejectionReason?: string;
  readonly previewSummary?: string;
}

export interface DocumentSlotDefinition {
  readonly slotCode: DocumentSlotCode;
  readonly required: boolean;
  readonly acceptedMimeTypes: readonly string[];
  readonly maxSizeMb: number;
}

export interface ApplicationTimelineEvent {
  readonly eventId: string;
  readonly timestamp: string;
  readonly office: 'CITIZEN_PORTAL' | 'BD_OFFICE' | 'SERBIA_OFFICE' | 'PAYMENT_SYSTEM';
  readonly titleEn: string;
  readonly titleBn: string;
  readonly titleSr?: string;
  readonly descriptionEn: string;
  readonly descriptionBn: string;
  readonly descriptionSr?: string;
  readonly statusAfter: ApplicationStatus | string;
}

export interface EvidenceRequestItem {
  readonly requestId: string;
  readonly applicationId: string;
  readonly createdAt: string;
  readonly dueDate?: string;
  readonly office: 'BD_OFFICE' | 'SERBIA_OFFICE';
  readonly status: EvidenceRequestStatus;
  readonly reasonEn: string;
  readonly reasonBn: string;
  readonly reasonSr?: string;
  readonly requiredSlots: readonly DocumentSlotCode[];
  readonly allowReopenedCorrection: boolean;
  readonly responseDocumentRequired?: boolean;
  readonly version?: number;
  readonly revision?: number;
  readonly applicantResponseNote?: string;
  readonly respondedAt?: string;
}

/** A14 is an issued simulated receipt, not an order. */
export interface PaymentReceipt {
  readonly receiptId: string;
  readonly receiptRef: string;
  readonly caseId: string;
  readonly caseRef: string;
  readonly issuedAt: string;
  readonly subtotal: number;
  readonly tax: number;
  readonly total: number;
  readonly currency: string;
  readonly status?: PaymentStatus;
  readonly isSimulated: true;
  readonly channel?: string;
  readonly method?: string;
  readonly transactionRef?: string;
  readonly downloadAllowed?: boolean;
}

export interface PaymentOrder {
  readonly paymentId: string;
  readonly orderReference: string;
  readonly applicationId: string;
  readonly amountBdt: number;
  readonly serviceFeeBdt: number;
  readonly verificationFeeBdt: number;
  readonly taxBdt?: number;
  readonly currency: 'BDT';
  readonly status: PaymentStatus;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly paidAt?: string;
  readonly receiptNumber?: string;
  readonly simulationNote?: string;
  readonly paymentChannel?: string;
  readonly paymentMethod?: string;
  readonly attemptId?: string;
}

/** A09: Authoritative payment order creation payload options. */
export interface PaymentOrderCreateOptions {
  readonly channel?: string;
  readonly method?: string;
}

/** A10/A11: Authoritative simulated payment execution options. */
export interface SimulatedPaymentOptions {
  readonly channel?: string;
  readonly methodGroup?: string;
  readonly selectedMethod?: string;
  readonly attemptId?: string;
}

/** A12: Authoritative payment order settlement status returned by GET /orders/:orderId/status. */
export interface PaymentOrderStatusSnapshot {
  readonly orderId: string;
  readonly status: PaymentStatus;
  readonly attemptId?: string;
  readonly receiptNumber?: string;
  readonly updatedAt?: string;
}

export interface DocumentUploadPayload {
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly file?: Blob;
  readonly sha256?: string;
}

/** A04: Authoritative upload staging descriptor returned by POST /uploads/stage. */
export interface UploadStageDescriptor {
  readonly stageId: string;
  readonly applicationId: string;
  readonly slotCode: DocumentSlotCode;
  readonly uploadUrl: string;
  readonly expiresAt: string;
  readonly maxBytes: number;
  readonly expectedSha256: string;
  readonly mimeType: string;
  readonly requiredHeaders: Readonly<Record<string, string>>;
}

/** A04 UploadStage for a canonical parent and FieldMap field. */
export interface RequestResponseUploadStageDescriptor {
  readonly stageId: string;
  readonly uploadUrl: string;
  readonly expiresAt: string;
  readonly maxBytes: number;
  readonly requiredHeaders: Readonly<{ contentType: string }>;
}

/** A05 response attached to one exact parent scope. */
export interface FileView {
  readonly fileId: string;
  readonly linkId: string;
  readonly fieldId: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly status: string;
  readonly version: number;
  readonly allowedActions: readonly string[];
}

export interface UploadAttachmentView extends FileView {
  readonly parentVersion: number;
}

export type RequestResponseUploadAttachment =
  Omit<UploadAttachmentView, 'fieldId'> & EvidenceResponseDocumentReference;

/** Step 2: Receipt confirmed after uploading verified binary bytes to the staged upload URL. */
export interface UploadBytesReceipt {
  readonly stageId: string;
  readonly bytesReceived: number;
  readonly sha256: string;
  readonly etag?: string;
}

/** A50: Authoritative scoped file-grant descriptor returned by POST /files/:fileId/grant. */
export interface FileGrantDescriptor {
  readonly grantToken: string;
  readonly fileId: string;
  readonly applicationId: string;
  readonly slotCode?: DocumentSlotCode;
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly expiresAt: string;
  readonly downloadAllowed: boolean;
  readonly fetchUrl: string;
}

export interface AuthorizedDocumentPreview {
  readonly documentId: string;
  readonly applicationId: string;
  readonly slotCode: DocumentSlotCode;
  readonly fileName: string;
  readonly mimeType: string;
  readonly fileSizeBytes: number;
  readonly version: number;
  readonly status: DocumentUploadStatus;
  readonly uploadedAt?: string;
  readonly previewSummary: string;
  readonly grantExpiresAt: string;
  readonly grantToken?: string;
  readonly downloadAllowed?: boolean;
  readonly byteLength?: number;
  readonly previewUrl?: string;
}

export interface AuthorizedReportDownload {
  readonly report: VerificationReport;
  readonly grantExpiresAt: string;
  readonly contentText: string;
  readonly downloadUrl?: string;
  readonly mimeType?: string;
  readonly fileName?: string;
}

/** A80: Authoritative released verification report projection returned by GET /cases/:applicationId/released-report. */
export interface ReleasedReportProjection {
  readonly reportId: string;
  readonly applicationId: string;
  readonly reportReference: string;
  readonly version: number;
  readonly status: ReportStatus;
  readonly releasedAt: string;
  readonly outcome?: string;
  readonly withdrawn: boolean;
  readonly withdrawalReason?: string;
  readonly contentHash?: string;
  readonly fileId?: string;
  readonly explanationEn?: string;
  readonly explanationBn?: string;
  readonly explanationSr?: string;
}

export interface VerificationReport {
  readonly reportId: string;
  readonly applicationId: string;
  readonly applicationCode: string;
  readonly applicantNameEn: string;
  readonly applicantNameBn: string;
  readonly version: number;
  readonly status: ReportStatus;
  readonly issuedAt: string;
  readonly officeOrigin: 'BD_OFFICE' | 'SERBIA_OFFICE';
  readonly verificationSummaryEn: string;
  readonly verificationSummaryBn: string;
  readonly verificationSummarySr?: string;
  readonly findings: readonly {
    readonly checkNameEn: string;
    readonly checkNameBn: string;
    readonly checkNameSr?: string;
    readonly outcome: 'CONFIRMED' | 'NOTED' | 'PENDING';
    readonly detailEn: string;
    readonly detailBn: string;
    readonly detailSr?: string;
  }[];
  readonly withdrawalNoticeEn?: string;
  readonly withdrawalNoticeBn?: string;
  readonly withdrawalNoticeSr?: string;
  readonly downloadToken: string;
  readonly fileId?: string;
}

export interface CitizenApplication {
  readonly applicationId: string;
  readonly applicationCode: string;
  readonly applicationVersionId?: string;
  readonly revision: number;
  /** Present only when the authoritative CaseView provides these facts. */
  readonly ownerAccountType?: AccountType;
  readonly ownerUserId?: string;
  readonly submittedByCompanyId?: string;
  readonly submittedByCompanyName?: string;
  readonly citizenRosterId?: string;
  readonly citizenClaimStatus?: ClaimStatus;
  readonly status: ApplicationStatus;
  readonly paymentStatus?: PaymentStatus;
  readonly isLocked?: boolean;
  readonly createdAt?: string;
  readonly updatedAt?: string;
  readonly submittedAt?: string;
  /** Office intake exposes only the client tracking projection. */
  readonly trackingOnly?: boolean;
  /** Marks projections where the API does not include timeline/request/report collections. */
  readonly projectionPartial?: boolean;
  readonly formData: ApplicationFormData;
  readonly documents: readonly ApplicationDocument[];
  readonly timeline: readonly ApplicationTimelineEvent[];
  readonly evidenceRequests: readonly EvidenceRequestItem[];
  readonly payment?: PaymentOrder;
  readonly reports: readonly VerificationReport[];
  readonly allowedActions: readonly (
    | 'EDIT_DRAFT'
    | 'CANCEL_DRAFT'
    | 'SUBMIT_APPLICATION'
    | 'INITIATE_PAYMENT'
    | 'VIEW_RECEIPT'
    | 'RESPOND_EVIDENCE'
    | 'CORRECT_REOPENED'
    | 'VIEW_REPORT'
  )[];
}

export interface NotificationItem {
  readonly notificationId: string;
  readonly userId: string;
  readonly createdAt: string;
  readonly category: 'APPLICATION' | 'PAYMENT' | 'EVIDENCE' | 'REPORT' | 'ACCOUNT';
  readonly titleEn: string;
  readonly titleBn: string;
  readonly titleSr?: string;
  readonly bodyEn: string;
  readonly bodyBn: string;
  readonly bodySr?: string;
  readonly read: boolean;
  readonly actionPath?: string;
  readonly relatedApplicationId?: string;
}

/** Actual localized notice projection used by the portal (no fabricated translation or case ID). */
export interface PortalNotification {
  readonly notificationId: string;
  readonly createdAt: string;
  readonly read: boolean;
  readonly title: string;
  readonly body: string;
  readonly englishFallback: boolean;
  readonly actionPath?: string;
}

export interface DashboardSummary {
  readonly totalApplications: number;
  readonly activeCount: number;
  readonly draftCount: number;
  readonly pendingPaymentCount: number;
  readonly evidenceRequiredCount: number;
  readonly releasedReportCount: number;
  readonly rosterCitizenCount?: number;
  readonly claimedCitizenCount?: number;
}

export interface ReferenceGeoDivision {
  readonly code: string;
  readonly nameEn: string;
  readonly nameBn: string;
  readonly nameSr?: string;
}

export interface ReferenceGeoDistrict {
  readonly code: string;
  readonly divisionCode: string;
  readonly nameEn: string;
  readonly nameBn: string;
  readonly nameSr?: string;
}

export interface ReferenceGeoUpazila {
  readonly code: string;
  readonly districtCode: string;
  readonly nameEn: string;
  readonly nameBn: string;
  readonly nameSr?: string;
}

export interface ApplicationListQuery {
  readonly locale?: LanguageCode;
  readonly status?: ApplicationStatus;
  readonly search?: string;
  readonly limit?: number;
}

export interface ReferenceOption {
  readonly code: string;
  readonly labelEn: string;
  readonly labelBn: string;
  readonly labelSr?: string;
  readonly parentCode?: string;
}

export type ReferenceSetKind =
  | 'divisions'
  | 'districts'
  | 'upazilas'
  | 'nationalities'
  | 'trades'
  | 'serbiaCities'
  | 'documentSlots'
  | 'paymentChannels'
  | 'paymentMethods';

export interface ReferenceSetQuery {
  readonly set: ReferenceSetKind;
  readonly parentId?: string;
  readonly locale?: LanguageCode;
}

export interface ReferenceSetResponse {
  readonly set: ReferenceSetKind;
  readonly parentId?: string;
  readonly locale: LanguageCode;
  readonly items: readonly ReferenceOption[];
}

export interface ReferenceDataset {
  readonly divisions: readonly ReferenceGeoDivision[];
  readonly districts: readonly ReferenceGeoDistrict[];
  readonly upazilas: readonly ReferenceGeoUpazila[];
  readonly nationalities?: readonly ReferenceOption[];
  readonly salaryCurrencies?: readonly ReferenceOption[];
  readonly trades: readonly ReferenceOption[];
  readonly serbiaCities: readonly ReferenceOption[];
  readonly documentSlots: readonly DocumentSlotDefinition[];
}

export interface PublishedWellbeingArticle {
  readonly articleId: string;
  readonly category: 'PRE_DEPARTURE' | 'WORKPLACE_RIGHTS' | 'EMERGENCY_CONTACTS' | 'DOCUMENT_SAFETY';
  readonly updatedAt: string;
  readonly titleEn: string;
  readonly titleBn: string;
  readonly titleSr?: string;
  readonly summaryEn: string;
  readonly summaryBn: string;
  readonly summarySr?: string;
  readonly pointsEn: readonly string[];
  readonly pointsBn: readonly string[];
  readonly pointsSr?: readonly string[];
}

export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'UNAUTHENTICATED'
  | 'SESSION_EXPIRED'
  | 'SESSION_REVOKED'
  | 'CONTACT_VERIFICATION_REQUIRED'
  | 'RECOVERY_INVALID_OR_EXPIRED'
  | 'RECOVERY_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'RATE_LIMIT'
  | 'PASSWORD_MISMATCH'
  | 'PASSWORD_POLICY'
  | 'SETUP_BUSY'
  | 'TEMPORARILY_UNAVAILABLE'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT_REVISION'
  | 'DUPLICATE_PAYMENT'
  | 'DUPLICATE_APPLICATION'
  | 'VALIDATION_ERROR'
  | 'STATE_TRANSITION_DENIED'
  | 'UNAVAILABLE'
  | 'UNEXPECTED_RESPONSE'
  | 'BACKEND_UNCONFIGURED'
  | 'NETWORK_ERROR';

export interface ApiErrorShape {
  readonly code: ApiErrorCode;
  readonly message: string;
  readonly operationId: string;
  readonly statusCode: number;
  readonly fieldErrors?: Record<string, string>;
  readonly requestId?: string;
  readonly contractVersion?: string;
  readonly serverTime?: string;
  readonly retryAfterSeconds?: number;
  readonly retryable?: boolean;
}
