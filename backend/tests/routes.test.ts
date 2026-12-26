import { describe, expect, it, vi } from 'vitest';

import type { Authenticator } from '../lib/auth.js';
import type { Db, Tx } from '../lib/db.js';
import { createRoute, type Deps } from '../lib/handler.js';
import { HttpError, type ApiRequest } from '../lib/http.js';
import type { EditableItem, ItemDto } from '../lib/mapping.js';
import type { Repo } from '../lib/repo.js';
import * as routes from '../lib/routes.js';

const USER = '860dc360-609f-4b7d-9e70-ec93fe6414d3';
const HOUSEHOLD = '99999999-9999-4999-8999-999999999999';
const ID = '11111111-1111-4111-8111-111111111111';

/** In-memory stand-in for the SQL repository, so route behaviour can be tested without a database. */
function fakeRepo(seed: ItemDto[] = []) {
  const items = new Map(seed.map((i) => [i.id, i]));
  let n = 0;
  const repo: Repo = {
    ensureHousehold: vi.fn(async () => HOUSEHOLD),
    listItems: vi.fn(async () => [...items.values()]),
    createItems: vi.fn(async (_h, _u, list: EditableItem[]) =>
      list.map((i) => {
        const item: ItemDto = { ...i, id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, addedAt: '2026-12-26' };
        items.set(item.id, item);
        return item;
      })),
    getItem: vi.fn(async (_h, id) => items.get(id) ?? null),
    updateItem: vi.fn(async (_h, id, e) => {
      const cur = items.get(id);
      if (!cur || cur.removed) return null;
      const next: ItemDto = { id, addedAt: cur.addedAt, ...e };
      items.set(id, next);
      return next;
    }),
    removeItem: vi.fn(async (_h, id, how, reason) => {
      const cur = items.get(id);
      if (!cur || cur.removed) return null;
      const next: ItemDto = { ...cur, removed: how, removedAt: '2026-12-26' };
      if (reason) next.discardReason = reason;
      items.set(id, next);
      return next;
    }),
    getNotifications: vi.fn(async () => true),
    setNotifications: vi.fn(async (_h, v) => v),
  };
  return repo;
}

function setup(repo: Repo = fakeRepo(), auth?: Authenticator) {
  const calls: string[] = [];
  const db: Db = {
    withUser: async (userId, fn) => {
      calls.push(userId);
      return fn({} as Tx);
    },
  };
  const deps: Deps = {
    auth: auth ?? { authenticate: async () => USER },
    db,
    makeRepo: () => repo,
  };
  return { deps, repo, calls };
}

const req = (over: Partial<ApiRequest> = {}): ApiRequest => ({
  method: 'GET',
  query: {},
  body: undefined,
  headers: { authorization: 'Bearer a.b.c' },
  ...over,
});

const item = (over: Partial<ItemDto> = {}): ItemDto => ({
  id: ID,
  name: 'Milk',
  quantity: 1,
  dateType: 'best_before',
  dateSource: 'user',
  addedAt: '2026-12-20',
  ...over,
});

