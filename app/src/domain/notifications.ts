import { addDays, parseDay } from './dates';
import { WARNING_DAYS } from './status';
import type { Item } from './types';

export type ReminderKind = 'warning' | 'expiry_day';

export interface PlannedReminder {
  itemId: string;
  kind: ReminderKind;
  fireAt: Date;
}

/** Notifications fire at 09:00 local time. */
export const NOTIFY_HOUR = 9;

/**
 * Plans the two reminders from section 7. In the MVP only dates the user
 * entered or confirmed get reminders; estimated dates are never treated as certain.
 * Reminders already in the past are skipped.
 */
export function planReminders(item: Item, now: Date = new Date()): PlannedReminder[] {
  if (item.removed || !item.expiryDate || item.dateSource !== 'user') return [];
  const expiry = parseDay(item.expiryDate);
  const at = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), NOTIFY_HOUR);
  const plan: PlannedReminder[] = [
    { itemId: item.id, kind: 'warning', fireAt: at(addDays(expiry, -WARNING_DAYS)) },
    { itemId: item.id, kind: 'expiry_day', fireAt: at(expiry) },
  ];
  return plan.filter((r) => r.fireAt.getTime() > now.getTime());
}
