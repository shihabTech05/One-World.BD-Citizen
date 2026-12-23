import type { LanguageCode } from '../../api/contracts/types';
import { toLocaleDigits } from '../../utilities/format';

export function clampPage(page: number, totalCount: number, rowsPerPage: number): number {
  if (!Number.isFinite(totalCount) || totalCount <= 0) return 0;
  if (!Number.isFinite(rowsPerPage) || rowsPerPage <= 0) return 0;
  const safeLimit = Math.floor(rowsPerPage);
  const maxPage = Math.max(0, Math.ceil(totalCount / safeLimit) - 1);
  if (!Number.isFinite(page) || page <= 0) return 0;
  return Math.min(Math.floor(page), maxPage);
}

export function slicePageRows<T>(rows: readonly T[], page: number, rowsPerPage: number): readonly T[] {
  if (rows.length === 0) return [];
  const safeLimit = Number.isFinite(rowsPerPage) && rowsPerPage > 0 ? Math.floor(rowsPerPage) : rows.length;
  const safePage = clampPage(page, rows.length, safeLimit);
  const start = safePage * safeLimit;
  return rows.slice(start, start + safeLimit);
}

export function formatPaginationRange({
  from,
  to,
  count,
  language,
  ofWord = 'of',
}: {
  from: number;
  to: number;
  count: number;
  language: LanguageCode;
  ofWord?: string;
}): string {
  if (count === 0) {
    const zero = toLocaleDigits(0, language);
    return `${zero}–${zero} ${ofWord} ${zero}`;
  }
  const fromStr = toLocaleDigits(Math.max(0, from), language);
  const toStr = toLocaleDigits(Math.max(0, to), language);
  if (count < 0) {
    return `${fromStr}–${toStr}+`;
  }
  const countStr = toLocaleDigits(count, language);
  return `${fromStr}–${toStr} ${ofWord} ${countStr}`;
}
