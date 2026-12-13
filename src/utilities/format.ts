import type { LanguageCode } from '../api/contracts/types';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export function toLocaleDigits(value: string | number, language: LanguageCode): string {
  const str = String(value);
  if (language !== 'bn') return str;
  return str.replace(/\d/g, (digit) => BENGALI_DIGITS[Number(digit)] ?? digit);
}

export function formatCurrencyBdt(amount: number, language: LanguageCode): string {
  const formatted = new Intl.NumberFormat('en-BD', {
    maximumFractionDigits: 0,
  }).format(amount);
  return language === 'bn' ? `৳ ${toLocaleDigits(formatted, 'bn')}` : `BDT ${formatted}`;
}

export function formatCurrencyEur(amount: number, language: LanguageCode): string {
  const formatted = new Intl.NumberFormat('en-IE', {
    maximumFractionDigits: 0,
  }).format(amount);
  return language === 'bn' ? `€ ${toLocaleDigits(formatted, 'bn')}` : `EUR ${formatted}`;
}

export function formatDateTime(isoString: string, language: LanguageCode, includeTime = false): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;

  const locale = language === 'bn' ? 'bn-BD' : 'en-GB';
  const options: Intl.DateTimeFormatOptions = includeTime
    ? { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: '2-digit' };

  return new Intl.DateTimeFormat(locale, options).format(date);
}

export function formatFileSize(bytes: number, language: LanguageCode): string {
  if (bytes < 1024) return `${toLocaleDigits(bytes, language)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${toLocaleDigits(kb.toFixed(1), language)} KB`;
  return `${toLocaleDigits((kb / 1024).toFixed(2), language)} MB`;
}

export function createIdempotencyKey(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}
