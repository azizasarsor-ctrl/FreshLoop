import type { Item } from '../domain/types';
import type { FetchLike } from './neonAuth';

/** Client for the FreshLoop backend (backend/ in this repo). Every call carries the Neon Auth JWT. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiOptions {
  baseUrl: string;
  /** Returns a valid JWT or null when signed out; `true` forces a fresh one. */
  getToken: (forceRefresh?: boolean) => Promise<string | null>;
  fetchFn?: FetchLike;
}

export type NewItem = Omit<Item, 'id' | 'addedAt' | 'removed' | 'discardReason' | 'removedAt'>;

/** Only the fields the server accepts: it rejects anything else (ids, status, household) by design. */
export function toNewItemBody(i: NewItem) {
  return {
    name: i.name,
    quantity: i.quantity,
    unit: i.unit,
    price: i.price,
    expiryDate: i.expiryDate,
    dateType: i.dateType,
    dateSource: i.dateSource,
    receiptId: i.receiptId,
  };
}

/** A cleared field arrives as undefined in the app but must be an explicit null on the wire. */
export function toPatchBody(patch: Partial<Item>) {
  const body: Record<string, unknown> = {};
  for (const key of ['name', 'quantity', 'dateType', 'dateSource'] as const) {
    if (patch[key] !== undefined) body[key] = patch[key];
  }
  for (const key of ['unit', 'price', 'expiryDate'] as const) {
    if (key in patch) body[key] = patch[key] ?? null;
  }
  return body;
}

export function createApiClient(options: ApiOptions) {
  const base = options.baseUrl.replace(/\/+$/, '');
  const fetchFn = options.fetchFn ?? fetch;

  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    for (let attempt = 0; attempt < 2; attempt++) {
      let token: string | null;
      try {
        token = await options.getToken(attempt === 1);
      } catch {
        throw new ApiError(0, 'network', 'Could not reach the sign-in service');
      }
      if (!token) throw new ApiError(401, 'unauthorized', 'Not signed in');

      let res: Response;
      try {
        res = await fetchFn(`${base}${path}`, {
          method,
          headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      } catch {
        throw new ApiError(0, 'network', 'Network request failed');
      }
      // An expired token is the usual cause of a 401: fetch a fresh one and try once more.
      if (res.status === 401 && attempt === 0) continue;

      const data = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
      if (!res.ok) {
        throw new ApiError(res.status, data?.error?.code ?? 'error', data?.error?.message ?? `Request failed (${res.status})`);
      }
      return data as T;
    }
    throw new ApiError(401, 'unauthorized', 'Not signed in');
  }

  return {
    async listItems(): Promise<Item[]> {
      return (await request<{ items: Item[] }>('GET', '/api/items')).items;
    },
    async createItems(items: NewItem[]): Promise<Item[]> {
      return (await request<{ items: Item[] }>('POST', '/api/items', { items: items.map(toNewItemBody) })).items;
    },
    async patchItem(id: string, patch: Partial<Item>): Promise<Item> {
      return (await request<{ item: Item }>('PATCH', `/api/items/${encodeURIComponent(id)}`, toPatchBody(patch))).item;
    },
    async removeItem(id: string, how: 'consumed' | 'discarded', reason?: string): Promise<Item> {
      const trimmed = reason?.trim();
      const body = trimmed ? { how, reason: trimmed } : { how };
      return (await request<{ item: Item }>('POST', `/api/items/${encodeURIComponent(id)}/remove`, body)).item;
    },
    async getSettings(): Promise<{ notifications: boolean }> {
      return request('GET', '/api/settings');
    },
    async putSettings(notifications: boolean): Promise<{ notifications: boolean }> {
      return request('PUT', '/api/settings', { notifications });
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
