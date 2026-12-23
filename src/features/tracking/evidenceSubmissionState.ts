import type { EvidenceRequestItem } from '../../api/contracts/types';

export interface EvidenceRetryState {
  readonly signature: string;
  readonly key: string;
}

export function buildEvidenceRetrySignature(input: {
  readonly applicationId: string;
  readonly requestId: string;
  readonly expectedVersion: number;
  readonly attachmentFileId?: string | null;
  readonly responseNote: string;
}): string {
  return JSON.stringify([
    input.applicationId.trim(),
    input.requestId.trim(),
    input.expectedVersion,
    input.attachmentFileId?.trim() ?? '',
    input.responseNote.trim(),
  ]);
}

export function resolveStableEvidenceIdempotencyKey(
  current: EvidenceRetryState | null,
  signature: string,
  generateKey: () => string
): EvidenceRetryState {
  if (current && current.signature === signature && current.key.trim().length > 0) {
    return current;
  }
  return { signature, key: generateKey() };
}

export type PinnedRequestResolution =
  | { readonly status: 'MATCHED'; readonly request: EvidenceRequestItem }
  | { readonly status: 'MISSING_OR_CLOSED' }
  | { readonly status: 'VERSION_CHANGED'; readonly request: EvidenceRequestItem };

/**
 * Ensures an in-progress evidence note or uploaded attachment stays strictly bound
 * to the request the user opened, even if a background refetch reorders requests.
 */
export function resolvePinnedOpenRequest(
  requests: readonly EvidenceRequestItem[],
  pinnedRequestId: string | null,
  pinnedVersion: number | null
): PinnedRequestResolution {
  if (!pinnedRequestId) {
    const firstOpen = requests.find((item) => item.status === 'OPEN');
    return firstOpen
      ? { status: 'MATCHED', request: firstOpen }
      : { status: 'MISSING_OR_CLOSED' };
  }

  const matched = requests.find((item) => item.requestId === pinnedRequestId);
  if (!matched || matched.status !== 'OPEN') {
    return { status: 'MISSING_OR_CLOSED' };
  }

  const currentVersion = matched.version ?? matched.revision;
  if (
    pinnedVersion !== null &&
    Number.isSafeInteger(currentVersion) &&
    currentVersion !== pinnedVersion
  ) {
    return { status: 'VERSION_CHANGED', request: matched };
  }

  return { status: 'MATCHED', request: matched };
}
