/**
 * Trusted origins for privileged CMS mutations (CMS03-D1-R, CMS03-D2).
 *
 * Only the explicitly configured administrative origin derived from
 * `BETTER_AUTH_URL` is trusted. The separate public-site origin
 * (`NEXT_PUBLIC_SITE_URL`) is deliberately NOT trusted for privileged CMS
 * mutations, even though Better Auth's global trusted-origin configuration
 * (in `server/auth.ts`, unchanged here) may still list it for auth flows.
 * In production only a real HTTPS, non-loopback BETTER_AUTH_URL is trusted;
 * if it is missing or malformed the allowlist is empty and mutations fail
 * closed. Local development keeps compatibility via the explicit loopback
 * origin and the request-derived serving origin (never forwarded headers).
 */

import { env } from '@/server/env';

const DEV_ORIGIN = 'http://localhost:3000';
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];

function normalized(value: string | undefined, production: boolean): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.username || parsed.password || parsed.origin === 'null') return null;
    if (production && (parsed.protocol !== 'https:' || LOOPBACK.includes(parsed.hostname))) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Caddy preserves the real Host header (deploy/Caddyfile), so the deployed
 * serving host equals BETTER_AUTH_URL. Forwarded headers such as
 * `x-forwarded-host` are deliberately never consulted here.
 */
export function trustedMutationOrigins(servingOrigin: string): readonly string[] {
  const production = env.NODE_ENV === 'production';
  const trusted = new Set<string>();
  // Administrative origin ONLY. NEXT_PUBLIC_SITE_URL is never added here.
  const adminOrigin = normalized(env.BETTER_AUTH_URL, production);
  if (adminOrigin) trusted.add(adminOrigin);
  if (!production) {
    const dev = normalized(DEV_ORIGIN, false);
    if (dev) trusted.add(dev);
    // Dev-only fallback: the local serving origin keeps single-host and test
    // setups working. Production must rely on the explicit env allowlist and
    // never trusts a client-controlled/forwarded host.
    const serving = normalized(servingOrigin, false);
    if (serving) trusted.add(serving);
  }
  return [...trusted];
}
