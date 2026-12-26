import { describe, expect, it } from 'vitest';

/**
 * End-to-end test through the real stack: Neon Auth sign-in -> JWT -> HTTP API -> Postgres with row-level security.
 * Skipped unless all of these are set (use a TEST account on the schema-test or dev branch, never production):
 *   E2E_API_URL      base URL of the running API, e.g. http://localhost:3000 (npm run dev) or a Preview URL
 *   NEON_AUTH_URL    the Neon Auth URL of the SAME environment as the API's database
 *   E2E_EMAIL, E2E_PASSWORD   an existing account in that Neon Auth instance
 * Optional:
 *   E2E_BYPASS_SECRET  Vercel "Protection Bypass for Automation" secret, for a protected Preview URL
 *   E2E_ORIGIN         Origin header for sign-in (default http://localhost:8081, trusted on test branches)
 *
 * The test adds one item, edits it, discards it and checks every step. Items are never deleted by the API, so the
 * item stays in the test account as a discarded record; use a throwaway account.
 */
const api = process.env.E2E_API_URL?.replace(/\/+$/, '');
const auth = process.env.NEON_AUTH_URL?.replace(/\/+$/, '');
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const bypass = process.env.E2E_BYPASS_SECRET;
const origin = process.env.E2E_ORIGIN ?? 'http://localhost:8081';
const run = api && auth && email && password ? describe : describe.skip;

async function signInAndGetJwt(): Promise<string> {
  const signIn = await fetch(`${auth}/sign-in/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ email, password }),
  });
  if (!signIn.ok) throw new Error(`sign-in failed with status ${signIn.status}`);
  const cookie = signIn.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  const session = await fetch(`${auth}/get-session`, { headers: { Cookie: cookie, Origin: origin } });
  const jwt = session.headers.get('set-auth-jwt');
  if (!session.ok || !jwt) throw new Error(`get-session gave no token (status ${session.status})`);
  return jwt;
}

/** Fails with the HTTP status and the API's error code (never the body or headers) so a failure is diagnosable. */
async function expectStatus(res: Response, status: number, what: string): Promise<void> {
  if (res.status === status) return;
  const text = await res.text().catch(() => '');
  let code = '';
  try {
    code = (JSON.parse(text) as { error?: { code?: string } }).error?.code ?? '';
  } catch {
    code = text.trimStart().startsWith('<') ? 'non-JSON (HTML) response, e.g. a Vercel protection page' : 'non-JSON response';
  }
  throw new Error(`${what}: expected HTTP ${status}, got ${res.status}${code ? ` (${code})` : ''}`);
}

const call = (path: string, token: string | null, init: RequestInit = {}) =>
  fetch(`${api}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(bypass ? { 'x-vercel-protection-bypass': bypass } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
  });

run('API end to end (real sign-in, real database)', () => {
  it('rejects requests without a valid token', async () => {
    expect((await call('/api/items', null)).status).toBe(401);
    expect((await call('/api/items', 'not.a.token')).status).toBe(401);
  });

  it('signs in, adds, edits and discards an item, scoped to the caller', async () => {
    const token = await signInAndGetJwt();

    const meRes = await call('/api/me', token);
    await expectStatus(meRes, 200, 'GET /api/me');
    const me = (await meRes.json()) as { userId: string; householdId: string };
    expect(me.userId).toMatch(/^[0-9a-f-]{36}$/);
    expect(me.householdId).toMatch(/^[0-9a-f-]{36}$/);

    const created = await call('/api/items', token, {
      method: 'POST',
      body: JSON.stringify({
        items: [{ name: `e2e milk ${Date.now()}`, quantity: 2, unit: 'l', expiryDate: '2099-01-01', dateType: 'use_by', dateSource: 'user' }],
      }),
    });
    await expectStatus(created, 201, 'POST /api/items');
    const [item] = ((await created.json()) as { items: Array<{ id: string; dateType: string; dateSource: string }> }).items;
    expect(item).toMatchObject({ dateType: 'use_by', dateSource: 'user' });

    const listRes = await call('/api/items', token);
    await expectStatus(listRes, 200, 'GET /api/items');
    const listed = (await listRes.json()) as { items: Array<{ id: string }> };
    expect(listed.items.map((i) => i.id)).toContain(item!.id);

    const patched = await call(`/api/items/${item!.id}`, token, { method: 'PATCH', body: JSON.stringify({ quantity: 5 }) });
    await expectStatus(patched, 200, 'PATCH /api/items/:id');
    expect(((await patched.json()) as { item: { quantity: number } }).item.quantity).toBe(5);

    const bad = await call(`/api/items/${item!.id}`, token, { method: 'PATCH', body: JSON.stringify({ quantity: -1 }) });
    expect(bad.status).toBe(400);

    const removed = await call(`/api/items/${item!.id}/remove`, token, {
      method: 'POST',
      body: JSON.stringify({ how: 'discarded', reason: 'Moldy' }),
    });
    await expectStatus(removed, 200, 'POST /api/items/:id/remove');
    expect(((await removed.json()) as { item: { removed: string; discardReason: string } }).item).toMatchObject({
      removed: 'discarded',
      discardReason: 'Moldy',
    });

    const again = await call(`/api/items/${item!.id}/remove`, token, { method: 'POST', body: JSON.stringify({ how: 'consumed' }) });
    expect(again.status).toBe(409); // an item is removed at most once

    const editAfter = await call(`/api/items/${item!.id}`, token, { method: 'PATCH', body: JSON.stringify({ quantity: 1 }) });
    expect(editAfter.status).toBe(409); // a removed item cannot be edited

    const settings = await call('/api/settings', token);
    await expectStatus(settings, 200, 'GET /api/settings');
  });
});
