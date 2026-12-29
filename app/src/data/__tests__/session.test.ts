import { describe, expect, it } from '@jest/globals';

import { createSessionGuard } from '../session';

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
