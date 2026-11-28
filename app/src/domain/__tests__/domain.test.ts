import { describe, expect, it } from '@jest/globals';
import { computeStatus, isSafeToSuggest, needsAttention } from '../status';
import { planReminders } from '../notifications';
import { parseReceipt } from '../receiptParser';
import type { Item } from '../types';

const now = new Date(2026, 10, 28, 12); // 28 Nov 2026
const item = (p: Partial<Item>): Item => ({
  id: 'x', name: 'חלב', quantity: 1, dateType: 'use_by', dateSource: 'user', addedAt: '2026-11-20', ...p,
});

describe('computeStatus', () => {
  it.each([
    ['2026-12-10', 'fresh'],
    ['2026-12-02', 'fresh'],
    ['2026-12-01', 'expiring'],
    ['2026-11-29', 'expiring'],
    ['2026-11-28', 'needs_check'],
    ['2026-11-20', 'needs_check'],
  ])('%s -> %s', (date, status) => {
    expect(computeStatus(item({ expiryDate: date }), now)).toBe(status);
  });
  it('no date', () => expect(computeStatus(item({}), now)).toBe('no_date'));
  it('removed keeps removal status', () =>
    expect(computeStatus(item({ expiryDate: '2026-11-01', removed: 'consumed' }), now)).toBe('consumed'));
});

describe('isSafeToSuggest', () => {
  it('blocks a past use_by date', () =>
    expect(isSafeToSuggest(item({ expiryDate: '2026-11-27' }), now)).toBe(false));
  it('allows a past best_before date', () =>
    expect(isSafeToSuggest(item({ expiryDate: '2026-11-27', dateType: 'best_before' }), now)).toBe(true));
});

describe('needsAttention', () => {
  it('sorts the most urgent first and skips fresh items', () => {
    const list = needsAttention([
      item({ id: 'a', expiryDate: '2026-12-01' }),
      item({ id: 'b', expiryDate: '2026-11-25' }),
      item({ id: 'c', expiryDate: '2026-12-20' }),
      item({ id: 'd', expiryDate: '2026-11-29' }),
    ], now);
    expect(list.map((i) => i.id)).toEqual(['b', 'd', 'a']);
  });
});

describe('planReminders', () => {
  it('plans a warning 3 days before and one on the day at 09:00', () => {
    const r = planReminders(item({ expiryDate: '2026-12-10' }), now);
    expect(r.map((x) => [x.kind, x.fireAt.getDate(), x.fireAt.getHours()])).toEqual([
      ['warning', 7, 9], ['expiry_day', 10, 9],
    ]);
  });
  it('skips reminders in the past', () =>
    expect(planReminders(item({ expiryDate: '2026-11-30' }), now).map((r) => r.kind)).toEqual(['expiry_day']));
  it('never plans reminders for estimated dates', () =>
    expect(planReminders(item({ expiryDate: '2026-12-10', dateSource: 'estimated' }), now)).toEqual([]));
});

describe('parseReceipt', () => {
  const text = `שופרסל דיל סניף רמת גן
ח.פ 520022732
תאריך 27/11/26 שעה 18:42
7290000042442 חלב תנובה 3% 1 ליטר 6.90
לחם אחיד פרוס 7.50
2 X 5.90 11.80
עגבניות
1.250 ק"ג 12.38
הנחת מבצע -3.00
שקית 0.10
יוגורט דנונה 4.20
---------------
סה"כ לתשלום 38.38
אשראי 38.38`;
  const parsed = parseReceipt(text);

  it('finds only the food items', () =>
    expect(parsed.map((p) => p.name)).toEqual(['חלב תנובה 3% 1 ליטר', 'לחם אחיד פרוס', 'עגבניות', 'יוגורט דנונה']));
  it('attaches the quantity line to the item above it', () => {
    expect(parsed[1]).toMatchObject({ quantity: 2, price: 11.8 });
    expect(parsed[2]).toMatchObject({ quantity: 1.25, unit: 'kg', price: 12.38 });
  });
  it('reads prices', () => expect(parsed[0].price).toBe(6.9));
  it('skips the store header before the first priced line', () =>
    expect(parseReceipt('שופרסל דיל\nרחוב ביאליק 12 רמת גן\nחלב 6.90\nקוטג\' 5%').map((p) => [p.name, p.confidence]))
      .toEqual([['חלב', 'high'], ["קוטג' 5%", 'low']]));
});
