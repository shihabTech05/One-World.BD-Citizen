import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { LanguageCode } from '../api/contracts/types';
import { en, type TranslationDictionary } from './en';
import { bn } from './bn';
import { sr } from './sr';

export const LANG_PREF_KEY = 'owbd_ui_lang';

export const SUPPORTED_LANGUAGES: readonly {
  readonly code: LanguageCode;
  readonly bcp47: 'en' | 'bn-BD' | 'sr-Cyrl-RS';
  readonly nativeLabel: string;
  readonly shortCode: string;
}[] = [
  { code: 'en', bcp47: 'en', nativeLabel: 'English', shortCode: 'EN' },
  { code: 'bn', bcp47: 'bn-BD', nativeLabel: 'বাংলা', shortCode: 'বাংলা' },
  { code: 'sr', bcp47: 'sr-Cyrl-RS', nativeLabel: 'Српски', shortCode: 'СР' },
] as const;

export const DICTIONARIES: Readonly<Record<LanguageCode, TranslationDictionary>> = {
  en,
  bn,
  sr,
};

export function normalizeLanguageCode(raw: string | null | undefined): LanguageCode {
  if (!raw) return 'en';
  const lowered = raw.trim().toLowerCase();
  if (lowered === 'bn' || lowered.startsWith('bn-')) return 'bn';
  if (lowered === 'sr' || lowered.startsWith('sr-')) return 'sr';
  return 'en';
}

export function getBcp47Locale(language: LanguageCode): 'en' | 'bn-BD' | 'sr-Cyrl-RS' {
  switch (language) {
    case 'bn':
      return 'bn-BD';
    case 'sr':
      return 'sr-Cyrl-RS';
    default:
      return 'en';
  }
}

export function readStoredLanguage(): LanguageCode {
  if (typeof window === 'undefined') return 'en';
  try {
    return normalizeLanguageCode(window.localStorage.getItem(LANG_PREF_KEY));
  } catch {
    return 'en';
  }
}

export function persistLanguage(language: LanguageCode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_PREF_KEY, language);
  } catch {
    // Ignore storage restrictions in private browsing modes
  }
}

export function syncDocumentLanguageAttribute(language: LanguageCode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = getBcp47Locale(language);
}

const initialLanguage = readStoredLanguage();

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      bn: { translation: bn },
      sr: { translation: sr },
    },
    lng: initialLanguage,
    supportedLngs: ['en', 'bn', 'sr'],
    // Strictly disable silent fallback to English so missing keys in BN or SR are never masked silently
    fallbackLng: false,
    interpolation: {
      escapeValue: false,
    },
    returnNull: false,
    returnEmptyString: false,
  });
}

syncDocumentLanguageAttribute(initialLanguage);

export default i18n;
