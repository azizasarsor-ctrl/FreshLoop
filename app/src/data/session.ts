import type { Item } from '@/domain/types';

/**
 * Keeps a slow server answer from landing in the wrong session.
 *
 * Every sign-in, sign-out and ended session moves the counter on. A request remembers the counter when it
 * starts and drops its answer if the counter has moved: otherwise a response that arrives after a sign-out
 * would put the previous person's items back into the state.
 */
export interface SessionGuard {
  /** The current session number; capture it before an await. */
  current(): number;
  /** Starts a new session: everything still in flight from the old one becomes stale. Returns the new number. */
  bump(): number;
  /** True while `session` is still the current one. */
  isCurrent(session: number): boolean;
}

export function createSessionGuard(): SessionGuard {
  let n = 0;
  return {
    current: () => n,
    bump: () => ++n,
    isCurrent: (session) => session === n,
  };
}

/**
 * The items a first sign-in may upload from the device into the new account.
 *
 * Only data left over from before the app used a backend (`legacy`) and only into an account that has
 * nothing yet. Anything else - the state after a sign-out, a late response, another person's items - is
 * never uploaded, so one account's data cannot be copied into another.
 */
export function pickItemsToMigrate(input: { legacy: boolean; remoteCount: number; local: Item[] }): Item[] {
  if (!input.legacy || input.remoteCount > 0) return [];
  return input.local.filter((i) => !i.removed);
}
