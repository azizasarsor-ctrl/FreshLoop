import type { Authenticator } from './auth.js';
import type { Db, Tx } from './db.js';
import { HttpError, header, json, type ApiRequest, type ApiResponse } from './http.js';
import type { Repo } from './repo.js';
import type { RouteFn } from './routes.js';

export interface Deps {
  auth: Authenticator;
  db: Db;
  makeRepo: (tx: Tx) => Repo;
}

const SECURITY_HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

/**
 * Wraps a set of per-method route functions: checks the method, authenticates the caller, runs the
 * route inside one user-scoped transaction, and turns errors into JSON without leaking internals.
 */
export function createRoute(deps: Deps, methods: Partial<Record<string, RouteFn>>) {
  return async function handle(req: ApiRequest): Promise<ApiResponse> {
    try {
      const fn = methods[req.method.toUpperCase()];
      if (!fn) {
        const res = json(405, { error: { code: 'method_not_allowed', message: 'Method not allowed' } });
        res.headers = { ...SECURITY_HEADERS, Allow: Object.keys(methods).join(', ') };
        return res;
      }
      const userId = await deps.auth.authenticate(header(req, 'authorization'));
      const res = await deps.db.withUser(userId, async (tx) => {
        const repo = deps.makeRepo(tx);
        const householdId = await repo.ensureHousehold(userId);
        return fn({ req, userId, householdId, repo });
      });
      return { ...res, headers: { ...SECURITY_HEADERS, ...res.headers } };
    } catch (err) {
      if (err instanceof HttpError) {
        return {
          status: err.status,
          body: { error: { code: err.code, message: err.message } },
          headers: SECURITY_HEADERS,
        };
      }
      // Log the class and message only: never the request body, headers or connection details.
      console.error('Unhandled API error:', err instanceof Error ? err.message : 'unknown');
      return {
        status: 500,
        body: { error: { code: 'internal_error', message: 'Something went wrong' } },
        headers: SECURITY_HEADERS,
      };
    }
  };
}
