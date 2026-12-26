import { SignJWT, generateKeyPair, type KeyLike } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';

import { createJwtAuthenticator } from '../lib/auth.js';
import { HttpError } from '../lib/http.js';

const AUTH_URL = 'https://ep-test.neonauth.example.neon.tech/neondb/auth';
const ORIGIN = 'https://ep-test.neonauth.example.neon.tech';
const USER = '860dc360-609f-4b7d-9e70-ec93fe6414d3';

let good: { publicKey: KeyLike; privateKey: KeyLike };
let other: { publicKey: KeyLike; privateKey: KeyLike };

beforeAll(async () => {
  good = await generateKeyPair('EdDSA');
  other = await generateKeyPair('EdDSA');
});

const sign = (key: KeyLike | Uint8Array, claims: { sub?: string; iss?: string; aud?: string; exp?: string | number; alg?: string } = {}) => {
  let jwt = new SignJWT({}).setProtectedHeader({ alg: claims.alg ?? 'EdDSA', kid: 'k1' }).setIssuedAt();
  if (claims.sub !== '') jwt = jwt.setSubject(claims.sub ?? USER);
  return jwt
    .setIssuer(claims.iss ?? ORIGIN)
    .setAudience(claims.aud ?? ORIGIN)
    .setExpirationTime(claims.exp ?? '15m')
    .sign(key);
};

const authenticator = () => createJwtAuthenticator(AUTH_URL, async () => good.publicKey);
const rejects = async (header: string | undefined) => {
  const err = await authenticator().authenticate(header).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(HttpError);
  expect((err as HttpError).status).toBe(401);
};

describe('createJwtAuthenticator', () => {
  it('returns the user id for a valid token', async () => {
    const token = await sign(good.privateKey);
    await expect(authenticator().authenticate(`Bearer ${token}`)).resolves.toBe(USER);
  });

  it('rejects a missing, empty or malformed header', async () => {
    await rejects(undefined);
    await rejects('');
    await rejects('Bearer');
    await rejects('Bearer not-a-jwt');
    await rejects('Basic abc.def.ghi');
  });

  it('rejects a token signed with a different key', async () => {
    await rejects(`Bearer ${await sign(other.privateKey)}`);
  });

  it('rejects a wrong issuer, wrong audience and an expired token', async () => {
    await rejects(`Bearer ${await sign(good.privateKey, { iss: 'https://evil.example' })}`);
    await rejects(`Bearer ${await sign(good.privateKey, { aud: 'https://evil.example' })}`);
    await rejects(`Bearer ${await sign(good.privateKey, { exp: Math.floor(Date.now() / 1000) - 60 })}`);
  });

  it('rejects an HS256 token (algorithm confusion)', async () => {
    const secret = new TextEncoder().encode('a-shared-secret-that-is-long-enough-123');
    await rejects(`Bearer ${await sign(secret, { alg: 'HS256' })}`);
  });

  it('rejects an unsigned alg=none token, with an empty or a dummy signature', async () => {
    const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const claims = { sub: USER, iss: ORIGIN, aud: ORIGIN, exp: Math.floor(Date.now() / 1000) + 900 };
    for (const alg of ['none', 'None', 'NONE']) {
      const head = b64({ alg, typ: 'JWT' });
      await rejects(`Bearer ${head}.${b64(claims)}.`); // empty signature (what the smoke script sends)
      await rejects(`Bearer ${head}.${b64(claims)}.AAAA`); // dummy signature
      await rejects(`Bearer ${head}.${b64(claims)}`); // no signature segment at all
    }
  });

  it('rejects a token with no subject or a non-uuid subject', async () => {
    await rejects(`Bearer ${await sign(good.privateKey, { sub: '' })}`);
    await rejects(`Bearer ${await sign(good.privateKey, { sub: "1'; drop table households;--" })}`);
  });
});
