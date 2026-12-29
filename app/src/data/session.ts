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
