import type { DbDialect } from '@relatrix/contracts';

/** A database on the user's own machine or network, reached by the user's own command. */
export interface Database {
  dialect: DbDialect;
  /** A script of several statements. */
  run(sql: string): Promise<void>;
  /** The rows of one query, as text. */
  query(sql: string): Promise<string[][]>;
  close(): Promise<void>;
}

export function dialectOf(url: URL): DbDialect {
  if (['postgres:', 'postgresql:'].includes(url.protocol)) return 'postgresql';
  if (url.protocol === 'mysql:') return 'mysql';
  throw new Error(`The address has to start with postgresql:// or mysql://, not ${url.protocol}//`);
}

export async function connect(url: URL): Promise<Database> {
  if (dialectOf(url) === 'postgresql') {
    const { Client } = await import('pg');
    const client = new Client({ connectionString: url.href });
    await client.connect();
    return {
      dialect: 'postgresql',
      run: async (sql) => void (await client.query(sql)),
      query: async (sql) => (await client.query<unknown[]>({ text: sql, rowMode: 'array' })).rows.map(toText),
      close: () => client.end(),
    };
  }
  const { createConnection } = await import('mysql2/promise');
  const client = await createConnection({ uri: url.href, multipleStatements: true, rowsAsArray: true, dateStrings: true });
  return {
    dialect: 'mysql',
    run: async (sql) => void (await client.query(sql)),
    query: async (sql) => ((await client.query(sql))[0] as unknown[][]).map(toText),
    close: () => client.end(),
  };
}

function toText(row: unknown[]): string[] {
  return row.map((v) => String(v));
}
