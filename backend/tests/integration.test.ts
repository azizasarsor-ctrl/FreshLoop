import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createPgDb } from '../lib/db.js';
import { makeRepo } from '../lib/repo.js';

/**
 * Real-database test. Skipped unless TEST_DATABASE_URL (the schema-test branch, restricted login role
 * `freshloop_app`) and TEST_USER_ID (a user that already exists in neon_auth.user on that branch) are set.
 *
 * Safety rules, enforced in code:
 *  - It refuses to run unless the database carries the marker `freshloop:schema-test` (a database comment set
 *    on that branch only), so it can never run against production or a developer's Dev database by mistake.
 *  - It never touches an existing household. It creates its own throwaway household(s) and deletes only those.
 *  - Items are never deleted by the app, so the throwaway household's deletion (which cascades) is the cleanup.
 */
const url = process.env.TEST_DATABASE_URL;
const userId = process.env.TEST_USER_ID;
const run = url && userId ? describe : describe.skip;

const REQUIRED_MARKER = 'freshloop:schema-test';

run('repository against a real database (schema-test)', () => {
  const db = createPgDb(url ?? 'postgres://unused');
  const as = <T>(fn: Parameters<typeof db.withUser<T>>[1]) => db.withUser<T>(userId!, fn);
  const created: string[] = []; // households created by this test run: the only ones it may delete
  let householdId = '';

  beforeAll(async () => {
    const [{ marker } = { marker: null }] = (
      await as((tx) =>
        tx.query<{ marker: string | null }>(
          "select shobj_description(oid, 'pg_database') as marker from pg_database where datname = current_database()",
        ),
      )
    ).rows;
    if (marker !== REQUIRED_MARKER) {
      throw new Error(
        `Refusing to run: this database is not marked '${REQUIRED_MARKER}' (found ${JSON.stringify(marker)}). ` +
          'Point TEST_DATABASE_URL at the schema-test branch only.',
      );
    }

    // Throwaway household for the item tests; independent of anything the user already owns.
    const { rows } = await as((tx) =>
      tx.query<{ id: string }>("select create_household($1) as id", [`integration-test ${new Date().toISOString()}`]),
    );
    householdId = rows[0]!.id;
    created.push(householdId);
  });

  afterAll(async () => {
    for (const id of created) {
      // Only households this run created; RLS additionally limits deletion to owners.
      await as((tx) => tx.query('delete from households where id = $1', [id]));
    }
  });

  it('ensureHousehold is stable, and only creates a household for a user who has none', async () => {
    const before = await as((tx) => tx.query<{ n: number }>('select count(*)::int as n from households'));
    const first = await as((tx) => makeRepo(tx).ensureHousehold(userId!));
    const second = await as((tx) => makeRepo(tx).ensureHousehold(userId!));
    expect(second).toBe(first);
    // The throwaway household above means the user always has at least one, so nothing new may be created.
    const after = await as((tx) => tx.query<{ n: number }>('select count(*)::int as n from households'));
    expect(after.rows[0]!.n).toBe(before.rows[0]!.n);
  });

  it('creates, edits, lists and removes items end to end', async () => {
    const [item] = await as((tx) =>
      makeRepo(tx).createItems(householdId, userId!, [
        { name: 'Integration milk', quantity: 2, unit: 'l', price: 7.9, expiryDate: '2099-01-01', dateType: 'use_by', dateSource: 'estimated' },
      ]),
    );
    expect(item).toMatchObject({ name: 'Integration milk', quantity: 2, dateType: 'use_by', dateSource: 'estimated', expiryDate: '2099-01-01' });

    const updated = await as((tx) =>
      makeRepo(tx).updateItem(householdId, item!.id, { name: 'Integration milk', quantity: 3, dateType: 'best_before', dateSource: 'user' }),
    );
    expect(updated).toMatchObject({ quantity: 3 });
    expect(updated).not.toHaveProperty('expiryDate');

    const removed = await as((tx) => makeRepo(tx).removeItem(householdId, item!.id, 'discarded', 'Moldy'));
    expect(removed).toMatchObject({ removed: 'discarded', discardReason: 'Moldy' });

    const again = await as((tx) => makeRepo(tx).removeItem(householdId, item!.id, 'consumed', undefined));
    expect(again).toBeNull(); // an item is removed at most once

    const list = await as((tx) => makeRepo(tx).listItems(householdId));
    expect(list.map((i) => i.id)).toContain(item!.id); // never deleted, only marked
  });

  it('records an unknown discard reason under the default reason without losing the user\'s words', async () => {
    const [item] = await as((tx) =>
      makeRepo(tx).createItems(householdId, userId!, [{ name: 'Integration yogurt', quantity: 1, dateType: 'best_before', dateSource: 'user' }]),
    );
    const removed = await as((tx) => makeRepo(tx).removeItem(householdId, item!.id, 'discarded', 'Some reason nobody listed'));
    expect(removed).toMatchObject({ removed: 'discarded', discardReason: 'Some reason nobody listed' });
    const { rows } = await as((tx) =>
      tx.query<{ label: string }>(
        'select r.label from food_items f join waste_reasons r on r.id = f.waste_reason_id where f.id = $1',
        [item!.id],
      ),
    );
    expect(rows[0]?.label).toBe('Not specified');
  });

  it('keeps a consumed item consumed and stores its date source', async () => {
    const [item] = await as((tx) =>
      makeRepo(tx).createItems(householdId, userId!, [{ name: 'Integration eggs', quantity: 12, expiryDate: '2099-02-02', dateType: 'best_before', dateSource: 'user' }]),
    );
    const consumed = await as((tx) => makeRepo(tx).removeItem(householdId, item!.id, 'consumed', undefined));
    expect(consumed).toMatchObject({ removed: 'consumed', dateSource: 'user' });
    const { rows } = await as((tx) =>
      tx.query<{ expiry_source: string; status: string }>('select expiry_source, status from food_items where id = $1', [item!.id]),
    );
    expect(rows[0]).toMatchObject({ expiry_source: 'manual', status: 'used' });
  });

  it("cannot see or change another user's data", async () => {
    const stranger = '00000000-0000-4000-8000-0000000000aa';
    const seen = await db.withUser(stranger, (tx) => makeRepo(tx).listItems(householdId));
    expect(seen).toEqual([]);
    const changed = await db.withUser(stranger, (tx) =>
      tx.query('update food_items set name = $2 where household_id = $1', [householdId, 'hijacked']),
    );
    expect(changed.rowCount).toBe(0);
    await expect(
      db.withUser(stranger, (tx) =>
        makeRepo(tx).createItems(householdId, stranger, [{ name: 'Intruder', quantity: 1, dateType: 'best_before', dateSource: 'user' }]),
      ),
    ).rejects.toThrow();
  });

  it('saves the notifications setting for the caller only', async () => {
    const off = await as((tx) => makeRepo(tx).setNotifications(householdId, false));
    expect(off).toBe(false);
    expect(await as((tx) => makeRepo(tx).getNotifications(householdId))).toBe(false);
    const on = await as((tx) => makeRepo(tx).setNotifications(householdId, true));
    expect(on).toBe(true);
  });
});
