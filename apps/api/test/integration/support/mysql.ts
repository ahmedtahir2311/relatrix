import { createConnection, type RowDataPacket } from 'mysql2/promise';

/**
 * The MySQL database a user connects to, from TEST_MYSQL_URL. Its name must
 * end in _test_target: every table in it is dropped.
 */
export function mysqlUrl(): URL | null {
  if (!process.env.TEST_MYSQL_URL) return null;
  const url = new URL(process.env.TEST_MYSQL_URL);
  if (!url.pathname.endsWith('_test_target')) {
    throw new Error(`Refusing to run: the MySQL test database must be named *_test_target, not "${url.pathname.slice(1)}"`);
  }
  return url;
}

export function mysqlConnection() {
  const url = mysqlUrl()!;
  return {
    name: 'mysql',
    dialect: 'mysql',
    host: 'db.example.com',
    port: Number(url.port || 3306),
    database: url.pathname.slice(1),
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: false,
  };
}

export async function queryMysql(sql: string): Promise<RowDataPacket[]> {
  const conn = await createConnection({
    uri: mysqlUrl()!.href,
    multipleStatements: true,
    // The test server signs its own certificate. After this login the server
    // remembers the user, so the API's connections, made without TLS, need no
    // key from it.
    ssl: { rejectUnauthorized: false },
  });
  try {
    return (await conn.query<RowDataPacket[]>(sql))[0];
  } finally {
    await conn.end();
  }
}

export async function resetMysql(): Promise<void> {
  const tables = await queryMysql('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()');
  if (tables.length === 0) return;
  await queryMysql(`SET FOREIGN_KEY_CHECKS = 0; DROP TABLE ${tables.map((t) => `\`${t.name}\``).join(', ')}`);
}