describe('routing and auth', () => {
  it('answers 405 with an Allow header for an unsupported method, before authenticating', async () => {
    const auth = { authenticate: vi.fn() };
    const { deps } = setup(undefined, auth);
    const res = await createRoute(deps, { GET: routes.listItems })(req({ method: 'DELETE' }));
    expect(res.status).toBe(405);
    expect(res.headers?.Allow).toBe('GET');
    expect(auth.authenticate).not.toHaveBeenCalled();
  });

  it('answers 401 and never opens a database transaction when authentication fails', async () => {
    const auth: Authenticator = {
      authenticate: async () => {
        throw new HttpError(401, 'unauthorized', 'Invalid or expired token');
      },
    };
    const { deps, calls } = setup(undefined, auth);
    const res = await createRoute(deps, { GET: routes.listItems })(req());
    expect(res.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('runs the request as the authenticated user and adds no-store headers', async () => {
    const { deps, calls } = setup();
    const res = await createRoute(deps, { GET: routes.me })(req());
    expect(calls).toEqual([USER]);
    expect(res.body).toEqual({ userId: USER, householdId: HOUSEHOLD });
    expect(res.headers?.['Cache-Control']).toBe('no-store');
  });

  it('turns unexpected errors into a generic 500 without leaking details', async () => {
    const repo = fakeRepo();
    repo.listItems = async () => {
      throw new Error('db connection failed, password=secret');
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await createRoute(setup(repo).deps, { GET: routes.listItems })(req());
    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });
});

describe('items', () => {
  it('lists items', async () => {
    const { deps } = setup(fakeRepo([item()]));
    const res = await createRoute(deps, { GET: routes.listItems })(req());
    expect(res.status).toBe(200);
    expect((res.body as { items: ItemDto[] }).items).toHaveLength(1);
  });

  it('creates items with 201 and passes the caller and household to the repository', async () => {
    const { deps, repo } = setup();
    const res = await createRoute(deps, { POST: routes.createItems })(
      req({ method: 'POST', body: { items: [{ name: 'Eggs', quantity: 12, expiryDate: '2026-12-30', dateSource: 'estimated' }] } }),
    );
    expect(res.status).toBe(201);
    expect(repo.createItems).toHaveBeenCalledWith(HOUSEHOLD, USER, [
      expect.objectContaining({ name: 'Eggs', dateSource: 'estimated', dateType: 'best_before' }),
    ]);
  });

  it('rejects invalid bodies with 400 and writes nothing', async () => {
    const { deps, repo } = setup();
    const res = await createRoute(deps, { POST: routes.createItems })(
      req({ method: 'POST', body: { items: [{ name: 'Eggs', quantity: 1, household_id: HOUSEHOLD }] } }),
    );
    expect(res.status).toBe(400);
    expect(repo.createItems).not.toHaveBeenCalled();
  });

  it('patches only the fields sent and keeps the rest', async () => {
    const { deps, repo } = setup(fakeRepo([item({ unit: 'l', expiryDate: '2026-12-30', dateType: 'use_by' })]));
    const res = await createRoute(deps, { PATCH: routes.patchItem })(
      req({ method: 'PATCH', query: { id: ID }, body: { quantity: 3 } }),
    );
    expect(res.status).toBe(200);
    expect(repo.updateItem).toHaveBeenCalledWith(
      HOUSEHOLD,
      ID,
      expect.objectContaining({ name: 'Milk', quantity: 3, unit: 'l', expiryDate: '2026-12-30', dateType: 'use_by' }),
    );
  });

  it('clears the expiry date when null is sent', async () => {
    const { deps, repo } = setup(fakeRepo([item({ expiryDate: '2026-12-30' })]));
    await createRoute(deps, { PATCH: routes.patchItem })(
      req({ method: 'PATCH', query: { id: ID }, body: { expiryDate: null } }),
    );
    expect((repo.updateItem as ReturnType<typeof vi.fn>).mock.calls[0]![2]).not.toHaveProperty('expiryDate');
  });

  it('returns 404 for an unknown id, 400 for a malformed id and 409 for a removed item', async () => {
    const run = (id: string, seed: ItemDto[]) =>
      createRoute(setup(fakeRepo(seed)).deps, { PATCH: routes.patchItem })(
        req({ method: 'PATCH', query: { id }, body: { quantity: 2 } }),
      );
    expect((await run(ID, [])).status).toBe(404);
    expect((await run('not-a-uuid', [])).status).toBe(400);
    expect((await run(ID, [item({ removed: 'consumed' })])).status).toBe(409);
  });
});

describe('remove item', () => {
  it('marks an item consumed or discarded with an optional reason', async () => {
    const { deps, repo } = setup(fakeRepo([item()]));
    const res = await createRoute(deps, { POST: routes.removeItem })(
      req({ method: 'POST', query: { id: ID }, body: { how: 'discarded', reason: 'Moldy' } }),
    );
    expect(res.status).toBe(200);
    expect(repo.removeItem).toHaveBeenCalledWith(HOUSEHOLD, ID, 'discarded', 'Moldy');
    expect((res.body as { item: ItemDto }).item.removed).toBe('discarded');
  });

  it('refuses to remove the same item twice', async () => {
    const { deps } = setup(fakeRepo([item({ removed: 'consumed' })]));
    const res = await createRoute(deps, { POST: routes.removeItem })(
      req({ method: 'POST', query: { id: ID }, body: { how: 'consumed' } }),
    );
    expect(res.status).toBe(409);
  });

  it('never offers a way to delete an item', () => {
    expect(Object.keys(routes)).not.toContain('deleteItem');
  });
});

describe('settings', () => {
  it('reads and updates the notifications setting', async () => {
    const { deps, repo } = setup();
    const get = await createRoute(deps, { GET: routes.getSettings })(req());
    expect(get.body).toEqual({ notifications: true });
    const put = await createRoute(deps, { PUT: routes.putSettings })(
      req({ method: 'PUT', body: { notifications: false } }),
    );
    expect(put.body).toEqual({ notifications: false });
    expect(repo.setNotifications).toHaveBeenCalledWith(HOUSEHOLD, false);
  });

  it('rejects a non-boolean value', async () => {
    const res = await createRoute(setup().deps, { PUT: routes.putSettings })(
      req({ method: 'PUT', body: { notifications: 'yes' } }),
    );
    expect(res.status).toBe(400);
  });
});
