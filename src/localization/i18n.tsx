import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import type { LanguageCode } from '../api/contracts/types';
import type { TranslationDictionary } from './en';
import i18n, {
  DICTIONARIES,
  getBcp47Locale,
  normalizeLanguageCode,
  persistLanguage,
  SUPPORTED_LANGUAGES,
  syncDocumentLanguageAttribute,
} from './i18next';

interface LocalizationContextValue {
  readonly language: LanguageCode;
  readonly bcp47Locale: 'en' | 'bn-BD' | 'sr-Cyrl-RS';
  readonly setLanguage: (lang: LanguageCode) => void;
  readonly toggleLanguage: () => void;
  readonly dict: TranslationDictionary;
  readonly t: (path: string) => string;
}

const LocalizationContext = createContext<LocalizationContextValue | null>(null);

function LocalizationBridge({ children }: { children: React.ReactNode }) {
  const { t: i18nT, i18n: i18nInstance } = useTranslation();
  const language = normalizeLanguageCode(i18nInstance.resolvedLanguage ?? i18nInstance.language);
  const bcp47Locale = getBcp47Locale(language);

  const setLanguage = useCallback(
    (nextLang: LanguageCode) => {
      const normalized = normalizeLanguageCode(nextLang);
      persistLanguage(normalized);
      syncDocumentLanguageAttribute(normalized);
      if (normalizeLanguageCode(i18nInstance.language) !== normalized) {
        void i18nInstance.changeLanguage(normalized);
      }
    },
    [i18nInstance]
  );

  const toggleLanguage = useCallback(() => {
    const idx = SUPPORTED_LANGUAGES.findIndex((item) => item.code === language);
    const next = SUPPORTED_LANGUAGES[(idx + 1) % SUPPORTED_LANGUAGES.length];
    setLanguage(next.code);
  }, [language, setLanguage]);

  useEffect(() => {
    syncDocumentLanguageAttribute(language);
  }, [language]);

  const dict = DICTIONARIES[language];

  const t = useCallback((path: string) => String(i18nT(path)), [i18nT]);

  const value = useMemo<LocalizationContextValue>(
    () => ({ language, bcp47Locale, setLanguage, toggleLanguage, dict, t }),
    [language, bcp47Locale, setLanguage, toggleLanguage, dict, t]
  );

  return <LocalizationContext.Provider value={value}>{children}</LocalizationContext.Provider>;
}

export function LocalizationProvider({ children }: { children: React.ReactNode }) {
  return (
    <I18nextProvider i18n={i18n}>
      <LocalizationBridge>{children}</LocalizationBridge>
    </I18nextProvider>
  );
}

export function useLocalization(): LocalizationContextValue {
  const ctx = useContext(LocalizationContext);
  if (!ctx) {
    throw new Error('useLocalization must be used within LocalizationProvider');
  }
  return ctx;
}
