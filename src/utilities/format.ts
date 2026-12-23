import type { LanguageCode } from '../api/contracts/types';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export function getIntlLocale(language: LanguageCode): 'en-GB' | 'bn-BD' | 'sr-Cyrl-RS' {
  switch (language) {
    case 'bn':
      return 'bn-BD';
    case 'sr':
      return 'sr-Cyrl-RS';
    default:
      return 'en-GB';
  }
}

export function toLocaleDigits(value: string | number, language: LanguageCode): string {
  const str = String(value);
  if (language !== 'bn') return str;
  return str.replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

export function formatNumber(value: number, language: LanguageCode): string {
  const locale = getIntlLocale(language);
  const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
  return language === 'bn' ? toLocaleDigits(formatted, 'bn') : formatted;
}

export function formatCurrencyBdt(amount: number, language: LanguageCode): string {
  if (language === 'bn') {
    const formatted = new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 }).format(amount);
    return `৳ ${toLocaleDigits(formatted, 'bn')}`;
  }
  if (language === 'sr') {
    const formatted = new Intl.NumberFormat('sr-Cyrl-RS', { maximumFractionDigits: 0 }).format(amount);
    return `${formatted} BDT`;
  }
  const formatted = new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 }).format(amount);
  return `BDT ${formatted}`;
}

export function formatCurrencyEur(amount: number, language: LanguageCode): string {
  if (language === 'bn') {
    const formatted = new Intl.NumberFormat('en-IE', { maximumFractionDigits: 0 }).format(amount);
    return `€ ${toLocaleDigits(formatted, 'bn')}`;
  }
  if (language === 'sr') {
    const formatted = new Intl.NumberFormat('sr-Cyrl-RS', { maximumFractionDigits: 0 }).format(amount);
    return `${formatted} EUR`;
  }
  const formatted = new Intl.NumberFormat('en-IE', { maximumFractionDigits: 0 }).format(amount);
  return `EUR ${formatted}`;
}

export function formatCurrencyAmount(
  amount: number,
  currency: string,
  language: LanguageCode,
  decimalDigits = 2
): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return '—';
  const normalizedCurrency = (currency || '').trim().toUpperCase();
  if (!normalizedCurrency) return '—';
  if (normalizedCurrency === 'BDT' && decimalDigits === 0) {
    return formatCurrencyBdt(numeric, language);
  }
  const formatted = numeric.toLocaleString('en-US', {
    minimumFractionDigits: decimalDigits,
    maximumFractionDigits: decimalDigits,
  });
  const localizedDigits = language === 'bn' ? toLocaleDigits(formatted, 'bn') : formatted;
  if (normalizedCurrency === 'BDT' && language === 'bn') {
    return `৳ ${localizedDigits}`;
  }
  if (language === 'sr') {
    return `${localizedDigits} ${normalizedCurrency}`;
  }
  return `${normalizedCurrency} ${localizedDigits}`;
}

export function formatDateTime(isoString: string, language: LanguageCode, includeTime = false): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  const locale = getIntlLocale(language);
  const options: Intl.DateTimeFormatOptions = includeTime
    ? { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: '2-digit' };

  return new Intl.DateTimeFormat(locale, options).format(date);
}

export function formatFileSize(bytes: number, language: LanguageCode): string {
  if (bytes < 1024) return `${toLocaleDigits(bytes, language)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) {
    const val = new Intl.NumberFormat(getIntlLocale(language), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(kb);
    return `${toLocaleDigits(val, language)} KB`;
  }
  const mb = new Intl.NumberFormat(getIntlLocale(language), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(kb / 1024);
  return `${toLocaleDigits(mb, language)} MB`;
}

/** FINAL R3 requestKey is a UUID. Never encode business identifiers or timestamps in it. */
export function createIdempotencyKey(_prefix: string): string {
  return globalThis.crypto.randomUUID();
}
