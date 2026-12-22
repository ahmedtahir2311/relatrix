import { isIP } from 'net';
import { promises as dns } from 'dns';
import { BadRequestException } from '@nestjs/common';

// Hostnames that never resolve through DNS but still point at sensitive
// infrastructure (cloud metadata endpoints reachable by name on some hosts).
const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.goog',
]);

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true; // unparsable — fail closed
  }
  const [a, b] = parts;
  if (a === 0) return true; // "this" network
  if (a === 10) return true; // RFC1918
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local, incl. cloud metadata (169.254.169.254)
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT (RFC6598)
  if (a === 192 && b === 0) return true; // IETF protocol assignments, 192.0.0.0/24 and 192.0.2.0/24
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking (RFC2544), often internal
  if (a >= 224) return true; // multicast + reserved
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::') return true; // loopback / unspecified
  if (/^fe[89ab]/.test(lower)) return true; // link-local, fe80::/10
  if (/^fe[c-f]/.test(lower)) return true; // site-local (deprecated), fec0::/10
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // unique local, fc00::/7
  if (lower.startsWith('ff')) return true; // multicast
  // NAT64 and 6to4 carry an IPv4 address that a gateway may route to the
  // internal network; nobody needs them to reach a hosted database
  if (lower.startsWith('64:ff9b:') || lower.startsWith('2002:')) return true;
  if (lower.startsWith('::')) {
    // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d): check
    // the embedded IPv4 address; anything else under :: fails closed
    const v4 = lower.replace(/^::(ffff:)?/, '');
    return isIP(v4) === 4 ? isPrivateIPv4(v4) : true;
  }
  return false;
}

/**
 * Resolves the host and returns the address to dial, after checking every
 * address it resolves to. Drivers must connect to this address, not to the
 * name: resolving the name again would let a DNS server answer with a public
 * address for the check and a private one for the connection (DNS rebinding).
 */
export async function resolvePublicAddress(host: string): Promise<string> {
  const addresses = await checkedAddresses(host);
  return addresses[0].address;
}

/**
 * Rejects hosts that resolve to loopback/private/link-local/reserved
 * addresses (including the 169.254.169.254 cloud metadata endpoint), so a
 * "test my DB connection" request can't be used to make the server reach
 * into internal infrastructure. Every entry point that opens a connection to
 * a user-supplied host (saved connections, probes, direct-seed/apply) must
 * call this before dialing out.
 */
export async function assertPublicHost(host: string): Promise<void> {
  await checkedAddresses(host);
}

async function checkedAddresses(host: string): Promise<Array<{ address: string; family: number }>> {
  const trimmed = host.trim().toLowerCase();

  if (BLOCKED_HOSTNAMES.has(trimmed)) {
    throw new BadRequestException(`Refusing to connect to "${host}": not an allowed host`);
  }

  const literalVersion = isIP(trimmed);
  const addresses = literalVersion
    ? [{ address: trimmed, family: literalVersion }]
    : await dns.lookup(trimmed, { all: true }).catch(() => {
        throw new BadRequestException(`Could not resolve host "${host}"`);
      });

  if (addresses.length === 0) {
    throw new BadRequestException(`Could not resolve host "${host}"`);
  }

  for (const { address, family } of addresses) {
    const blocked = family === 4 ? isPrivateIPv4(address) : isPrivateIPv6(address);
    if (blocked) {
      throw new BadRequestException(
        `Refusing to connect to "${host}": resolves to a private or internal address`,
      );
    }
  }
  return addresses;
}
