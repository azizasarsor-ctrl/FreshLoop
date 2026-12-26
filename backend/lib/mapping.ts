/**
 * Mapping between the app's Item model (app/src/domain/types.ts) and the food_items table.
 *
 *   dateSource 'user'      <-> expiry_source 'manual' (or 'printed', both read back as 'user')
 *   dateSource 'estimated' <-> expiry_source 'ai_estimated'
 *   removed 'consumed'     <-> status 'used'
 *   removed 'discarded'    <-> status 'wasted'
 */
export type DateType = 'use_by' | 'best_before';
export type DateSource = 'user' | 'estimated';
export type DbSource = 'printed' | 'ai_estimated' | 'manual';
export type DbStatus = 'active' | 'used' | 'wasted';

export interface ItemDto {
  id: string;
  name: string;
  quantity: number;
  unit?: string;
  price?: number;
  expiryDate?: string;
  dateType: DateType;
  dateSource: DateSource;
  removed?: 'consumed' | 'discarded';
  discardReason?: string;
  addedAt: string;
  removedAt?: string;
  receiptId?: string;
}

/** Row shape returned by the ITEM_COLUMNS select in repo.ts (dates already formatted as YYYY-MM-DD). */
export interface ItemRow {
  id: string;
  name: string;
  quantity: string | number;
  unit: string | null;
  price: string | number | null;
  expires_on: string | null;
  expiry_kind: DateType | null;
  expiry_source: DbSource | null;
  status: DbStatus;
  waste_note: string | null;
  added_on: string;
  resolved_on: string | null;
  receipt_id: string | null;
}

export const sourceToDb = (s: DateSource): DbSource => (s === 'estimated' ? 'ai_estimated' : 'manual');
export const sourceFromDb = (s: DbSource | null): DateSource => (s === 'ai_estimated' ? 'estimated' : 'user');

export function rowToItem(r: ItemRow): ItemDto {
  const item: ItemDto = {
    id: r.id,
    name: r.name,
    quantity: Number(r.quantity),
    dateType: r.expiry_kind ?? 'best_before',
    dateSource: sourceFromDb(r.expiry_source),
    addedAt: r.added_on,
  };
  if (r.unit !== null) item.unit = r.unit;
  if (r.price !== null) item.price = Number(r.price);
  if (r.expires_on !== null) item.expiryDate = r.expires_on;
  if (r.receipt_id !== null) item.receiptId = r.receipt_id;
  if (r.status === 'used') item.removed = 'consumed';
  if (r.status === 'wasted') item.removed = 'discarded';
  if (r.waste_note !== null) item.discardReason = r.waste_note;
  if (r.resolved_on !== null) item.removedAt = r.resolved_on;
  return item;
}

export type EditableItem = Pick<
  ItemDto,
  'name' | 'quantity' | 'unit' | 'price' | 'expiryDate' | 'dateType' | 'dateSource' | 'receiptId'
>;

/** Database column values for the editable part of an item. A missing date clears kind and source too. */
export function itemToColumns(i: EditableItem) {
  const hasDate = i.expiryDate !== undefined;
  return {
    name: i.name,
    quantity: i.quantity,
    unit: i.unit ?? null,
    price: i.price ?? null,
    expires_on: hasDate ? i.expiryDate! : null,
    expiry_kind: hasDate ? i.dateType : null,
    expiry_source: hasDate ? sourceToDb(i.dateSource) : null,
    receipt_id: i.receiptId ?? null,
  };
}
