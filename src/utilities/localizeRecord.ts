import type { LanguageCode } from '../api/contracts/types';

export interface LocalizedTextVariants {
  readonly en: string;
  readonly bn?: string | null;
  readonly sr?: string | null;
}

export interface LocalizedListVariants {
  readonly en: readonly string[];
  readonly bn?: readonly string[] | null;
  readonly sr?: readonly string[] | null;
}

/**
 * Selects an authoritative backend text field for the active UI language.
 * - `bn` uses Bangla when provided, else English.
 * - `sr` uses Serbian when the backend supplies an authoritative `sr` field;
 *   otherwise falls back honestly to the authoritative English record without
 *   fabricating synthetic government or legal translations.
 * - `en` uses English.
 */
export function selectLocalizedText(
  language: LanguageCode,
  variants: LocalizedTextVariants
): string {
  if (language === 'sr') {
    const sr = variants.sr?.trim();
    return sr ? sr : variants.en;
  }
  if (language === 'bn') {
    const bn = variants.bn?.trim();
    return bn ? bn : variants.en;
  }
  return variants.en;
}

/**
 * Selects a localized string array from backend records without fabricating
 * Serbian translations when the backend has not yet published `pointsSr`.
 */
export function selectLocalizedStringList(
  language: LanguageCode,
  variants: LocalizedListVariants
): readonly string[] {
  if (language === 'sr') {
    return variants.sr && variants.sr.length > 0 ? variants.sr : variants.en;
  }
  if (language === 'bn') {
    return variants.bn && variants.bn.length > 0 ? variants.bn : variants.en;
  }
  return variants.en;
}

/**
 * Selects the appropriate citizen proper name for display.
 * Proper names remain in Latin script (`fullNameEn`) for English and Serbian,
 * and use `fullNameBn` (falling back to `fullNameEn`) for Bangla.
 */
export function selectDisplayName(
  language: LanguageCode,
  fullNameEn: string,
  fullNameBn?: string | null
): string {
  if (language === 'bn' && fullNameBn?.trim()) {
    return fullNameBn.trim();
  }
  return fullNameEn;
}

/**
 * Returns true when the active UI is in Serbian and a backend record
 * currently lacks a Serbian translation (`sr`), allowing the UI to display
 * an honest source-language notice instead of silently pretending English
 * backend text is localized.
 */
export function isSerbianMissingBackendTranslation(
  language: LanguageCode,
  srValue?: string | readonly string[] | null
): boolean {
  if (language !== 'sr') {
    return false;
  }
  if (Array.isArray(srValue)) {
    return srValue.length === 0;
  }
  return typeof srValue !== 'string' || !srValue.trim();
}
