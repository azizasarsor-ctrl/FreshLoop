/**
 * Which backend addresses the app may send a sign-in token to.
 *
 * The token travels in the Authorization header of every API call, so the address must be encrypted (https).
 * Plain http is accepted only for the machine itself (localhost, 127.0.0.1, ::1 and *.localhost) and, in
 * development builds only, for private LAN addresses so a phone can reach the API on the developer's PC.
 *
 * Parsed with a regular expression instead of `URL`, whose host properties are not implemented in every
 * React Native runtime. An address with user:password@ in it is never accepted.
 */
const ORIGIN = /^(https?):\/\/([^/?#@\s]+)(?:[/?#]|$)/i;
const HOST_AND_PORT = /^(\[[0-9a-f:.]+\]|[^:[\]]+)(?::(\d{1,5}))?$/i;
const PRIVATE_LAN = /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;

function isLoopback(host: string): boolean {
  return host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '[::1]';
}

export function isAllowedBackendUrl(raw: string, dev: boolean): boolean {
  const origin = ORIGIN.exec(raw.trim());
  if (!origin) return false;
  const hostAndPort = HOST_AND_PORT.exec(origin[2]!);
  if (!hostAndPort) return false;
  const host = hostAndPort[1]!.toLowerCase();
  if (origin[1]!.toLowerCase() === 'https') return true;
  return isLoopback(host) || (dev && PRIVATE_LAN.test(host));
}
