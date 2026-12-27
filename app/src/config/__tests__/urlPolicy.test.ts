import { describe, expect, it } from '@jest/globals';

import { isAllowedBackendUrl } from '../urlPolicy';

describe('isAllowedBackendUrl', () => {
  it('accepts https addresses in every build', () => {
    for (const dev of [true, false]) {
      expect(isAllowedBackendUrl('https://freshloop-backend.vercel.app', dev)).toBe(true);
      expect(isAllowedBackendUrl('https://ep-x.neonauth.eu-central-1.aws.neon.tech/neondb/auth', dev)).toBe(true);
      expect(isAllowedBackendUrl('HTTPS://Example.COM:8443/api', dev)).toBe(true);
    }
  });

  it('refuses plain http to a public host, so a token never travels unencrypted', () => {
    for (const dev of [true, false]) {
      expect(isAllowedBackendUrl('http://freshloop-backend.vercel.app', dev)).toBe(false);
      expect(isAllowedBackendUrl('http://example.com', dev)).toBe(false);
      expect(isAllowedBackendUrl('http://8.8.8.8:3000', dev)).toBe(false);
    }
  });

  it('allows plain http for this machine in every build', () => {
    for (const dev of [true, false]) {
      expect(isAllowedBackendUrl('http://localhost:3000', dev)).toBe(true);
      expect(isAllowedBackendUrl('http://127.0.0.1:3000/api', dev)).toBe(true);
      expect(isAllowedBackendUrl('http://[::1]:3000', dev)).toBe(true);
      expect(isAllowedBackendUrl('http://api.localhost', dev)).toBe(true);
    }
  });

  it('allows plain http to a private LAN address only in a development build', () => {
    for (const host of ['192.168.68.112:3000', '10.20.6.255', '172.16.0.4', '172.31.255.1']) {
      expect(isAllowedBackendUrl(`http://${host}`, true)).toBe(true);
      expect(isAllowedBackendUrl(`http://${host}`, false)).toBe(false);
    }
    // 172.32.x.x is not a private range.
    expect(isAllowedBackendUrl('http://172.32.0.1', true)).toBe(false);
  });

  it('is not fooled by look-alike host names', () => {
    expect(isAllowedBackendUrl('http://localhost.evil.com', true)).toBe(false);
    expect(isAllowedBackendUrl('http://127.0.0.1.evil.com', true)).toBe(false);
    expect(isAllowedBackendUrl('http://evil.com/localhost', true)).toBe(false);
    expect(isAllowedBackendUrl('http://192.168.1.1.evil.com', true)).toBe(false);
  });

  it('refuses an address that carries a user name or password', () => {
    expect(isAllowedBackendUrl('https://user:pw@example.com', false)).toBe(false);
    expect(isAllowedBackendUrl('https://localhost@evil.com', false)).toBe(false);
    expect(isAllowedBackendUrl('http://localhost:3000@evil.com', true)).toBe(false);
  });

  it('refuses other schemes, empty values and garbage', () => {
    for (const bad of ['', '   ', 'example.com', 'ftp://example.com', 'javascript:alert(1)', 'file:///etc/passwd', 'https://', 'https:// space.com', '//example.com']) {
      expect(isAllowedBackendUrl(bad, true)).toBe(false);
    }
  });
});
