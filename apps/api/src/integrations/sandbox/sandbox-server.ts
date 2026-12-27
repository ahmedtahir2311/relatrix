import { promises as dns } from 'dns';
import { isIP } from 'net';
import { BadRequestException } from '@nestjs/common';
import type { ClientConfig } from 'pg';
import { allowsLocalServers } from '../../config/env';
import { resolvePublicAddress } from '../target-db/ssrf-guard';

/** A PostgreSQL server that throwaway databases are made on, and its superuser. */
export interface SandboxServer {
  host: string;
  /** What to dial. For a user's server this is the address that was checked. */
  address: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl: 'off' | 'verify' | 'no-verify';
}

/**
 * Takes only these parts of the address. Its other options are left out on
 * purpose: pg would read files of this server for some of them (sslcert, sslkey).
 */
export function parseServer(href: string): SandboxServer {
  const url = new URL(href);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const mode = url.searchParams.get('sslmode');
  return {
    host,
    address: host,
    port: Number(url.port || 5432),
    database: decodeURIComponent(url.pathname.slice(1)) || 'postgres',
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: !mode || mode === 'disable' ? 'off' : mode === 'no-verify' ? 'no-verify' : 'verify',
  };
}

/** The same for an address that a user gave: it may not lead into our own network. */
export async function resolveUserServer(href: string): Promise<SandboxServer> {
  let server: SandboxServer;
  try {
    server = parseServer(href);
  } catch {
    throw new BadRequestException('This address has a % that stands for nothing. Write a % in a password as %25.');
  }
  const lookup = () =>
    dns.lookup(server.host).then((r) => r.address, () => {
      throw new BadRequestException(`Could not find the server "${server.host}"`);
    });
  return { ...server, address: allowsLocalServers ? await lookup() : await resolvePublicAddress(server.host) };
}

export function clientConfig(server: SandboxServer, as: { user: string; password: string; database: string }): ClientConfig {
  return {
    ...as,
    host: server.address,
    port: server.port,
    connectionTimeoutMillis: 10_000,
    ssl:
      server.ssl !== 'off' && {
        rejectUnauthorized: server.ssl === 'verify',
        // The name the certificate must be for
        host: server.host,
        ...(isIP(server.host) ? {} : { servername: server.host }),
      },
  };
}
