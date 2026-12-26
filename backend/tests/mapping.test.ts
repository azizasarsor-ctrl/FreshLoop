import { describe, expect, it } from 'vitest';

import { itemToColumns, rowToItem, sourceFromDb, sourceToDb, type ItemRow } from '../lib/mapping.js';

const row = (over: Partial<ItemRow> = {}): ItemRow => ({
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Milk',
  quantity: '2.00',
  unit: 'l',
  price: '7.90',
  expires_on: '2026-12-30',
  expiry_kind: 'use_by',
  expiry_source: 'manual',
  status: 'active',
  waste_note: null,
  added_on: '2026-12-20',
  resolved_on: null,
  receipt_id: null,
  ...over,
});

describe('date source mapping', () => {
  it('maps user/estimated to manual/ai_estimated and back', () => {
    expect(sourceToDb('user')).toBe('manual');
    expect(sourceToDb('estimated')).toBe('ai_estimated');
    expect(sourceFromDb('manual')).toBe('user');
    expect(sourceFromDb('printed')).toBe('user');
    expect(sourceFromDb('ai_estimated')).toBe('estimated');
  });
});

describe('rowToItem', () => {
  it('converts numerics and keeps the app field names', () => {
    expect(rowToItem(row())).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Milk',
      quantity: 2,
      unit: 'l',
      price: 7.9,
      expiryDate: '2026-12-30',
      dateType: 'use_by',
      dateSource: 'user',
      addedAt: '2026-12-20',
    });
  });

  it('never presents an estimated date as a user date', () => {
    expect(rowToItem(row({ expiry_source: 'ai_estimated' })).dateSource).toBe('estimated');
  });

  it('omits optional fields that are null and defaults a missing date to best_before', () => {
    const item = rowToItem(row({ unit: null, price: null, expires_on: null, expiry_kind: null, expiry_source: null }));
    expect(item).not.toHaveProperty('unit');
    expect(item).not.toHaveProperty('price');
    expect(item).not.toHaveProperty('expiryDate');
    expect(item.dateType).toBe('best_before');
  });

  it('maps used/wasted to consumed/discarded with the reason and removal day', () => {
    const used = rowToItem(row({ status: 'used', resolved_on: '2026-12-22' }));
    expect(used.removed).toBe('consumed');
    expect(used.removedAt).toBe('2026-12-22');
    const wasted = rowToItem(row({ status: 'wasted', resolved_on: '2026-12-23', waste_note: 'Moldy' }));
    expect(wasted.removed).toBe('discarded');
    expect(wasted.discardReason).toBe('Moldy');
  });
});

describe('itemToColumns', () => {
  it('writes kind and source only when there is a date', () => {
    const withDate = itemToColumns({ name: 'a', quantity: 1, expiryDate: '2026-12-30', dateType: 'use_by', dateSource: 'estimated' });
    expect(withDate).toMatchObject({ expires_on: '2026-12-30', expiry_kind: 'use_by', expiry_source: 'ai_estimated' });
    const noDate = itemToColumns({ name: 'a', quantity: 1, dateType: 'use_by', dateSource: 'estimated' });
    expect(noDate).toMatchObject({ expires_on: null, expiry_kind: null, expiry_source: null });
  });

  it('turns absent optionals into nulls', () => {
    expect(itemToColumns({ name: 'a', quantity: 1, dateType: 'best_before', dateSource: 'user' })).toMatchObject({
      unit: null,
      price: null,
      receipt_id: null,
    });
  });
});
