import { describe, expect, it } from 'vitest';

import { createItemsBody, patchItemBody, removeBody, settingsBody } from '../lib/schemas.js';

describe('createItemsBody', () => {
  it('accepts a valid item and applies defaults', () => {
    const r = createItemsBody.parse({ items: [{ name: ' Eggs ', quantity: 12 }] });
    expect(r.items[0]).toMatchObject({ name: 'Eggs', quantity: 12, dateType: 'best_before', dateSource: 'user' });
  });

  it('rejects impossible dates, bad formats and negatives', () => {
    for (const expiryDate of ['2026-02-30', '30/12/2026', '2026-13-01', '']) {
      expect(createItemsBody.safeParse({ items: [{ name: 'a', quantity: 1, expiryDate }] }).success).toBe(false);
    }
    expect(createItemsBody.safeParse({ items: [{ name: 'a', quantity: -1 }] }).success).toBe(false);
    expect(createItemsBody.safeParse({ items: [{ name: 'a', quantity: 1, price: -5 }] }).success).toBe(false);
  });

  it('rejects empty names, empty lists and oversized batches', () => {
    expect(createItemsBody.safeParse({ items: [{ name: '   ', quantity: 1 }] }).success).toBe(false);
    expect(createItemsBody.safeParse({ items: [] }).success).toBe(false);
    const many = Array.from({ length: 101 }, () => ({ name: 'a', quantity: 1 }));
    expect(createItemsBody.safeParse({ items: many }).success).toBe(false);
  });

  it('refuses fields a client must not set (id, household, status, user)', () => {
    for (const extra of [{ id: 'x' }, { household_id: 'x' }, { status: 'wasted' }, { added_by: 'x' }, { removed: 'consumed' }]) {
      expect(createItemsBody.safeParse({ items: [{ name: 'a', quantity: 1, ...extra }] }).success).toBe(false);
    }
  });

  it('rejects an unknown date type or source', () => {
    expect(createItemsBody.safeParse({ items: [{ name: 'a', quantity: 1, dateType: 'whenever' }] }).success).toBe(false);
    expect(createItemsBody.safeParse({ items: [{ name: 'a', quantity: 1, dateSource: 'printed' }] }).success).toBe(false);
  });
});

describe('patchItemBody', () => {
  it('does not reset dateType/dateSource when they are not sent', () => {
    expect(patchItemBody.parse({ quantity: 3 })).toEqual({ quantity: 3 });
  });

  it('allows null to clear optional fields and rejects an empty patch', () => {
    expect(patchItemBody.parse({ expiryDate: null, unit: null, price: null })).toEqual({ expiryDate: null, unit: null, price: null });
    expect(patchItemBody.safeParse({}).success).toBe(false);
  });
});

describe('removeBody and settingsBody', () => {
  it('accepts consumed/discarded with an optional reason only', () => {
    expect(removeBody.safeParse({ how: 'consumed' }).success).toBe(true);
    expect(removeBody.safeParse({ how: 'discarded', reason: 'Moldy' }).success).toBe(true);
    expect(removeBody.safeParse({ how: 'deleted' }).success).toBe(false);
    expect(removeBody.safeParse({ how: 'consumed', reason: 'x'.repeat(201) }).success).toBe(false);
  });

  it('requires a boolean for notifications', () => {
    expect(settingsBody.safeParse({ notifications: false }).success).toBe(true);
    expect(settingsBody.safeParse({ notifications: 'yes' }).success).toBe(false);
  });
});
