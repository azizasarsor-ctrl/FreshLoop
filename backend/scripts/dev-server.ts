/**
 * Local dev server: runs the same Vercel handlers in plain Node, so `vercel dev` (which needs symlink
 * permission on Windows) is not required. For local testing only; production runs on Vercel.
 *
 *   DATABASE_URL and NEON_AUTH_URL come from the environment (never from a file in the repo).
 *   npm run dev                -> http://127.0.0.1:3000  (this computer only)
 *   HOST=0.0.0.0 npm run dev   -> reachable from a phone on the same Wi-Fi (trusted networks only)
 *   PORT=4000 npm run dev      -> another port
 *
 * Logging is limited to "METHOD /path -> status". Headers, tokens and bodies are never logged.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

import health from '../api/health.js';
import itemById from '../api/items/[id].js';
import removeItem from '../api/items/[id]/remove.js';
import items from '../api/items/index.js';
import me from '../api/me.js';
import settings from '../api/settings.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (req: any, res: any) => unknown;
type Route = { pattern: RegExp; params: string[]; handler: Handler };

const routes: Route[] = [
  { pattern: /^\/api\/health$/, params: [], handler: health as Handler },
  { pattern: /^\/api\/me$/, params: [], handler: me as Handler },
  { pattern: /^\/api\/settings$/, params: [], handler: settings as Handler },
  { pattern: /^\/api\/items$/, params: [], handler: items as Handler },
  { pattern: /^\/api\/items\/([^/]+)$/, params: ['id'], handler: itemById as Handler },
  { pattern: /^\/api\/items\/([^/]+)\/remove$/, params: ['id'], handler: removeItem as Handler },
];

const MAX_BODY = 1_000_000;

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('too_large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** Gives a Node response the two helpers Vercel adds: status() and json(). */
function shim(res: ServerResponse) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = res as any;
  r.status = (code: number) => {
    res.statusCode = code;
    return r;
  };
  r.json = (body: unknown) => {
    if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
    return r;
  };
  return r;
}

function fail(res: ServerResponse, status: number, code: string, message: string) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: { code, message } }));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const method = req.method ?? 'GET';
  res.on('finish', () => console.log(`${method} ${url.pathname} -> ${res.statusCode}`));

  // Same response headers that vercel.json sets for /api/*.
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  let match: RegExpExecArray | null = null;
  const route = routes.find((r) => (match = r.pattern.exec(url.pathname)) !== null);
  if (!route || !match) return fail(res, 404, 'not_found', 'No such route');

  const query: Record<string, string> = Object.fromEntries(url.searchParams);
  route.params.forEach((name, i) => {
    query[name] = decodeURIComponent((match as unknown as RegExpExecArray)[i + 1] ?? '');
  });

  let body: unknown;
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    try {
      const raw = await readBody(req);
      if (raw) body = (req.headers['content-type'] ?? '').includes('json') ? JSON.parse(raw) : raw;
    } catch (err) {
      const tooLarge = err instanceof Error && err.message === 'too_large';
      return fail(res, tooLarge ? 413 : 400, 'invalid_request', tooLarge ? 'Body too large' : 'Body is not valid JSON');
    }
  }

  try {
    await route.handler({ method, url: req.url, query, body, headers: req.headers }, shim(res));
  } catch (err) {
    console.error(err instanceof Error ? err.message : 'handler error');
    if (!res.headersSent) fail(res, 500, 'internal', 'Something went wrong');
  }
});

const port = Number(process.env.PORT ?? 3000);
// Loopback only by default, so the API is not exposed to the local network. HOST=0.0.0.0 opts in (phone testing).
const host = process.env.HOST ?? '127.0.0.1';
server.listen(port, host, () => {
  const configured = Boolean(process.env.DATABASE_URL && process.env.NEON_AUTH_URL);
  console.log(`FreshLoop dev API listening on http://${host}:${port}`);
  console.log(configured ? 'DATABASE_URL and NEON_AUTH_URL are set.' : 'WARNING: DATABASE_URL / NEON_AUTH_URL are not set; data routes will return 500.');
});
