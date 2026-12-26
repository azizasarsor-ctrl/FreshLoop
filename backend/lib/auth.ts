import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

import { HttpError } from './http.js';

export interface Authenticator {
  /** Returns the signed-in user's id, or throws HttpError(401). */
  authenticate(authorizationHeader: string | undefined): Promise<string>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Verifies Neon Auth (Managed Better Auth) JWTs: EdDSA signature against the instance's JWKS,
 * issuer and audience both equal to the origin of the auth URL, and an unexpired token.
 * `getKey` is injectable so tests can use a locally generated key instead of the network.
 */
export function createJwtAuthenticator(authUrl: string, getKey?: JWTVerifyGetKey): Authenticator {
  const base = authUrl.replace(/\/+$/, '');
  const origin = new URL(base).origin;
  const keys = getKey ?? createRemoteJWKSet(new URL(`${base}/.well-known/jwks.json`));

  return {
    async authenticate(authorizationHeader) {
      const match = /^Bearer\s+([\w-]+\.[\w-]+\.[\w-]+)$/.exec(authorizationHeader ?? '');
      if (!match) throw new HttpError(401, 'unauthorized', 'Missing or malformed bearer token');
      try {
        const { payload } = await jwtVerify(match[1]!, keys, {
          algorithms: ['EdDSA'],
          issuer: origin,
          audience: origin,
        });
        const sub = payload.sub;
        if (typeof sub !== 'string' || !UUID.test(sub)) {
          throw new HttpError(401, 'unauthorized', 'Token has no valid subject');
        }
        return sub.toLowerCase();
      } catch (err) {
        if (err instanceof HttpError) throw err;
        throw new HttpError(401, 'unauthorized', 'Invalid or expired token');
      }
    },
  };
}
