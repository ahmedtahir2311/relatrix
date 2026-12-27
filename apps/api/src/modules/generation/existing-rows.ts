import { createHash } from 'crypto';
import type { DbDialect } from '@relatrix/contracts';
import { quoteIdent, type Beside, type TableDef } from '@relatrix/engine';
import { ExpectedError } from '../../common/error-tracking';
import type { IDbDriver } from '../../integrations/target-db/db-driver.interface';

const NUMBERS = ['SERIAL', 'INTEGER', 'BIGINT', 'DECIMAL'];

/**
 * What new rows have to stay clear of: the highest number in each column that
 * can't repeat one. Undefined when every table is empty.
 */
export async function findExistingRows(driver: IDbDriver, dialect: DbDialect, tables: TableDef[], jobId: string): Promise<Beside | undefined> {
  const offsets: Record<string, number> = {};
  let found = false;
  for (const t of tables) {
    const numbers = t.columns.filter((c) => (c.isPrimaryKey || c.isUnique || c.dataType === 'SERIAL') && NUMBERS.includes(c.dataType));
    const name = quoteIdent(t.name, dialect);
    const highest = numbers.map((c, i) => `, (SELECT MAX(${quoteIdent(c.name, dialect)}) FROM ${name}) AS n${i}`).join('');
    let row: Record<string, unknown> | undefined;
    try {
      ({ rows: [row] } = await driver.executeQuery(`SELECT (SELECT COUNT(*) FROM (SELECT 1 FROM ${name} LIMIT 1) AS one) AS filled${highest}`));
    } catch (err) {
      throw new ExpectedError(`The database is not ready for ${t.name}: ${(err as Error).message}. Create the tables first, under Migrate.`);
    }
    if (!Number(row?.filled)) continue;
    found = true;
    numbers.forEach((c, i) => (offsets[c.id] = Math.max(0, Math.ceil(Number(row?.[`n${i}`] ?? 0)))));
  }
  // From the job, so that its rows are its own however often the seed is used
  return found ? { offsets, tag: createHash('sha256').update(jobId).digest('hex').slice(0, 6) } : undefined;
}
