import { describe, expect, it, jest } from '@jest/globals';

import { ApiError, createApiClient, toNewItemBody, toPatchBody } from '../api';

/** A typed stand-in for fetch: the first argument is the URL, the second the request init. */
const mockFetch = () => jest.fn<(url: string, init?: any) => Promise<any>>();

const BASE = 'https://api.example.test';

function reply(status: number, body: unknown = {}) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

const item = { id: 'i1', name: 'Milk', quantity: 1, dateType: 'best_before', dateSource: 'user', addedAt: '2026-12-26' } as const;

describe('request building', () => {
  it('sends only the fields the server accepts when creating items', () => {
    const body = toNewItemBody({ ...item, expiryDate: '2026-12-30', receiptId: 'r1', id: 'x', removed: 'consumed' } as never);
    expect(Object.keys(body).sort()).toEqual(['dateSource', 'dateType', 'expiryDate', 'name', 'price', 'quantity', 'receiptId', 'unit']);
    expect(body).not.toHaveProperty('id');
    expect(body).not.toHaveProperty('removed');
  });

  it('turns a cleared field into an explicit null and leaves untouched fields out', () => {
    expect(toPatchBody({ quantity: 2 })).toEqual({ quantity: 2 });
    expect(toPatchBody({ expiryDate: undefined })).toEqual({ expiryDate: null });
    expect(toPatchBody({ dateType: 'use_by', unit: undefined, price: undefined })).toEqual({ dateType: 'use_by', unit: null, price: null });
    expect(toPatchBody({ id: 'nope', addedAt: 'nope' } as never)).toEqual({});
  });
});

describe('createApiClient', () => {
  it('calls the right URL with the bearer token and returns the items', async () => {
    const fetchFn = mockFetch().mockResolvedValue(reply(200, { items: [item] }));
    const api = createApiClient({ baseUrl: `${BASE}/`, getToken: async () => 'tok', fetchFn });
    expect(await api.listItems()).toEqual([item]);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe(`${BASE}/api/items`);
    expect(init.headers).toMatchObject({ Authorization: 'Bearer tok' });
    expect(init.body).toBeUndefined();
  });

  it('posts, patches and removes with the documented paths and bodies', async () => {
    const fetchFn = mockFetch().mockResolvedValue(reply(200, { items: [item], item }));
    const api = createApiClient({ baseUrl: BASE, getToken: async () => 'tok', fetchFn });
    await api.createItems([{ name: 'Eggs', quantity: 12, dateType: 'best_before', dateSource: 'user' }]);
    await api.patchItem('a b', { quantity: 3 });
    await api.removeItem('i1', 'discarded', '  Moldy ');
    await api.removeItem('i1', 'consumed', '   ');
    await api.putSettings(false);
    const calls = fetchFn.mock.calls.map(([u, i]) => [i.method, u, i.body && JSON.parse(i.body)]);
    expect(calls).toEqual([
      ['POST', `${BASE}/api/items`, { items: [{ name: 'Eggs', quantity: 12, dateType: 'best_before', dateSource: 'user' }] }],
      ['PATCH', `${BASE}/api/items/a%20b`, { quantity: 3 }],
      ['POST', `${BASE}/api/items/i1/remove`, { how: 'discarded', reason: 'Moldy' }],
      ['POST', `${BASE}/api/items/i1/remove`, { how: 'consumed' }],
      ['PUT', `${BASE}/api/settings`, { notifications: false }],
    ]);
  });

  it('retries once with a fresh token after a 401, then succeeds', async () => {
    const getToken = jest.fn<(forceRefresh?: boolean) => Promise<string | null>>().mockResolvedValueOnce('old').mockResolvedValueOnce('new');
    const fetchFn = mockFetch().mockResolvedValueOnce(reply(401)).mockResolvedValueOnce(reply(200, { items: [] }));
    const api = createApiClient({ baseUrl: BASE, getToken, fetchFn });
    expect(await api.listItems()).toEqual([]);
    expect(getToken).toHaveBeenNthCalledWith(1, false);
    expect(getToken).toHaveBeenNthCalledWith(2, true);
    expect(fetchFn.mock.calls[1]![1].headers).toMatchObject({ Authorization: 'Bearer new' });
  });

  it('gives up after a second 401 and does not loop', async () => {
    const fetchFn = mockFetch().mockResolvedValue(reply(401, { error: { code: 'unauthorized', message: 'Invalid or expired token' } }));
    const api = createApiClient({ baseUrl: BASE, getToken: async () => 'tok', fetchFn });
    await expect(api.listItems()).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('reports "not signed in" without calling the server when there is no token', async () => {
    const fetchFn = mockFetch();
    const api = createApiClient({ baseUrl: BASE, getToken: async () => null, fetchFn });
    await expect(api.listItems()).rejects.toMatchObject({ status: 401 });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('maps server errors and network failures to ApiError', async () => {
    const bad = createApiClient({ baseUrl: BASE, getToken: async () => 't', fetchFn: mockFetch().mockResolvedValue(reply(409, { error: { code: 'item_removed', message: 'gone' } })) });
    await expect(bad.patchItem('i1', { quantity: 1 })).rejects.toMatchObject({ status: 409, code: 'item_removed', message: 'gone' });
    const down = createApiClient({ baseUrl: BASE, getToken: async () => 't', fetchFn: mockFetch().mockRejectedValue(new TypeError('offline')) });
    await expect(down.listItems()).rejects.toMatchObject({ status: 0, code: 'network' });
    const authDown = createApiClient({ baseUrl: BASE, getToken: async () => { throw new Error('offline'); }, fetchFn: mockFetch() });
    await expect(authDown.listItems()).rejects.toBeInstanceOf(ApiError);
  });
});
