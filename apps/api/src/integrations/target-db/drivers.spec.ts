import { connect } from 'net';
import { createConnection } from 'mysql2/promise';
import { Pool } from 'pg';
import type { DbConnection } from '../../database/schema/connections';
import { CryptoService } from '../../common/security/crypto.service';
import { ExpectedError } from '../../common/error-tracking';
import { DbDriverFactory } from './db-driver.factory';
import type { DriverConfig } from './db-driver.interface';
import { MysqlDriver } from './mysql.driver';
import { PostgresDriver } from './postgres.driver';
import { resolvePublicAddress } from './ssrf-guard';

jest.mock('pg', () => ({ Pool: jest.fn() }));
jest.mock('mysql2/promise', () => ({ createConnection: jest.fn() }));
jest.mock('net', () => ({ ...jest.requireActual('net'), connect: jest.fn() }));
jest.mock('../../config/env', () => ({ ...jest.requireActual('../../config/env'), allowsLocalServers: false }));
jest.mock('./ssrf-guard', () => ({ resolvePublicAddress: jest.fn() }));

const config: DriverConfig = {
  host: 'db.example.com',
  address: '93.184.216.34',
  port: 5432,
  database: 'app',
  username: 'app',
  password: 'secret',
  ssl: false,
  sslAllowSelfSigned: false,
};

const pgClient = { query: jest.fn(), release: jest.fn() };
const pool = { query: jest.fn(), connect: jest.fn(), end: jest.fn() };
const myConn = { query: jest.fn(), end: jest.fn() };

beforeEach(() => {
  jest.resetAllMocks();
  (Pool as unknown as jest.Mock).mockImplementation(() => pool);
  pool.connect.mockResolvedValue(pgClient);
  (createConnection as jest.Mock).mockResolvedValue(myConn);
});

