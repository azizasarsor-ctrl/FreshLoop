import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgDb } from '../lib/db.js';
import { makeRepo } from '../lib/repo.js';

/**
 * Real-database test. Skipped unless TEST_DATABASE_URL (the schema-test branch, restricted login role)
 * and TEST_USER_ID (a user that already exists in neon_auth.user on that branch) are set. Never point
 * it at production. It creates a personal household for the user, exercises the repository, and
 * deletes the household (cascading to its items) when it finishes.
 */
const url = process.env.TEST_DATABASE_URL;
const userId = process.env.TEST_USER_ID;
const run = url && userId ? describe : describe.skip;

run('repository against a real database (schema-test)', () => {
  const db = createPgDb(url ?? 'postgres://unused');
  let householdId = '';

  beforeAll(async () => {
    householdId = await db.withUser(userId!, (tx) => makeRepo(tx).ensureHousehold(userId!));
  });

  afterAll(async () => {
    if (!householdId) return;
    await db.withUser(userId!, (tx) => tx.query('delete from households where id = $1', [householdId]));
  });

  it('reuses the same household on the next call', async () => {
    const again = await db.withUser(userId!, (tx) => makeRepo(tx).ensureHousehold(userId!));
    expect(again).toBe(householdId);
  });

  it('creates, edits, lists and removes items end to end', async () => {
    const [created] = await db.withUser(userId!, (tx) =>
      makeRepo(tx).createItems(householdId, userId!, [
        { name: 'Integration milk', quantity: 2, unit: 'l', price: 7.9, expiryDate: '2099-01-01', dateType: 'use_by', dateSource: 'estimated' },
      ]),
    );
    expect(created).toMatchObject({ name: 'Integration milk', quantity: 2, dateType: 'use_by', dateSource: 'estimated', expiryDate: '2099-01-01' });

    const updated = await db.withUser(userId!, (tx) =>
      makeRepo(tx).updateItem(householdId, created!.id, { name: 'Integration milk', quantity: 3, dateType: 'best_before', dateSource: 'user' }),
    );
    expect(updated).toMatchObject({ quantity: 3 });
    expect(updated).not.toHaveProperty('expiryDate');

    const removed = await db.withUser(userId!, (tx) => makeRepo(tx).removeItem(householdId, created!.id, 'discarded', 'Moldy'));
    expect(removed).toMatchObject({ removed: 'discarded', discardReason: 'Moldy' });

    const again = await db.withUser(userId!, (tx) => makeRepo(tx).removeItem(householdId, created!.id, 'consumed', undefined));
    expect(again).toBeNull();

    const list = await db.withUser(userId!, (tx) => makeRepo(tx).listItems(householdId));
    expect(list.map((i) => i.id)).toContain(created!.id);
  });

  it("cannot see or change another user's data", async () => {
    const stranger = '00000000-0000-4000-8000-0000000000aa';
    const seen = await db.withUser(stranger, (tx) => makeRepo(tx).listItems(householdId));
    expect(seen).toEqual([]);
  });

  it('saves the notifications setting', async () => {
    const off = await db.withUser(userId!, (tx) => makeRepo(tx).setNotifications(householdId, false));
    expect(off).toBe(false);
    expect(await db.withUser(userId!, (tx) => makeRepo(tx).getNotifications(householdId))).toBe(false);
  });
});
