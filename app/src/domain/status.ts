import { daysBetween, parseDay } from './dates';
import type { Item, ItemStatus } from './types';

/** Section 7: a warning starts 3 days before a verified expiry date. */
export const WARNING_DAYS = 3;

/**
 * Status rules from the spec:
 * - removed items keep their removal status (consumed/discarded)
 * - no date -> 'no_date'
 * - expiry day or later -> 'needs_check' (never deleted automatically)
 * - within WARNING_DAYS -> 'expiring'
 */
export function computeStatus(item: Item, now: Date = new Date()): ItemStatus {
  if (item.removed) return item.removed;
  if (!item.expiryDate) return 'no_date';
  const left = daysBetween(now, parseDay(item.expiryDate));
  if (left <= 0) return 'needs_check';
  if (left <= WARNING_DAYS) return 'expiring';
  return 'fresh';
}

export function daysLeft(item: Item, now: Date = new Date()): number | undefined {
  return item.expiryDate ? daysBetween(now, parseDay(item.expiryDate)) : undefined;
}

/** A past 'use_by' date means the item must never be suggested for cooking (section 7). */
export function isSafeToSuggest(item: Item, now: Date = new Date()): boolean {
  if (item.removed) return false;
  if (item.dateType === 'use_by' && item.expiryDate) {
    return daysBetween(now, parseDay(item.expiryDate)) >= 0;
  }
  return true;
}

const ORDER: Record<ItemStatus, number> = {
  needs_check: 0, expiring: 1, fresh: 2, no_date: 3, consumed: 4, discarded: 5,
};

/** Dashboard "needs attention" list: expiring + needs_check, most urgent first. */
export function needsAttention(items: Item[], now: Date = new Date()): Item[] {
  return items
    .filter((i) => ['needs_check', 'expiring'].includes(computeStatus(i, now)))
    .sort((a, b) => {
      const s = ORDER[computeStatus(a, now)] - ORDER[computeStatus(b, now)];
      return s !== 0 ? s : (a.expiryDate ?? '').localeCompare(b.expiryDate ?? '');
    });
}
