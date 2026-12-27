import { isAllowedBackendUrl } from './urlPolicy';

/**
 * Backend configuration. Both URLs are public addresses (they ship inside the app by design); never put a
 * secret, database connection string or API key in an EXPO_PUBLIC_* variable.
 *
 * When either URL is missing, or is not an address a sign-in token may be sent to (see urlPolicy.ts), the
 * app keeps its original behaviour: data and the account stay on the device, and nothing is sent anywhere.
 */
const trim = (v: string | undefined) => (v ?? '').trim().replace(/\/+$/, '');
const isDev = typeof __DEV__ !== 'undefined' && __DEV__;

function accept(name: string, value: string): string {
  if (!value) return '';
  if (isAllowedBackendUrl(value, isDev)) return value;
  // Never echo the value: the point is that it is not trusted.
  console.warn(`${name} is ignored: it must be an https address (plain http is allowed only for localhost).`);
  return '';
}

/** Base URL of the Vercel backend, e.g. https://freshloop-api.vercel.app */
export const API_URL = accept('EXPO_PUBLIC_API_URL', trim(process.env.EXPO_PUBLIC_API_URL));

/** Neon Auth base URL, e.g. https://ep-xxx.neonauth.<region>.aws.neon.tech/neondb/auth */
export const NEON_AUTH_URL = accept('EXPO_PUBLIC_NEON_AUTH_URL', trim(process.env.EXPO_PUBLIC_NEON_AUTH_URL));

/**
 * Origin sent to Neon Auth from native builds (browsers send their own). It must be one of the auth
 * instance's trusted origins; localhost is allowed on development branches.
 */
export const AUTH_ORIGIN = trim(process.env.EXPO_PUBLIC_AUTH_ORIGIN) || 'http://localhost:8081';

export const backendConfigured = () => Boolean(API_URL && NEON_AUTH_URL);
