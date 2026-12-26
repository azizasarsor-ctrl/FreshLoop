import type { VercelRequest, VercelResponse } from '@vercel/node';

/** Unauthenticated liveness check. Deliberately touches neither the database nor any secret. */
export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true });
}
