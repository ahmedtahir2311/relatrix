import { promises as dns } from 'dns';
import { BadRequestException } from '@nestjs/common';
import { assertPublicHost, resolvePublicAddress } from './ssrf-guard';

describe('ssrf-guard: hosts resolved through DNS', () => {
  const lookup = jest.spyOn(dns, 'lookup') as unknown as jest.Mock;
  const answers = (...addresses: string[]) =>
    lookup.mockResolvedValue(addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })));

  beforeEach(() => lookup.mockReset());
  afterAll(() => lookup.mockRestore());

  it('returns the first public address', async () => {
    answers('93.184.216.34', '93.184.216.35');
    await expect(resolvePublicAddress('db.example.com')).resolves.toBe('93.184.216.34');
  });

  it('looks the name up once, trimmed and lowercased', async () => {
    answers('93.184.216.34');
    await resolvePublicAddress('  DB.Example.com ');
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith('db.example.com', { all: true });
  });

  it.each(['127.0.0.1', '10.0.0.5', '169.254.169.254', '::1', 'fd00::1', '::ffff:10.0.0.1'])(
    'refuses a public name that points at %s',
    async (address) => {
      answers(address);
      await expect(assertPublicHost('evil.example.com')).rejects.toThrow(/private or internal/);
    },
  );

  it('refuses a name if any of its addresses is private', async () => {
    answers('93.184.216.34', '10.0.0.5');
    await expect(resolvePublicAddress('mixed.example.com')).rejects.toThrow(BadRequestException);
  });

  it('answers 400 when the name does not resolve', async () => {
    lookup.mockRejectedValue(new Error('ENOTFOUND'));
    await expect(assertPublicHost('nope.example.com')).rejects.toThrow('Could not resolve host "nope.example.com"');
    answers();
    await expect(assertPublicHost('empty.example.com')).rejects.toThrow(/Could not resolve/);
  });
});
