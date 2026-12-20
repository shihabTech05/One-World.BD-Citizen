/**
 * Non-sensitive destination country selection helper.
 * Only Serbia (`RS`) is supported in this Citizen platform release.
 */
export const SUPPORTED_DESTINATION_CODES = ['RS'] as const;
export type SupportedDestinationCode = (typeof SUPPORTED_DESTINATION_CODES)[number];

export const DEFAULT_DESTINATION_COUNTRY: SupportedDestinationCode = 'RS';
const STORAGE_KEY = 'owbd_destination_country';

export function isSupportedDestinationCode(
  value: string | null | undefined
): value is SupportedDestinationCode {
  if (!value) return false;
  return (SUPPORTED_DESTINATION_CODES as readonly string[]).includes(value.trim().toUpperCase());
}

export function readSelectedDestinationCountry(): SupportedDestinationCode {
  if (typeof window === 'undefined') {
    return DEFAULT_DESTINATION_COUNTRY;
  }
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (isSupportedDestinationCode(raw)) {
      return raw.trim().toUpperCase() as SupportedDestinationCode;
    }
  } catch {
    // Storage may be restricted in sandboxed browsers
  }
  return DEFAULT_DESTINATION_COUNTRY;
}

export function persistSelectedDestinationCountry(code: string): SupportedDestinationCode {
  const safeCode: SupportedDestinationCode = isSupportedDestinationCode(code)
    ? (code.trim().toUpperCase() as SupportedDestinationCode)
    : DEFAULT_DESTINATION_COUNTRY;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, safeCode);
    } catch {
      // Non-fatal preference write failure
    }
  }
  return safeCode;
}

export function resolveDestinationCountry(
  urlParam: string | null | undefined
): SupportedDestinationCode {
  if (isSupportedDestinationCode(urlParam)) {
    return persistSelectedDestinationCountry(urlParam);
  }
  return readSelectedDestinationCountry();
}
