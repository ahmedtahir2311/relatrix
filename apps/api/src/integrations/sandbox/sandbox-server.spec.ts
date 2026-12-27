import { clientConfig, parseServer, resolveUserServer } from './sandbox-server';

const mode = { allowsLocalServers: false };
jest.mock('../../config/env', () => ({ get allowsLocalServers() { return mode.allowsLocalServers; } }));

describe('sandbox servers', () => {
  it('reads the parts of an address, decoded', () => {
    expect(parseServer('postgresql://me%40x:p%2Fw@db.example.com/')).toEqual({
      host: 'db.example.com', address: 'db.example.com', port: 5432, database: 'postgres', username: 'me@x', password: 'p/w', ssl: 'off',
    });
    expect(parseServer('postgres://u:p@[::1]:6000/x')).toMatchObject({ host: '::1', port: 6000, database: 'x' });
  });

  it.each([['disable', 'off'], ['require', 'verify'], ['verify-full', 'verify'], ['no-verify', 'no-verify']])('sslmode=%s means %s', (sslmode, ssl) => {
    expect(parseServer(`postgresql://u:p@h/x?sslmode=${sslmode}`).ssl).toBe(ssl);
  });

  // pg reads the files these name, from this server's disk
  it('ignores options that name files', () => {
    const config = clientConfig(parseServer('postgresql://u:p@h/x?sslmode=require&sslcert=/etc/passwd&sslkey=/etc/passwd&host=10.0.0.1'), { user: 'u', password: 'p', database: 'x' });
    expect(JSON.stringify(config)).not.toMatch(/passwd|10\.0\.0\.1/);
  });

  it('dials the address that was checked, but asks for a certificate in the name', async () => {
    const server = await resolveUserServer('postgresql://u:p@8.8.8.8:5432/x?sslmode=require');
    expect(server.address).toBe('8.8.8.8');
    expect(clientConfig({ ...server, host: 'db.example.com' }, { user: 'u', password: 'p', database: 'x' })).toMatchObject({
      host: '8.8.8.8', ssl: { rejectUnauthorized: true, servername: 'db.example.com' },
    });
  });

  it.each(['127.0.0.1', 'localhost', '169.254.169.254', '10.0.0.5', '[::1]'])('refuses %s outside development', async (host) => {
    await expect(resolveUserServer(`postgresql://u:p@${host}/x`)).rejects.toThrow(/Refusing/);
  });

  it('takes a local server in development', async () => {
    mode.allowsLocalServers = true;
    await expect(resolveUserServer('postgresql://u:p@127.0.0.1:5440/x')).resolves.toMatchObject({ address: '127.0.0.1', port: 5440 });
    mode.allowsLocalServers = false;
  });

  it('explains a password with a stray %', async () => {
    await expect(resolveUserServer('postgresql://u:50%zz@8.8.8.8/x')).rejects.toThrow('%25');
  });
});
