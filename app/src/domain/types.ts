export type DateType = 'use_by' | 'best_before';
export type DateSource = 'user' | 'estimated';
export type ActiveStatus = 'fresh' | 'expiring' | 'needs_check' | 'no_date';
export type RemovedStatus = 'consumed' | 'discarded';
export type ItemStatus = ActiveStatus | RemovedStatus;

export interface Item {
  id: string;
  name: string;
  quantity: number;
  unit?: string;
  price?: number;
  /** ISO date, YYYY-MM-DD */
  expiryDate?: string;
  dateType: DateType;
  dateSource: DateSource;
  /** Set only when the item leaves the inventory. */
  removed?: RemovedStatus;
  discardReason?: string;
  addedAt: string;
  removedAt?: string;
  receiptId?: string;
}
