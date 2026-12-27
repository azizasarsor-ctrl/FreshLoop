import { describe, expect, it } from '@jest/globals';

import type { Item } from '@/domain/types';

import { createSessionGuard, pickItemsToMigrate } from '../session';

const item = (over: Partial<Item> = {}): Item =>
  ({ id: 'i1', name: 'Milk', quantity: 1, dateType: 'best_before', dateSource: 'user', addedAt: '2026-12-26', ...over }) as Item;

describe('createSessionGuard', () => {
  it('treats a request as current until the session changes', () => {
    const guard = createSessionGuard();
    const started = guard.current();
    expect(guard.isCurrent(started)).toBe(true);
    guard.bump();
    expect(guard.isCurrent(started)).toBe(false);
  });

  it('makes everything in flight stale when a new session starts, but not the new session itself', () => {
    const guard = createSessionGuard();
    const oldRequest = guard.current();
    const signIn = guard.bump();
    expect(guard.isCurrent(oldRequest)).toBe(false);
    expect(guard.isCurrent(signIn)).toBe(true);
  });

  it('drops a late answer after a sign-out (the race that could leak the previous items)', async () => {
    const guard = createSessionGuard();
    let items: string[] = ['A-milk'];

    // User A's refresh is in flight when A signs out.
    const epoch = guard.current();
    const lateAnswer = new Promise<string[]>((resolve) => setTimeout(() => resolve(['A-milk', 'A-eggs']), 5));
    const refresh = lateAnswer.then((remote) => {
      if (!guard.isCurrent(epoch)) return; // what the store now does
      items = remote;
    });

    guard.bump(); // sign-out
    items = [];
    await refresh;

    expect(items).toEqual([]);
  });
});

describe('pickItemsToMigrate', () => {
  const local = [item({ id: 'a', name: 'Milk' }), item({ id: 'b', name: 'Eggs', removed: 'consumed' })];

  it('uploads the items still in the inventory from a pre-backend device into an empty account', () => {
    expect(pickItemsToMigrate({ legacy: true, remoteCount: 0, local }).map((i) => i.id)).toEqual(['a']);
  });

  it('never uploads when the data did not come from before the backend existed', () => {
    expect(pickItemsToMigrate({ legacy: false, remoteCount: 0, local })).toEqual([]);
  });

  it('never uploads into an account that already has items', () => {
    expect(pickItemsToMigrate({ legacy: true, remoteCount: 3, local })).toEqual([]);
  });

  it('uploads nothing when there is nothing to upload', () => {
    expect(pickItemsToMigrate({ legacy: true, remoteCount: 0, local: [] })).toEqual([]);
  });
});
