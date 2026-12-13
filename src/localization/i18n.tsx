import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { LanguageCode } from '../api/contracts/types';
import { en, type TranslationDictionary } from './en';
import { bn } from './bn';

const LANG_PREF_KEY = 'owbd_ui_lang';

interface LocalizationContextValue {
  readonly language: LanguageCode;
  readonly setLanguage: (lang: LanguageCode) => void;
  readonly toggleLanguage: () => void;
  readonly dict: TranslationDictionary;
  readonly t: (path: string) => string;
}

const LocalizationContext = createContext<LocalizationContextValue | null>(null);

function resolveNestedKey(obj: unknown, path: string): string {
  const parts = path.split('.');
  let cursor: unknown = obj;
  for (const part of parts) {
    if (cursor && typeof cursor === 'object' && part in (cursor as Record<string, unknown>)) {
      cursor = (cursor as Record<string, unknown>)[part];
    } else {
      return path;
    }
  }
  return typeof cursor === 'string' ? cursor : path;
}

export function LocalizationProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_PREF_KEY);
      return saved === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem(LANG_PREF_KEY, lang);
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'en' ? 'bn' : 'en');
  }, [language, setLanguage]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const dict = language === 'bn' ? bn : en;

  const t = useCallback(
    (path: string) => resolveNestedKey(dict, path),
    [dict]
  );

  const value = useMemo<LocalizationContextValue>(
    () => ({ language, setLanguage, toggleLanguage, dict, t }),
    [language, setLanguage, toggleLanguage, dict, t]
  );

  return <LocalizationContext.Provider value={value}>{children}</LocalizationContext.Provider>;
}

export function useLocalization(): LocalizationContextValue {
  const ctx = useContext(LocalizationContext);
  if (!ctx) {
    throw new Error('useLocalization must be used within LocalizationProvider');
  }
  return ctx;
}
