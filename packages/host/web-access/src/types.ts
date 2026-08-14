/** Browser-safe vocabulary projected by the Host for one Web page request. */

/**
 * Access granted to one browser request. `local` is a direct loopback page,
 * `authenticated` is a remote page accepted by an authenticator, and
 * `remote` is an unauthenticated deployment-defined remote page.
 */
export type WebAccessLevel = 'local' | 'authenticated' | 'remote'

/**
 * Test whether a normalized URL hostname names the local loopback authority.
 * @param hostname - WHATWG URL hostname; IPv6 literals retain brackets.
 * @returns true for localhost, IPv6 loopback, or any IPv4 address in 127/8.
 */
export function isLoopbackHostname(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '[::1]') return true
  const parts = hostname.split('.')
  return parts.length === 4
    && parts[0] === '127'
    && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
}
