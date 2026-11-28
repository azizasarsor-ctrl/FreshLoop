import { daysBetween, parseDay, toDay } from '@/domain/dates';
import { t } from '@/i18n';

/** 2026-12-03 -> 03/12/2026 */
export function displayDate(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Accepts d/m/yyyy, dd.mm.yy and similar. Returns an ISO day, or undefined when invalid. */
export function parseDisplayDate(s: string): string | undefined {
  const m = s.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
  if (!m) return undefined;
  const [, d, mo, y] = m;
  const year = y.length === 2 ? 2000 + Number(y) : Number(y);
  const date = new Date(year, Number(mo) - 1, Number(d));
  if (date.getMonth() !== Number(mo) - 1 || date.getDate() !== Number(d)) return undefined;
  return toDay(date);
}

export function relativeDays(iso?: string, now = new Date()): string {
  if (!iso) return t.noDate;
  const n = daysBetween(now, parseDay(iso));
  if (n === 0) return t.today;
  if (n === 1) return t.tomorrow;
  if (n > 1) return t.inDays(n);
  if (n === -1) return t.agoDay;
  return t.agoDays(-n);
}

export function formatQty(q: number, unit?: string): string {
  const n = Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return `${n} ${unit === 'kg' ? t.unit_kg : t.unit_unit}`;
}
