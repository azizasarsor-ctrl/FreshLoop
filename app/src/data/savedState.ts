/**
 * Decides what part of the state saved on the device may be restored when the app starts.
 *
 * In a build that talks to the backend, saved state counts only if a backend build wrote it (`mode` is
 * `backend`). State from an older build, or from the on-device mode, can hold items of an account that no
 * longer exists or of another person on a shared browser, so the account and items are dropped and the
 * next sign-in starts clean. Items are never uploaded from the device: an account's items come from the server.
 * In the on-device build everything saved is kept.
 */
export function restoreSavedState<T extends { profile: unknown; items: unknown }>(
  raw: string | null,
  backendConfigured: boolean,
): Partial<T> {
  if (!raw) return {};
  let saved: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    saved = parsed as Record<string, unknown>;
  } catch {
    return {};
  }
  const { mode, ...rest } = saved;
  if (backendConfigured && mode !== 'backend') return { ...rest, profile: null, items: [] } as Partial<T>;
  return rest as Partial<T>;
}
