import { describe, expect, it } from '@jest/globals';

import { AGENT_TOOLS, tools } from '../agentTools';
import { mockReply } from '../mockAgent';
import { matchRecipes } from '../recipes';
import type { Item } from '../types';

const now = new Date(2026, 10, 28, 12); // 28 Nov 2026
let n = 0;
const item = (name: string, expiryDate?: string, p: Partial<Item> = {}): Item => ({
  id: `i${n++}`, name, quantity: 1, dateType: 'use_by', dateSource: 'user', addedAt: '2026-11-20', expiryDate, ...p,
});

const items = [
  item('ביצים L', '2026-12-20'),
  item('עגבניות', '2026-11-30', { dateType: 'best_before' }),
  item('חלב תנובה 3%', '2026-11-26'), // past use_by
  item('לחם אחיד', '2026-12-02'),
  item('גבינה צהובה', '2026-12-10'),
];

describe('matchRecipes', () => {
  it('ranks recipes that use soon-to-expire items first', () => {
    const top = matchRecipes(items, now)[0];
    expect(top.urgent.map((i) => i.name)).toContain('עגבניות');
  });
  it('never uses an item past its use_by date', () => {
    const all = matchRecipes(items, now);
    expect(all.flatMap((m) => m.have.map((h) => h.item.name))).not.toContain('חלב תנובה 3%');
    expect(all.find((m) => m.recipe.id === 'french-toast')?.missing).toContain('חלב');
  });
  it('respects items the user said are not at home', () => {
    const all = matchRecipes(items, now, ['ביצים L']);
    expect(all.flatMap((m) => m.have.map((h) => h.item.name))).not.toContain('ביצים L');
  });
  it('does not list pantry staples as missing', () => {
    const shakshuka = matchRecipes(items, now).find((m) => m.recipe.id === 'shakshuka');
    expect(shakshuka?.missing).toEqual(['בצל']);
  });
});

describe('tools', () => {
  it('every declared tool has an implementation', () => {
    for (const t of AGENT_TOOLS) expect(typeof tools[t.name]).toBe('function');
  });
  it('list_expiring returns the most urgent first', () => {
    expect(tools.list_expiring(items, now).map((i) => i.name)).toEqual(['חלב תנובה 3%', 'עגבניות']);
  });
});

describe('mockReply', () => {
  const ctx = { items, exclude: [], now };
  it('answers "what can I cook" with recipes and a safety note', () => {
    const r = mockReply('מה אני יכול להכין היום?', ctx);
    expect(r.recipes?.length).toBeGreaterThan(0);
    expect(r.text).toContain('לשימוש עד');
  });
  it('answers "what is about to expire"', () => {
    const r = mockReply('מה עומד לפוג?', ctx);
    expect(r.items?.map((i) => i.name)).toEqual(['חלב תנובה 3%', 'עגבניות']);
  });
  it('adapts when the user says an item is not at home', () => {
    const r = mockReply('אין לי ביצים', ctx);
    expect(r.excludeAdd).toEqual(['ביצים L']);
    expect(r.recipes?.flatMap((m) => m.have.map((h) => h.item.name))).not.toContain('ביצים L');
    expect(r.actions?.[0]).toMatchObject({ kind: 'open_item' });
  });
  it('"more ideas without shopping" returns only recipes with nothing missing', () => {
    const r = mockReply('עוד רעיונות בלי לקנות כלום', ctx);
    expect(r.recipes?.length).toBeGreaterThan(0);
    expect(r.recipes?.every((m) => m.missing.length === 0)).toBe(true);
  });
  it('suggests substitutes', () => {
    expect(mockReply('מה אפשר במקום ביצים?', ctx).text).toContain('טחינה');
  });
  it('falls back to help text', () => {
    expect(mockReply('ספר לי בדיחה', ctx).text).toContain('תחליף');
  });
});