describe('PostgresDriver', () => {
  const poolOptions = (overrides: Partial<DriverConfig> = {}) => {
    new PostgresDriver({ ...config, ...overrides });
    return (Pool as unknown as jest.Mock).mock.calls.at(-1)![0];
  };

  it('dials the checked address, not the name', () => {
    expect(poolOptions()).toMatchObject({ host: '93.184.216.34', ssl: false, max: 1, connectionTimeoutMillis: 5000 });
  });

  it('keeps the name for TLS, unless the host is an IP', () => {
    expect(poolOptions({ ssl: true }).ssl).toMatchObject({ servername: 'db.example.com' });
    expect(poolOptions({ ssl: true, host: '93.184.216.34' }).ssl).not.toHaveProperty('servername');
  });

  it('checks the certificate unless the connection allows any', () => {
    expect(poolOptions({ ssl: true }).ssl).toMatchObject({ rejectUnauthorized: true, host: 'db.example.com' });
    expect(poolOptions({ ssl: true, sslAllowSelfSigned: true }).ssl).toMatchObject({ rejectUnauthorized: false });
  });

  it('says what to do about a refused certificate, in tests and queries', async () => {
    const refused = Object.assign(new Error('self-signed certificate'), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
    pool.query.mockRejectedValue(refused);
    pool.connect.mockRejectedValue(refused);
    const driver = new PostgresDriver({ ...config, ssl: true });
    await expect(driver.testConnection()).resolves.toMatchObject({ error: expect.stringContaining('Accept self-signed certificates') });
    await expect(driver.executeQuery('select')).rejects.toThrow('Accept self-signed certificates');
  });

  it('reports the server version', async () => {
    pool.query.mockResolvedValue({ rows: [{ version: 'PostgreSQL 17.2 on x86_64, compiled by gcc' }] });
    await expect(new PostgresDriver(config).testConnection()).resolves.toEqual({
      ok: true,
      latencyMs: expect.any(Number),
      serverVersion: 'PostgreSQL 17.2 on x86_64',
    });
  });

  it('turns a failed connection into a result instead of throwing', async () => {
    pool.query.mockRejectedValue(new Error('password authentication failed'));
    await expect(new PostgresDriver(config).testConnection()).resolves.toMatchObject({
      ok: false,
      error: 'password authentication failed',
    });
  });

  it('maps rows by field name', async () => {
    pgClient.query.mockResolvedValue({
      fields: [{ name: 'id', oid: 1 }, { name: 'n', oid: 2 }],
      rows: [[1, 'a'], [2, null]],
      rowCount: 2,
      command: 'SELECT',
    });
    await expect(new PostgresDriver(config).executeQuery('select')).resolves.toEqual({
      fields: [{ name: 'id' }, { name: 'n' }],
      rows: [{ id: 1, n: 'a' }, { id: 2, n: null }],
      rowCount: 2,
      command: 'SELECT',
      executionTimeMs: expect.any(Number),
    });
    expect(pgClient.release).toHaveBeenCalled();
  });

  it('returns the last result of a multi-statement query', async () => {
    pgClient.query.mockResolvedValue([
      { command: 'INSERT', rowCount: 1, rows: [], fields: [] },
      { command: 'SELECT', rowCount: 1, rows: [[7]], fields: [{ name: 'n' }] },
    ]);
    await expect(new PostgresDriver(config).executeQuery('a; b')).resolves.toMatchObject({
      command: 'SELECT',
      rows: [{ n: 7 }],
    });
  });

  it('copes with a statement that returns no metadata', async () => {
    pgClient.query.mockResolvedValue({ command: null, rowCount: null });
    await expect(new PostgresDriver(config).executeQuery('')).resolves.toMatchObject({
      rows: [], fields: [], rowCount: 0, command: 'OK',
    });
  });

  it.each(['executeQuery', 'executeSql'] as const)('%s releases the client when the query fails', async (method) => {
    pgClient.query.mockRejectedValue(new Error('syntax error'));
    await expect(new PostgresDriver(config)[method]('bad')).rejects.toThrow('syntax error');
    expect(pgClient.release).toHaveBeenCalledTimes(1);
  });

  it('marks a script the database refused as the user’s, not a bug', async () => {
    pgClient.query.mockRejectedValue(new Error('duplicate key'));
    await expect(new PostgresDriver(config).executeSql('bad')).rejects.toBeInstanceOf(ExpectedError);
    myConn.query.mockRejectedValue(new Error('duplicate key'));
    await expect(new MysqlDriver(config).executeSql('bad')).rejects.toBeInstanceOf(ExpectedError);
  });

  it('closes the pool', async () => {
    await new PostgresDriver(config).disconnect();
    expect(pool.end).toHaveBeenCalled();
  });
});

describe('MysqlDriver', () => {
  it('opens the socket to the checked address and keeps the name for TLS', async () => {
    myConn.query.mockResolvedValue([[{ version: '8.4.0' }], []]);
    await new MysqlDriver({ ...config, port: 3306, ssl: true }).testConnection();
    const options = (createConnection as jest.Mock).mock.calls[0][0];
    expect(options).toMatchObject({ host: 'db.example.com', ssl: { rejectUnauthorized: true, verifyIdentity: true }, multipleStatements: true });
    options.stream();
    expect(connect).toHaveBeenCalledWith(3306, '93.184.216.34');
  });

  it('takes any certificate when the connection allows it', async () => {
    myConn.query.mockResolvedValue([[], []]);
    await new MysqlDriver({ ...config, ssl: true, sslAllowSelfSigned: true }).executeQuery('select');
    expect((createConnection as jest.Mock).mock.calls[0][0].ssl).toEqual({ rejectUnauthorized: false });
  });

  it('says what to do about a refused certificate', async () => {
    (createConnection as jest.Mock).mockRejectedValue(Object.assign(new Error('self-signed certificate in certificate chain'), { code: 'HANDSHAKE_SSL_ERROR' }));
    await expect(new MysqlDriver({ ...config, ssl: true }).testConnection()).resolves.toMatchObject({
      ok: false, error: expect.stringContaining('Accept self-signed certificates'),
    });
  });

  it('leaves TLS off unless asked', async () => {
    myConn.query.mockResolvedValue([[], []]);
    await new MysqlDriver(config).executeQuery('select');
    expect((createConnection as jest.Mock).mock.calls[0][0].ssl).toBeUndefined();
  });

  it('reports the version, or the failure', async () => {
    myConn.query.mockResolvedValueOnce([[{ version: '8.4.0' }], []]);
    await expect(new MysqlDriver(config).testConnection()).resolves.toMatchObject({ ok: true, serverVersion: 'MySQL 8.4.0' });
    (createConnection as jest.Mock).mockRejectedValueOnce(new Error('ETIMEDOUT'));
    await expect(new MysqlDriver(config).testConnection()).resolves.toMatchObject({ ok: false, error: 'ETIMEDOUT' });
  });

  it('says to turn on SSL when the password cannot be sent safely without it', async () => {
    (createConnection as jest.Mock).mockRejectedValue(new Error("needs the server's RSA public key. Retrieving that key ..."));
    await expect(new MysqlDriver(config).testConnection()).resolves.toMatchObject({ ok: false, error: expect.stringContaining('Turn on SSL') });
    await expect(new MysqlDriver({ ...config, ssl: true }).testConnection()).resolves.toMatchObject({ error: expect.stringContaining('RSA') });
    expect((createConnection as jest.Mock).mock.calls[0][0]).not.toHaveProperty('allowPublicKeyRetrieval');
  });

  it('returns rows for a SELECT', async () => {
    myConn.query.mockResolvedValue([[{ id: 1 }], [{ name: 'id', type: 3 }]]);
    await expect(new MysqlDriver(config).executeQuery('select')).resolves.toMatchObject({
      rows: [{ id: 1 }], fields: [{ name: 'id' }], rowCount: 1,
    });
  });

  // For a statement with no result set, mysql2 gives fields as undefined
  it('returns the affected row count for a write', async () => {
    myConn.query.mockResolvedValue([{ affectedRows: 3 }, undefined]);
    await expect(new MysqlDriver(config).executeQuery('update')).resolves.toMatchObject({ rows: [], rowCount: 3 });
  });

  it('reuses one connection, and opens a new one after disconnect', async () => {
    myConn.query.mockResolvedValue([[], []]);
    const driver = new MysqlDriver(config);
    await driver.executeSql('a');
    await driver.executeSql('b');
    expect(createConnection).toHaveBeenCalledTimes(1);
    await driver.disconnect();
    expect(myConn.end).toHaveBeenCalledTimes(1);
    await driver.executeSql('c');
    expect(createConnection).toHaveBeenCalledTimes(2);
  });

  it('disconnect does nothing when never connected', async () => {
    await expect(new MysqlDriver(config).disconnect()).resolves.toBeUndefined();
  });
});

describe('DbDriverFactory', () => {
  const crypto = new CryptoService();
  const factory = new DbDriverFactory(crypto);
  const input = { ...config, address: undefined };

  it.each([['postgresql', PostgresDriver], ['mysql', MysqlDriver]] as const)('builds a %s driver', async (dialect, type) => {
    (resolvePublicAddress as jest.Mock).mockResolvedValue('93.184.216.34');
    await expect(factory.createFromConfig(dialect, input)).resolves.toBeInstanceOf(type);
    expect(resolvePublicAddress).toHaveBeenCalledWith('db.example.com');
  });

  it('builds nothing when the SSRF guard refuses the host', async () => {
    (resolvePublicAddress as jest.Mock).mockRejectedValue(new Error('refused'));
    await expect(factory.createFromConfig('postgresql', input)).rejects.toThrow('refused');
    expect(Pool).not.toHaveBeenCalled();
  });

  it('decrypts the password of a saved connection', async () => {
    (resolvePublicAddress as jest.Mock).mockResolvedValue('93.184.216.34');
    await factory.createFromConnection({
      ...input,
      dialect: 'postgresql',
      passwordEncrypted: crypto.encrypt('secret'),
    } as unknown as DbConnection);
    expect((Pool as unknown as jest.Mock).mock.calls[0][0]).toMatchObject({ password: 'secret', user: 'app' });
  });
});
