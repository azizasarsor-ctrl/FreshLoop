/**
 * Minimal Neon Auth (Managed Better Auth) client over plain HTTP, following Neon's documented flow:
 *   POST {auth}/sign-up/email | /sign-in/email  -> sets a session cookie
 *   GET  {auth}/get-session                     -> the JWT is returned in the `set-auth-jwt` response header
 * The JWT (valid ~15 minutes) is what the backend verifies. The session cookie lives in the platform's
 * cookie jar; the app never stores the password or a long-lived token itself.
 */
export type AuthErrorKind = 'invalid_credentials' | 'email_taken' | 'weak_password' | 'network' | 'unknown';

export class AuthError extends Error {
  constructor(public readonly kind: AuthErrorKind, message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

/** What the clients need from fetch. The platform's fetch satisfies it; tests pass a stub. */
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface NeonAuthOptions {
  baseUrl: string;
  /** Sent as the Origin header (native builds only; browsers send their own). */
  origin?: string;
  fetchFn?: FetchLike;
  now?: () => number;
}

export interface NeonAuth {
  signUp(email: string, password: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** A valid JWT, or null when nobody is signed in. Throws AuthError('network') when the service is unreachable. */
  getToken(forceRefresh?: boolean): Promise<string | null>;
}

const REFRESH_MARGIN_MS = 60_000;
const FALLBACK_LIFETIME_MS = 5 * 60_000;

/** Reads the expiry from a JWT payload only to schedule a refresh; the backend does the real verification. */
export function jwtExpiryMs(token: string): number | undefined {
  try {
    const part = token.split('.')[1];
    if (!part) return undefined;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '='))) as { exp?: unknown };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

export function classifyAuthError(status: number, body: { code?: unknown; message?: unknown } | null): AuthErrorKind {
  const code = String(body?.code ?? '').toUpperCase();
  const message = String(body?.message ?? '').toLowerCase();
  if (code.includes('ALREADY_EXISTS') || message.includes('already exists')) return 'email_taken';
  if (code.includes('PASSWORD_TOO') || message.includes('password too')) return 'weak_password';
  if (status === 401 || code.includes('INVALID_EMAIL_OR_PASSWORD') || code.includes('INVALID_PASSWORD')) {
    return 'invalid_credentials';
  }
  return 'unknown';
}

export function createNeonAuth(options: NeonAuthOptions): NeonAuth {
  const base = options.baseUrl.replace(/\/+$/, '');
  const fetchFn = options.fetchFn ?? fetch;
  const now = options.now ?? Date.now;
  let cache: { token: string; expiresAt: number } | null = null;

  const headers = (json: boolean): Record<string, string> => ({
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(options.origin ? { Origin: options.origin } : {}),
  });

  async function send(path: string, init: RequestInit): Promise<Response> {
    try {
      return await fetchFn(`${base}${path}`, { credentials: 'include', ...init });
    } catch {
      throw new AuthError('network', 'Could not reach the sign-in service');
    }
  }

  async function post(path: string, body: unknown) {
    const res = await send(path, { method: 'POST', headers: headers(true), body: JSON.stringify(body) });
    const data = (await res.json().catch(() => null)) as { code?: unknown; message?: unknown } | null;
    if (!res.ok) {
      throw new AuthError(classifyAuthError(res.status, data), typeof data?.message === 'string' ? data.message : `Sign-in failed (${res.status})`);
    }
  }

  return {
    async signUp(email, password) {
      cache = null;
      await post('/sign-up/email', { email, password, name: email.split('@')[0] || 'FreshLoop user' });
    },

    async signIn(email, password) {
      cache = null;
      await post('/sign-in/email', { email, password });
    },

    async signOut() {
      cache = null;
      try {
        await post('/sign-out', {});
      } catch {
        // Signing out locally must never fail because the network did.
      }
    },

    async getToken(forceRefresh = false) {
      if (!forceRefresh && cache && cache.expiresAt - now() > REFRESH_MARGIN_MS) return cache.token;
      const res = await send('/get-session', { method: 'GET', headers: headers(false) });
      const token = res.ok ? res.headers.get('set-auth-jwt') : null;
      if (!token) {
        cache = null;
        return null;
      }
      cache = { token, expiresAt: jwtExpiryMs(token) ?? now() + FALLBACK_LIFETIME_MS };
      return token;
    },
  };
}
