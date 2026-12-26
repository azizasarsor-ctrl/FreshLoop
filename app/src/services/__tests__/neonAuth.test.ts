import { describe, expect, it, jest } from '@jest/globals';

import { AuthError, classifyAuthError, createNeonAuth, jwtExpiryMs } from '../neonAuth';

/** A typed stand-in for fetch: the first argument is the URL, the second the request init. */
const mockFetch = () => jest.fn<(url: string, init?: any) => Promise<any>>();

const BASE = 'https://auth.example.test/neondb/auth';

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (exp: number) => `${b64({ alg: 'EdDSA' })}.${b64({ sub: 'u', exp })}.sig`;

function reply(status: number, body: unknown = {}, headers: Record<string, string> = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
    json: async () => body,
  } as unknown as Response;
}

describe('jwtExpiryMs', () => {
  it('reads exp in milliseconds and tolerates garbage', () => {
    expect(jwtExpiryMs(jwt(2000))).toBe(2_000_000);
    expect(jwtExpiryMs('not-a-jwt')).toBeUndefined();
    expect(jwtExpiryMs('a.%%%.c')).toBeUndefined();
  });
});

describe('classifyAuthError', () => {
  it('maps Better Auth responses to app-level kinds', () => {
    expect(classifyAuthError(401, { code: 'INVALID_EMAIL_OR_PASSWORD' })).toBe('invalid_credentials');
    expect(classifyAuthError(422, { code: 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' })).toBe('email_taken');
    expect(classifyAuthError(400, { code: 'PASSWORD_TOO_SHORT' })).toBe('weak_password');
    expect(classifyAuthError(500, null)).toBe('unknown');
  });
});

describe('createNeonAuth', () => {
  it('signs in with the documented endpoint, sends the origin and includes cookies', async () => {
    const fetchFn = mockFetch().mockResolvedValue(reply(200));
    await createNeonAuth({ baseUrl: BASE, origin: 'http://localhost:8081', fetchFn }).signIn('a@b.co', 'secret-pass');
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe(`${BASE}/sign-in/email`);
    expect(init).toMatchObject({ method: 'POST', credentials: 'include' });
    expect(init.headers).toMatchObject({ Origin: 'http://localhost:8081', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({ email: 'a@b.co', password: 'secret-pass' });
  });

  it('signs up with a display name derived from the email', async () => {
    const fetchFn = mockFetch().mockResolvedValue(reply(200));
    await createNeonAuth({ baseUrl: BASE, fetchFn }).signUp('dana@x.co', 'secret-pass');
    expect(fetchFn.mock.calls[0]![0]).toBe(`${BASE}/sign-up/email`);
    expect(JSON.parse(fetchFn.mock.calls[0]![1].body)).toMatchObject({ email: 'dana@x.co', name: 'dana' });
  });

  it('throws typed errors for bad credentials, existing accounts and a dead network', async () => {
    const wrong = createNeonAuth({ baseUrl: BASE, fetchFn: mockFetch().mockResolvedValue(reply(401, { code: 'INVALID_EMAIL_OR_PASSWORD', message: 'x' })) });
    await expect(wrong.signIn('a@b.co', 'bad')).rejects.toMatchObject({ kind: 'invalid_credentials' });
    const taken = createNeonAuth({ baseUrl: BASE, fetchFn: mockFetch().mockResolvedValue(reply(422, { code: 'USER_ALREADY_EXISTS' })) });
    await expect(taken.signUp('a@b.co', 'secret-pass')).rejects.toMatchObject({ kind: 'email_taken' });
    const down = createNeonAuth({ baseUrl: BASE, fetchFn: mockFetch().mockRejectedValue(new TypeError('Network request failed')) });
    await expect(down.signIn('a@b.co', 'x')).rejects.toBeInstanceOf(AuthError);
    await expect(down.signIn('a@b.co', 'x')).rejects.toMatchObject({ kind: 'network' });
  });

  it('reads the JWT from the set-auth-jwt header and caches it until shortly before it expires', async () => {
    let clock = 1_000_000;
    const token = jwt(1_000 + 900); // expires at 1_900_000 ms
    const fetchFn = mockFetch().mockResolvedValue(reply(200, {}, { 'set-auth-jwt': token }));
    const auth = createNeonAuth({ baseUrl: BASE, fetchFn, now: () => clock });

    expect(await auth.getToken()).toBe(token);
    expect(await auth.getToken()).toBe(token);
    expect(fetchFn).toHaveBeenCalledTimes(1);

    clock = 1_900_000 - 30_000; // inside the 60 s refresh margin
    await auth.getToken();
    expect(fetchFn).toHaveBeenCalledTimes(2);

    await auth.getToken(true); // forced
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(fetchFn.mock.calls[0]![0]).toBe(`${BASE}/get-session`);
  });

  it('returns null when there is no session, and propagates a network failure', async () => {
    expect(await createNeonAuth({ baseUrl: BASE, fetchFn: mockFetch().mockResolvedValue(reply(401)) }).getToken()).toBeNull();
    expect(await createNeonAuth({ baseUrl: BASE, fetchFn: mockFetch().mockResolvedValue(reply(200, {}, {})) }).getToken()).toBeNull();
    const down = createNeonAuth({ baseUrl: BASE, fetchFn: mockFetch().mockRejectedValue(new TypeError('offline')) });
    await expect(down.getToken()).rejects.toMatchObject({ kind: 'network' });
  });

  it('forgets the cached token on sign-out and never throws because of the network', async () => {
    const token = jwt(9_999_999_999);
    const fetchFn = mockFetch().mockResolvedValueOnce(reply(200, {}, { 'set-auth-jwt': token }));
    const auth = createNeonAuth({ baseUrl: BASE, fetchFn });
    await auth.getToken();
    fetchFn.mockRejectedValueOnce(new TypeError('offline')); // sign-out request fails
    await expect(auth.signOut()).resolves.toBeUndefined();
    fetchFn.mockResolvedValueOnce(reply(401));
    expect(await auth.getToken()).toBeNull();
  });
});
