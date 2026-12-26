import type { VercelRequest, VercelResponse } from '@vercel/node';

import { createJwtAuthenticator } from './auth.js';
import { createPgDb } from './db.js';
import { createRoute, type Deps } from './handler.js';
import { header, type ApiRequest, type ApiResponse } from './http.js';
import { makeRepo } from './repo.js';
import type { RouteFn } from './routes.js';

let cached: Deps | undefined;

/** Built lazily so a missing variable returns a clean 500 instead of crashing the function at import. */
function getDeps(): Deps {
  if (cached) return cached;
  const databaseUrl = process.env.DATABASE_URL;
  const authUrl = process.env.NEON_AUTH_URL;
  if (!databaseUrl || !authUrl) throw new Error('Server is not configured (DATABASE_URL / NEON_AUTH_URL)');
  cached = { auth: createJwtAuthenticator(authUrl), db: createPgDb(databaseUrl), makeRepo };
  return cached;
}

function allowedOrigin(req: ApiRequest): string | undefined {
  const origin = header(req, 'origin');
  const allowed = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return origin && allowed.includes(origin) ? origin : undefined;
}

function send(res: VercelResponse, out: ApiResponse, origin: string | undefined) {
  for (const [k, v] of Object.entries(out.headers ?? {})) res.setHeader(k, v);
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  if (out.body === undefined) res.status(out.status).end();
  else res.status(out.status).json(out.body);
}

/** Adapts route functions to a Vercel serverless function. */
export function vercelHandler(methods: Partial<Record<string, RouteFn>>) {
  return async (vreq: VercelRequest, res: VercelResponse) => {
    const req: ApiRequest = { method: vreq.method ?? 'GET', query: vreq.query, body: vreq.body, headers: vreq.headers };
    const origin = allowedOrigin(req);

    if (req.method === 'OPTIONS') {
      if (origin) {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        res.setHeader('Access-Control-Max-Age', '600');
      }
      return send(res, { status: origin ? 204 : 403 }, origin);
    }

    let deps: Deps;
    try {
      deps = getDeps();
    } catch (err) {
      console.error(err instanceof Error ? err.message : 'config error');
      return send(res, { status: 500, body: { error: { code: 'not_configured', message: 'Server is not configured' } } }, origin);
    }
    return send(res, await createRoute(deps, methods)(req), origin);
  };
}
