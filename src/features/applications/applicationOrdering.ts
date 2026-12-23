import type { CitizenApplication } from '../../api/contracts/types';

export function getApplicationSubmittedTimestamp(row: Pick<CitizenApplication, 'submittedAt' | 'createdAt'>): string | undefined {
  return row.submittedAt || row.createdAt || undefined;
}

export function compareApplicationsBySubmittedDesc(
  a: Pick<CitizenApplication, 'applicationId' | 'submittedAt' | 'createdAt'>,
  b: Pick<CitizenApplication, 'applicationId' | 'submittedAt' | 'createdAt'>
): number {
  const aIso = getApplicationSubmittedTimestamp(a);
  const bIso = getApplicationSubmittedTimestamp(b);
  const aMs = aIso ? Date.parse(aIso) : Number.NaN;
  const bMs = bIso ? Date.parse(bIso) : Number.NaN;
  const aValid = Number.isFinite(aMs);
  const bValid = Number.isFinite(bMs);

  if (aValid && bValid && aMs !== bMs) return bMs - aMs;
  if (aValid && !bValid) return -1;
  if (!aValid && bValid) return 1;
  return b.applicationId.localeCompare(a.applicationId);
}
