import type { Client } from 'pg';
import { buildSQL, formatSQL, generate, multiplySql, postgresBuilder, type Design } from '@relatrix/engine';
import type { Sandbox } from '../../../integrations/sandbox/sandbox.service';

/** Rows that are made one by one. The rest are copies the database makes itself. */
const MADE = 5_000;

export async function createTables(owner: Client, design: Design, name: string): Promise<void> {
  await owner.query(buildSQL(design.tables, design.relationships, { mode: 'replace', schemaName: name, dialect: 'postgresql' }));
}

/** Creates the tables and fills them to about the size asked for. Returns the rows of each table. */
export async function fill(sandbox: Sandbox, design: Design, name: string, targets: Record<string, number>, seed = 1): Promise<Record<string, number>> {
  const owner = await sandbox.owner();
  await createTables(owner, design, name);
  await owner.query('SET session_replication_role = replica');

  const factor = Math.max(1, Math.ceil(Math.max(0, ...Object.values(targets)) / MADE));
  const rows = Object.fromEntries(design.tables.map((t) => [t.id, targets[t.id] ? Math.max(1, Math.round(targets[t.id] / factor)) : 0]));
  const { tables, data } = generate(design, { rows, seed, realistic: true });
  await owner.query(formatSQL(tables, data, 'postgresql'));
  await multiply(owner, design, factor, 1);
  await owner.query('ANALYZE');
  return countRows(owner, design);
}

export async function multiply(owner: Client, design: Design, factor: number, step: number): Promise<void> {
  for (const sql of multiplySql(design, factor, step)) await owner.query(sql);
}

export async function countRows(client: Client, design: Design): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const t of design.tables) {
    counts[t.id] = Number((await client.query<{ n: string }>(`SELECT count(*) AS n FROM ${postgresBuilder.q(t.name)}`)).rows[0].n);
  }
  return counts;
}
