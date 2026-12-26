/**
 * Backend configuration. Both URLs are public addresses (they ship inside the app by design); never put a
 * secret, database connection string or API key in an EXPO_PUBLIC_* variable.
 *
 * When either URL is missing the app keeps its original behaviour: data and the account stay on the device.
 */
const trim = (v: string | undefined) => (v ?? '').trim().replace(/\/+$/, '');

/** Base URL of the Vercel backend, e.g. https://freshloop-api.vercel.app */
export const API_URL = trim(process.env.EXPO_PUBLIC_API_URL);

/** Neon Auth base URL, e.g. https://ep-xxx.neonauth.<region>.aws.neon.tech/neondb/auth */
export const NEON_AUTH_URL = trim(process.env.EXPO_PUBLIC_NEON_AUTH_URL);

/**
 * Origin sent to Neon Auth from native builds (browsers send their own). It must be one of the auth
 * instance's trusted origins; localhost is allowed on development branches.
 */
export const AUTH_ORIGIN = trim(process.env.EXPO_PUBLIC_AUTH_ORIGIN) || 'http://localhost:8081';

export const backendConfigured = () => Boolean(API_URL && NEON_AUTH_URL);
