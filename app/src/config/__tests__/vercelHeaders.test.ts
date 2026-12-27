import { describe, expect, it } from '@jest/globals';
import vercelJson from '../../../vercel.json';

type Header = { key: string; value: string };
type Config = {
  git?: { deploymentEnabled?: Record<string, boolean> };
  rewrites?: { source: string; destination: string }[];
  headers?: { source: string; headers: Header[] }[];
};

const config: Config = vercelJson as Config;

const allPages = (): Record<string, string> => {
  const rule = (config.headers ?? []).find((h) => h.source === '/(.*)');
  return Object.fromEntries((rule?.headers ?? []).map((h) => [h.key.toLowerCase(), h.value]));
};

describe('frontend security headers (app/vercel.json)', () => {
  it('applies one header rule to every path', () => {
    expect((config.headers ?? []).filter((h) => h.source === '/(.*)')).toHaveLength(1);
  });

  it('stops MIME sniffing and framing, and limits the referrer', () => {
    const h = allPages();
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
  });

  it('denies powerful browser features the app does not use, and keeps camera and microphone for itself', () => {
    const policy = allPages()['permissions-policy'] ?? '';
    expect(policy).toContain('geolocation=()');
    expect(policy).toContain('payment=()');
    expect(policy).toContain('usb=()');
    // Receipt photos and the voice feature need these two; never allow other origins.
    expect(policy).toContain('camera=(self)');
    expect(policy).toContain('microphone=(self)');
    expect(policy).not.toMatch(/camera=\*|microphone=\*/);
  });

  it('does not set a Content-Security-Policy (the Expo web export needs its own test first)', () => {
    expect(allPages()['content-security-policy']).toBeUndefined();
  });

  it('keeps main from deploying automatically, and keeps the single-page rewrite', () => {
    expect(config.git?.deploymentEnabled?.main).toBe(false);
    expect(config.rewrites).toEqual([{ source: '/(.*)', destination: '/index.html' }]);
  });
});
