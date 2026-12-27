import type { Client } from 'pg';
import { QUERY_SCALES, type LabConfig, type QueriesReport } from '@relatrix/contracts';
import { postgresBuilder, type Design, type TableDef } from '@relatrix/engine';
import type { Sandbox } from '../../../integrations/sandbox/sandbox.service';
import type { RunContext } from './context';
import { countRows, fill, multiply } from './fill';

const TIME_LIMIT_MS = 10_000;
/**
 * A query that takes this long at the largest step is worth an index, and a
 * mark on the canvas. One that uses an index takes a fraction of it.
 */
const SLOW_MS = 2;
const MOST_CANDIDATES = 6;
const { q, trunc } = postgresBuilder;

export interface PlanNode {
  'Node Type': string;
  'Relation Name'?: string;
  Alias?: string;
  Filter?: string;
  'Hash Cond'?: string;
  'Merge Cond'?: string;
  'Join Filter'?: string;
  'Sort Key'?: string[];
  Plans?: PlanNode[];
}

export async function testQueries({ config, schema, progress }: RunContext<LabConfig<'queries'>>, sandbox: Sandbox): Promise<QueriesReport> {
  // All of the schema: how rows spread over their parents decides which plans are slow
  const design: Design = schema;
  await progress(5, `Filling a throwaway database with ${config.rows.toLocaleString('en')} rows a table`);
  await fill(sandbox, design, schema.name, Object.fromEntries(design.tables.map((t) => [t.id, config.rows])));
  const owner = await sandbox.owner();
  const reader = await sandbox.app();
  await owner.query('SET session_replication_role = replica');
  await owner.query(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${sandbox.appRole}`);

  const sizes: QueriesReport['sizes'] = [];
  const queries: QueriesReport['queries'] = config.queries.map((sql) => ({ sql: sql.replace(/;\s*$/, ''), points: [], fullScans: [] }));
  const plans = new Map<number, PlanNode>();
  let size = 1;
  for (const [step, scale] of QUERY_SCALES.entries()) {
    await progress(10 + step * 20, scale === 1 ? 'Running the queries' : `Running them on ${scale} times the rows`);
    if (scale > size) {
      await multiply(owner, design, scale / size, step + 1);
      await owner.query('ANALYZE');
      size = scale;
    }
    sizes.push({ scale, rows: Object.values(await countRows(owner, design)).reduce((a, b) => a + b, 0) });
    for (const [i, query] of queries.entries()) {
      if (query.error) continue;
      const { ms, plan, error } = await measure(reader, query.sql);
      if (error) query.error = error;
      else query.points.push({ scale, ms });
      if (plan) plans.set(i, plan);
    }
  }

  // An index only shows its worth on the most rows
  const indexes: QueriesReport['indexes'] = [];
  const slow = queries.map((query, i) => ({ query, i, last: query.points.at(-1) })).filter(({ query, last }) => !query.error && last && (last.ms === null || last.ms >= SLOW_MS));
  for (const [n, { query, i }] of slow.entries()) {
    await progress(70 + Math.round((n / slow.length) * 28), `Trying indexes for query ${i + 1}`);
    // A query that ran out of time has a plan too, just without times
    const plan = plans.get(i) ?? (await explain(reader, query.sql));
    if (!plan) continue;
    query.fullScans = [...new Set(nodesOf(plan).filter((x) => x['Node Type'] === 'Seq Scan').map((x) => x['Relation Name']!))];
    await tryIndexes(owner, reader, design, plan, queries, i, indexes);
  }
  const scanned = new Set(slow.flatMap(({ query }) => query.fullScans));
  return { kind: 'queries', sizes, queries, indexes, slowTableIds: design.tables.filter((t) => scanned.has(t.name)).map((t) => t.id), timeLimitMs: TIME_LIMIT_MS };
}

// ── Measuring ────────────────────────────────────────────────────────────────

/** Runs a query to the end, a few times. A user wrote it, so it runs as a role that can only read. */
async function measure(reader: Client, sql: string): Promise<{ ms: number | null; plan?: PlanNode; error?: string }> {
  const times: number[] = [];
  let plan: PlanNode | undefined;
  for (let i = 0; i < 4; i++) {
    try {
      const result = await run(reader, `EXPLAIN (ANALYZE, TIMING OFF, FORMAT JSON) ${sql}`);
      plan = result.Plan;
      times.push(result['Execution Time']);
    } catch (err) {
      const { code, message } = err as { code?: string; message: string };
      if (code === '57014') return { ms: null };
      return { ms: null, error: readable(code, message) };
    }
    if (times[0] > 2_000) break;
  }
  // The first one also reads from disk
  const warm = (times.length > 1 ? times.slice(1) : times).sort((a, b) => a - b);
  return { ms: Math.round(warm[Math.floor(warm.length / 2)] * 100) / 100, plan };
}

async function explain(reader: Client, sql: string): Promise<PlanNode | undefined> {
  return run(reader, `EXPLAIN (FORMAT JSON) ${sql}`).then((r) => r.Plan, () => undefined);
}

async function run(reader: Client, sql: string): Promise<{ Plan: PlanNode; 'Execution Time': number }> {
  await reader.query('BEGIN READ ONLY');
  try {
    // Set each time: the last query may have changed it
    await reader.query(`SET LOCAL statement_timeout = ${TIME_LIMIT_MS}`);
    // The extended protocol takes one statement, so nothing can follow the query
    const { rows } = await reader.query<{ 'QUERY PLAN': [{ Plan: PlanNode; 'Execution Time': number }] }>({ text: sql, queryMode: 'extended' } as never);
    return rows[0]['QUERY PLAN'][0];
  } finally {
    await reader.query('ROLLBACK');
  }
}

function readable(code: string | undefined, message: string): string {
  if (code === '25006' || code === '42501') return 'Only queries that read can be tested.';
  if (code === '42P02' || /bind message supplies 0 parameters/.test(message)) return 'Put a value in place of $1, $2 and so on.';
  if (/cannot insert multiple commands/.test(message)) return 'Write one query in each box.';
  return message;
}

// ── Indexes ──────────────────────────────────────────────────────────────────

export function nodesOf(plan: PlanNode): PlanNode[] {
  return [plan, ...(plan.Plans ?? []).flatMap(nodesOf)];
}

export interface Candidate {
  table: string;
  columns: string[];
}

/** Indexes that could spare a plan its full scans and its sorting. */
export function candidatesFor(plan: PlanNode, tables: TableDef[]): Candidate[] {
  const nodes = nodesOf(plan);
  const scans = nodes.filter((n) => n['Relation Name'] && n.Filter !== undefined);
  const byAlias = new Map(nodes.filter((n) => n['Relation Name']).map((n) => [n.Alias ?? n['Relation Name']!, n['Relation Name']!]));
  const found: Candidate[] = [];
  const add = (table: string | undefined, columns: string[]): void => {
    if (!table || columns.length === 0 || found.some((f) => f.table === table && f.columns.join() === columns.join())) return;
    found.push({ table, columns });
  };
  const columnsIn = (text: string, table: string | undefined): string[] =>
    (tables.find((t) => t.name === table)?.columns ?? []).filter((c) => mentioned(text, c.name)).map((c) => c.name);

  const sorts = nodes.flatMap((n) => n['Sort Key'] ?? []);
  for (const scan of scans) {
    const table = scan['Relation Name']!;
    const all = columnsIn(scan.Filter!, table);
    // Columns compared with = come first: they narrow an index down the most
    const equal = all.filter((c) => new RegExp(`${edge(c)}\\)?(::[\\w ]+)?\\)* = `).test(scan.Filter!));
    const rest = all.filter((c) => !equal.includes(c));
    const sorted = sorts.flatMap((key) => columnsIn(key, table)).filter((c) => !all.includes(c));
    if (sorted.length > 0) add(table, [...equal, ...sorted.slice(0, 1)]);
    add(table, [...equal, ...rest.slice(0, 1)]);
    for (const c of all) add(table, [c]);
  }
  for (const node of nodes) {
    const condition = node['Hash Cond'] ?? node['Merge Cond'] ?? node['Join Filter'];
    for (const [, alias, column] of (condition ?? '').matchAll(/"?(\w+)"?\."?(\w+)"?/g)) add(byAlias.get(alias), [column]);
  }
  for (const key of sorts) {
    for (const table of byAlias.size === 1 ? byAlias.values() : []) add(table, columnsIn(key, table).slice(0, 1));
  }
  return found.filter((f) => tables.some((t) => t.name === f.table && f.columns.every((c) => t.columns.some((x) => x.name === c)))).slice(0, MOST_CANDIDATES);
}

/** A column's name as a whole word, quoted or not. */
const edge = (name: string): string => `(?<![\\w"])"?${name}"?(?!\\w)`;
const mentioned = (text: string, name: string): boolean => new RegExp(edge(name)).test(text);

/** Keeps the one index that helps this query most, if any helps enough. */
async function tryIndexes(owner: Client, reader: Client, design: Design, plan: PlanNode, queries: QueriesReport['queries'], i: number, kept: QueriesReport['indexes']): Promise<void> {
  const { rows: present } = await owner.query<{ table: string; columns: string[] }>(`
    SELECT t.relname AS "table", (SELECT json_agg(a.attname ORDER BY k.n) FROM unnest(x.indkey::int2[]) WITH ORDINALITY k(num, n)
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.num) AS columns
    FROM pg_index x JOIN pg_class t ON t.oid = x.indrelid WHERE t.relnamespace = 'public'::regnamespace`);
  const isThere = (c: Candidate): boolean => present.some((p) => p.table === c.table && c.columns.every((name, n) => p.columns?.[n] === name));

  const before = (await measure(reader, queries[i].sql)).ms;
  let best: { candidate: Candidate; ms: number; sizeBytes: number } | undefined;
  for (const candidate of candidatesFor(plan, design.tables).filter((c) => !isThere(c))) {
    const name = indexName(candidate);
    await owner.query(`CREATE INDEX ${q(name)} ON ${on(candidate)}`);
    const { ms } = await measure(reader, queries[i].sql);
    if (ms !== null && (before === null || (ms < before * 0.7 && before - ms > 1)) && (!best || ms < best.ms * 0.9)) {
      const { rows } = await owner.query<{ size: string }>(`SELECT pg_relation_size('public.${q(name).replace(/'/g, "''")}') AS size`);
      best = { candidate, ms, sizeBytes: Number(rows[0].size) };
    }
    await owner.query(`DROP INDEX ${q(name)}`);
  }
  if (!best) return;
  const { candidate, ms, sizeBytes } = best;
  // It stays, so that the next query is measured with it in place
  await owner.query(`CREATE INDEX ${q(indexName(candidate))} ON ${on(candidate)}`);
  const helps = [{ query: i, beforeMs: before, afterMs: ms }];
  kept.push({ table: candidate.table, columns: candidate.columns, sql: `CREATE INDEX ${q(indexName(candidate))} ON ${on(candidate)};`, sizeBytes, helps });
}

const indexName = (c: Candidate): string => trunc(`idx_${c.table}_${c.columns.join('_')}`);
const on = (c: Candidate): string => `${q(c.table)} (${c.columns.map(q).join(', ')})`;
