import type { Client } from 'pg';
import { MAX_LAB_ROWS, replaceSchemaSchema, type Blocking, type LabConfig, type RehearsalReport, type RehearsedRun, type RehearsedStatement } from '@relatrix/contracts';
import { topologicalSort, type Design } from '@relatrix/engine';
import { ExpectedError } from '../../../common/error-tracking';
import type { Sandbox } from '../../../integrations/sandbox/sandbox.service';
import type { IDbDriver } from '../../../integrations/target-db/db-driver.interface';
import { readSnapshot, type DbSnapshot } from '../../../integrations/target-db/db-snapshot';
import type { ConnectionsService, SavedConnection } from '../../connections';
import { compareDesign, toDesign } from '../../migration';
import { designFromDatabase, type SchemaVersionsService } from '../../schemas';
import { timed, type RunContext } from './context';
import { fill } from './fill';
import { adviceFor, rowChecks, saferSteps } from './safer-steps';
import { Traffic } from './traffic';

interface Before {
  /** The design the database has now. */
  design: Design;
  /** What an update goes by to tell a rename from a drop. */
  base: Design | undefined;
  rows: Record<string, number>;
  realRows: Record<string, number | null>;
  badRows: RehearsalReport['badRows'];
}

export async function rehearse(
  { run, config, schema, progress }: RunContext<LabConfig<'rehearsal'>>,
  sandbox: Sandbox,
  services: { connections: ConnectionsService; versions: SchemaVersionsService },
): Promise<RehearsalReport> {
  const wanted = toDesign(schema);
  await progress(5, 'Reading the tables as they are');
  const before = config.versionId
    ? await fromVersion(schema.id, config.versionId, run.userId, config.rows, services.versions)
    : await fromConnection(wanted, await services.connections.find(config.connectionId!, run.userId), schema.id, run.userId, config.checkRows, services);

  await progress(15, 'Filling a throwaway copy');
  const counts = await fill(sandbox, before.design, schema.name, before.rows);
  const owner = await sandbox.owner();
  const snapshot = async (): Promise<DbSnapshot> => readSnapshot(asDriver(owner), 'postgresql');
  const { statements, changes } = compareDesign(wanted, await snapshot(), before.base);
  if (changes.length === 0) throw new ExpectedError('There is nothing to rehearse: the design and the database are the same.');

  const existing = before.design.tables.map((t) => t.name);
  const tried = before.design.tables
    .filter((t) => t.columns.length > 0 && counts[t.id] > 0 && changes.some((c) => mentions(statements, t.name) || c.table === t.name))
    .map((t) => ({ name: t.name, column: (t.columns.find((c) => c.isPrimaryKey) ?? t.columns[0]).name }));

  const safeSteps = saferSteps(statements, new Set(existing));
  await progress(50, 'Running the changes while others use the tables');
  // With a second way to try, the first is undone, which PostgreSQL can do
  const direct = await perform(sandbox, owner, statements, tried, existing, safeSteps ? 'undo' : 'keep');
  let safer: RehearsedRun | null = null;
  if (safeSteps) {
    await progress(70, 'Trying it in steps that block less');
    safer = await perform(sandbox, owner, safeSteps, tried, existing, 'each');
  }

  await progress(85, 'Rehearsing the way back');
  const way = compareDesign(before.design, await snapshot(), wanted);
  const lost = [
    ...changes.filter((c) => c.risk === 'loses_data').map((c) => `${c.table}: ${c.summary}. Going back makes it again, but empty.`),
    ...way.changes.filter((c) => c.risk === 'loses_data').map((c) => `${c.table}: ${c.summary}. What was saved in it since is lost.`),
  ];
  const back = way.statements.length > 0 ? { ...(await perform(sandbox, owner, way.statements, [], existing, 'keep')), warnings: lost } : null;

  return {
    kind: 'rehearsal',
    tables: before.design.tables.map((t) => ({ name: t.name, rows: counts[t.id], realRows: before.realRows[t.id] ?? null })),
    direct,
    safer,
    advice: adviceFor(statements),
    back,
    badRows: before.badRows,
  };
}

