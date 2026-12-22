import { assertPublicHost, resolvePublicAddress } from './ssrf-guard';

describe('assertPublicHost', () => {
  describe('rejects private/internal IPv4 literals', () => {
    it.each([
      '127.0.0.1', // loopback
      '10.0.0.1', // RFC1918
      '172.16.0.1', // RFC1918
      '172.31.255.255', // RFC1918 (top of range)
      '192.168.1.1', // RFC1918
      '169.254.169.254', // link-local — cloud metadata endpoint
      '100.64.0.1', // CGNAT
      '0.0.0.0', // "this" network
      '224.0.0.1', // multicast
    ])('%s', async (host) => {
      await expect(assertPublicHost(host)).rejects.toThrow();
    });
  });

  it('allows RFC1918 boundary neighbors that are NOT private (172.15.x / 172.32.x)', async () => {
    await expect(assertPublicHost('172.15.255.255')).resolves.toBeUndefined();
    await expect(assertPublicHost('172.32.0.1')).resolves.toBeUndefined();
  });

  describe('rejects private/internal IPv6 literals', () => {
    it.each([
      '::1', // loopback
      '::', // unspecified
      'fe80::1', // link-local
      'fc00::1', // unique local
      'fd12:3456:789a::1', // unique local
      '::ffff:127.0.0.1', // IPv4-mapped loopback
      '::ffff:10.0.0.5', // IPv4-mapped RFC1918
    ])('%s', async (host) => {
      await expect(assertPublicHost(host)).rejects.toThrow();
    });
  });

  it('allows a public IPv4 literal', async () => {
    await expect(assertPublicHost('8.8.8.8')).resolves.toBeUndefined();
  });

  it('allows a public IPv6 literal', async () => {
    await expect(assertPublicHost('2001:4860:4860::8888')).resolves.toBeUndefined();
  });

  it('rejects the "localhost" hostname without needing DNS', async () => {
    await expect(assertPublicHost('localhost')).rejects.toThrow(/not an allowed host/);
  });

  it('rejects cloud metadata hostnames without needing DNS', async () => {
    await expect(assertPublicHost('metadata.google.internal')).rejects.toThrow();
  });

  it('is case-insensitive for blocked hostnames', async () => {
    await expect(assertPublicHost('LOCALHOST')).rejects.toThrow();
  });

  it.each([
    '::127.0.0.1', // IPv4-compatible loopback
    '::ffff:10.0.0.1',
    '64:ff9b::a00:1', // NAT64
    '2002:a00:1::1', // 6to4
    'fe90::1', // link-local beyond fe80:
    'ff02::1', // multicast
    '198.18.0.1', // benchmarking
    '192.0.0.1',
  ])('blocks %s', async (host) => {
    await expect(assertPublicHost(host)).rejects.toThrow();
  });

  it('returns the checked address so drivers can dial it instead of the name', async () => {
    await expect(resolvePublicAddress('8.8.8.8')).resolves.toBe('8.8.8.8');
    await expect(resolvePublicAddress('127.0.0.1')).rejects.toThrow();
  });
});
