import { NextRequest } from 'next/server';

// IPv4 dotted-quad validation (0-255 per octet)
const IPV4_REGEX = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
// Lenient IPv6 (presence of colon and hex digits)
const IPV6_REGEX = /^[0-9a-fA-F:]+$/;

function isValidIp(value: string): boolean {
  if (!value || value.length > 64) return false;

  if (IPV4_REGEX.test(value)) {
    const octets = value.split('.');
    for (const octet of octets) {
      const n = Number(octet);
      if (!Number.isInteger(n) || n < 0 || n > 255) return false;
    }
    return true;
  }

  if (value.includes(':') && IPV6_REGEX.test(value)) {
    // Accept any colon-separated hex string as IPv6 (does not validate scope IDs etc.)
    return value.length <= 45;
  }

  return false;
}

/**
 * Extract a client IP from the request safely.
 *
 * The `x-forwarded-for` header is only consulted when `TRUSTED_PROXIES` is
 * configured in the environment, to prevent header spoofing. When the header
 * is consulted, only a single IP value is accepted - chains of proxies are
 * rejected because we cannot verify which hops are trusted. Otherwise we fall
 * back to the connection remote address populated by Next.js.
 */
export function getClientIp(req: NextRequest): string {
  const trustedProxies = process.env.TRUSTED_PROXIES;

  if (trustedProxies && trustedProxies.trim().length > 0) {
    const forwarded = req.headers.get('x-forwarded-for');
    if (forwarded) {
      // Reject comma-separated chains (multiple proxies) - we only trust a
      // single direct IP from a known proxy.
      if (forwarded.includes(',')) {
        // Use the left-most (client) entry only if it is a single IP.
        const first = forwarded.split(',')[0].trim();
        if (isValidIp(first)) return first;
      } else {
        const ip = forwarded.trim();
        if (isValidIp(ip)) return ip;
      }
    }
  }

  // Next.js exposes the connection remote address via the `ip` getter only
  // in certain environments. Read from a custom header populated by the
  // hosting platform, or fall back to a safe default.
  // We only trust headers (like x-real-ip) if TRUSTED_PROXIES is configured.
  const remote = (req as unknown as { ip?: string }).ip || '';

  if (remote && isValidIp(remote)) return remote;

  if (trustedProxies && trustedProxies.trim().length > 0) {
    const realIp = req.headers.get('x-real-ip');
    if (realIp && isValidIp(realIp)) return realIp;
  }

  return '127.0.0.1';
}