const mentions = (statements: string[], table: string): boolean => statements.some((s) => s.includes(`"${table}"`));

// ── Running it ───────────────────────────────────────────────────────────────

const BLOCKS: Record<string, Blocking> = {
  AccessExclusiveLock: 'reads and writes',
  ExclusiveLock: 'writes',
  ShareRowExclusiveLock: 'writes',
  ShareLock: 'writes',
};

async function perform(
  sandbox: Sandbox,
  client: Client,
  statements: string[],
  tried: Array<{ name: string; column: string }>,
  existing: string[],
  mode: 'keep' | 'undo' | 'each',
): Promise<RehearsedRun> {
  // Names are resolved beforehand: a rename must not hide a table from the list
  const { rows: ids } = await client.query<{ oid: number; name: string }>(
    'SELECT c.oid::int AS oid, c.relname AS name FROM pg_catalog.pg_class c WHERE c.relnamespace = \'public\'::regnamespace AND c.relname = ANY($1)',
    [existing],
  );
  const { rows: [{ pid }] } = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
  const watcher = await sandbox.owner();
  const locks = async (): Promise<RehearsedStatement['blocks']> => {
    const { rows } = await watcher.query<{ relation: number; mode: string }>(
      "SELECT relation::int AS relation, mode FROM pg_catalog.pg_locks WHERE pid = $1 AND granted AND locktype = 'relation' AND relation = ANY($2::oid[])",
      [pid, ids.map((i) => i.oid)],
    );
    return ids.flatMap(({ oid, name }) => {
      const held = rows.filter((r) => r.relation === oid).map((r) => BLOCKS[r.mode]).filter(Boolean);
      return held.length > 0 ? [{ table: name, what: held.includes('reads and writes') ? 'reads and writes' : 'writes' }] : [];
    });
  };

  const traffic = tried.length > 0 ? await Traffic.start(sandbox, tried) : undefined;
  const done: RehearsedStatement[] = [];
  const start = Date.now();
  try {
    if (mode !== 'each') await client.query('BEGIN');
    for (const sql of statements) {
      // CREATE INDEX CONCURRENTLY can't be in a transaction, and blocks nobody
      const alone = mode === 'each' && /\bCONCURRENTLY\b/.test(sql);
      if (mode === 'each' && !alone) await client.query('BEGIN');
      if (!alone) await client.query('SAVEPOINT step');
      let error: string | undefined;
      const ms = await timed(() => client.query(sql).catch((err: Error) => (error = err.message)));
      if (error && !alone) await client.query('ROLLBACK TO SAVEPOINT step');
      done.push({ sql, ms, blocks: alone || error ? [] : await locks(), ...(error && { error }) });
      if (mode === 'each' && !alone) await client.query('COMMIT');
    }
    if (mode !== 'each') await client.query(mode === 'undo' ? 'ROLLBACK' : 'COMMIT');
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
  }
  const totalMs = Date.now() - start;
  return { statements: done, totalMs, ...((await traffic?.stop()) ?? { longestReadMs: 0, longestWriteMs: 0 }) };
}

/** readSnapshot only asks questions. */
function asDriver(client: Client): Pick<IDbDriver, 'executeQuery'> {
  return { executeQuery: async (sql) => ({ ...(await client.query(sql)), fields: [], rowCount: 0, command: '', executionTimeMs: 0 }) };
}

// ── Where it starts ──────────────────────────────────────────────────────────

async function fromVersion(schemaId: string, versionId: string, userId: string, rows: number, versions: SchemaVersionsService): Promise<Before> {
  const { design: saved } = await versions.getDesign(schemaId, versionId, userId);
  const design = toDesign(replaceSchemaSchema.parse(saved) as Design);
  if (design.tables.length === 0) throw new ExpectedError('That version has no tables to start from.');
  return { design, base: design, rows: Object.fromEntries(design.tables.map((t) => [t.id, rows])), realRows: {}, badRows: [] };
}

