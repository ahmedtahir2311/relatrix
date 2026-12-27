import { promises as dns } from 'dns';
import { BadRequestException } from '@nestjs/common';
import { allowsLocalServers } from '../../config/env';
import { resolvePublicAddress } from './ssrf-guard';

/**
 * The address to dial for a host that a user gave. It may not lead into our
 * own network, except in development, where that network is the developer's.
 */
export async function resolveUserHost(host: string): Promise<string> {
  if (!allowsLocalServers) return resolvePublicAddress(host);
  return dns.lookup(host.trim()).then(
    (r) => r.address,
    () => {
      throw new BadRequestException(`Could not resolve host "${host}"`);
    },
  );
}
