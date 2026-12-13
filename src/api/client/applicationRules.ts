import type {
  AccountType,
  ApplicationStatus,
  AuthUserProfile,
  CitizenApplication,
  PaymentStatus,
} from '../contracts/types';

export function canAccountAccessApplication(
  user: Pick<AuthUserProfile, 'userId' | 'accountType' | 'companyId'>,
  application: Pick<CitizenApplication, 'ownerUserId' | 'ownerAccountType' | 'submittedByCompanyId'>
): boolean {
  if (user.accountType === 'INDIVIDUAL') {
    return application.ownerUserId === user.userId;
  }
  if (user.accountType === 'COMPANY') {
    return Boolean(user.companyId && application.submittedByCompanyId === user.companyId);
  }
  return false;
}

export function deriveAllowedActions(
  status: ApplicationStatus,
  paymentStatus: PaymentStatus,
  hasReleasedReport: boolean
): CitizenApplication['allowedActions'] {
  const actions: Array<CitizenApplication['allowedActions'][number]> = [];

  if (status === 'DRAFT') {
    actions.push('EDIT_DRAFT', 'CANCEL_DRAFT', 'SUBMIT_APPLICATION');
  }
  if (status === 'SUBMITTED_PENDING_PAYMENT' && paymentStatus !== 'PAID') {
    actions.push('INITIATE_PAYMENT');
  }
  if (paymentStatus === 'PAID') {
    actions.push('VIEW_RECEIPT');
  }
  if (status === 'EVIDENCE_REQUESTED') {
    actions.push('RESPOND_EVIDENCE');
  }
  if (status === 'REOPENED_FOR_CORRECTION') {
    actions.push('CORRECT_REOPENED');
  }
  if (hasReleasedReport) {
    actions.push('VIEW_REPORT');
  }
  return actions;
}

export function canInitiatePayment(
  status: ApplicationStatus,
  paymentStatus: PaymentStatus
): { allowed: boolean; reason?: 'DUPLICATE_PAYMENT' | 'STATE_TRANSITION_DENIED' } {
  if (paymentStatus === 'PAID') {
    return { allowed: false, reason: 'DUPLICATE_PAYMENT' };
  }
  if (status !== 'SUBMITTED_PENDING_PAYMENT') {
    return { allowed: false, reason: 'STATE_TRANSITION_DENIED' };
  }
  return { allowed: true };
}

export function checkRevisionConcurrency(expectedRevision: number, currentRevision: number): boolean {
  return expectedRevision === currentRevision;
}

export function isEditableStatus(status: ApplicationStatus): boolean {
  return status === 'DRAFT' || status === 'REOPENED_FOR_CORRECTION';
}

export function canCancelApplication(status: ApplicationStatus): boolean {
  return status === 'DRAFT';
}

export function isAuthorizedForOperation(
  accountType: AccountType | 'PUBLIC',
  allowed: readonly ('PUBLIC' | AccountType)[]
): boolean {
  return allowed.includes(accountType);
}