async function fromConnection(
  wanted: Design,
  connection: SavedConnection,
  schemaId: string,
  userId: string,
  checkRows: boolean,
  { connections, versions }: { connections: ConnectionsService; versions: SchemaVersionsService },
): Promise<Before> {
  if (connection.row.dialect !== 'postgresql') throw new ExpectedError('Rehearsals are for PostgreSQL: a copy in PostgreSQL would say little about MySQL.');
  const snapshot = await connections.readTables(connection);
  const saved = await versions.lastApplied(schemaId, userId, connection.databaseKey);
  const base = saved && toDesign(replaceSchemaSchema.parse(saved) as Design);
  const design = withKnownIds(toDesign(designFromDatabase(snapshot) as Design), [base, wanted]);
  if (design.tables.length === 0) throw new ExpectedError('That database has no tables to rehearse on.');

  const { statements } = compareDesign(wanted, snapshot, base);
  const columns = new Map(snapshot.tables.map((t) => [t.name, new Set(t.columns.map((c) => c.name))]));
  return connections.use(connection, async (driver) => {
    // Only looks, and never for long
    await driver.executeSql("SET default_transaction_read_only = on; SET statement_timeout = '10s'");
    const realRows: Record<string, number | null> = {};
    for (const t of topologicalSort(design.tables, design.relationships)) realRows[t.id] = await sizeOf(driver, t.name);
    const badRows: RehearsalReport['badRows'] = [];
    for (const { table, column, rule, sql } of checkRows ? rowChecks(statements, columns) : []) {
      badRows.push({ table, column, rule, sql, count: await countOf(driver, sql) });
    }
    return {
      design, base, realRows, badRows,
      rows: Object.fromEntries(design.tables.map((t) => [t.id, Math.min(MAX_LAB_ROWS, realRows[t.id] ?? MAX_LAB_ROWS)])),
    };
  });
}

/** Rows in a table: PostgreSQL's own estimate for a large one, counted for a small one. */
async function sizeOf(driver: IDbDriver, table: string): Promise<number | null> {
  const name = `'"${table.replace(/"/g, '""').replace(/'/g, "''")}"'`;
  const estimate = await countOf(driver, `SELECT reltuples::bigint AS n FROM pg_catalog.pg_class WHERE oid = ${name}::regclass`);
  if (estimate !== null && estimate > 100_000) return estimate;
  return countOf(driver, `SELECT count(*) AS n FROM "${table.replace(/"/g, '""')}"`);
}

async function countOf(driver: IDbDriver, sql: string): Promise<number | null> {
  try {
    return Number((await driver.executeQuery(sql)).rows[0].n);
  } catch {
    return null; // out of time, or not allowed
  }
}

/** Gives a design read from a database the IDs of the tables and columns it shares with designs we know. */
export function withKnownIds(design: Design, known: Array<Design | undefined>): Design {
  const ids = new Map<string, string>();
  for (const t of design.tables) {
    for (const from of known) {
      const same = from?.tables.find((x) => x.name === t.name);
      if (!same) continue;
      if (!ids.has(t.id)) ids.set(t.id, same.id);
      for (const c of t.columns) {
        const id = same.columns.find((x) => x.name === c.name)?.id;
        if (id && !ids.has(c.id)) ids.set(c.id, id);
      }
    }
  }
  const swap = (id: string): string => ids.get(id) ?? id;
  return {
    tables: design.tables.map((t) => ({ ...t, id: swap(t.id), columns: t.columns.map((c) => ({ ...c, id: swap(c.id) })) })),
    relationships: design.relationships.map((r) => ({
      ...r, sourceTableId: swap(r.sourceTableId), sourceColumnId: swap(r.sourceColumnId), targetTableId: swap(r.targetTableId), targetColumnId: swap(r.targetColumnId),
    })),
  };
}
