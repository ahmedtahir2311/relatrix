import type { Client } from 'pg';
import type { LabConfig, TenantAction, TenantsReport } from '@relatrix/contracts';
import { formatSQL, generate, postgresBuilder, sqlLiteral, type ColumnDef, type Design, type RelationshipDef, type TableDef } from '@relatrix/engine';
import { ExpectedError } from '../../../common/error-tracking';
import type { Sandbox } from '../../../integrations/sandbox/sandbox.service';
import type { IDbDriver } from '../../../integrations/target-db/db-driver.interface';
import type { ConnectionsService } from '../../connections';
import type { RunContext } from './context';
import { createTables } from './fill';

const { q } = postgresBuilder;
type Row = Record<string, unknown>;

/** From a table up to the table of tenants, a link at a time. */
type Path = RelationshipDef[];

interface Owned {
  table: TableDef;
  path: Path;
  key: ColumnDef[];
  /** A row of the other tenant, and one of our own. */
  theirs: Row;
  ours: Row;
  theirCount: number;
}

export async function checkTenants(
  { run, config, schema, progress }: RunContext<LabConfig<'tenants'>>,
  sandbox: Sandbox,
  connections: ConnectionsService,
): Promise<TenantsReport> {
  const design: Design = schema;
  const tenants = design.tables.find((t) => t.id === config.tenantTableId);
  const tenantKey = tenants?.columns.filter((c) => c.isPrimaryKey) ?? [];
  if (!tenants || tenantKey.length !== 1) throw new ExpectedError('The table of tenants needs a primary key of one column.');
  if (config.identity === 'supabase' && tenantKey[0].dataType !== 'UUID') throw new ExpectedError(`auth.uid() is a UUID, and ${tenants.name}.${tenantKey[0].name} is not.`);

  const notes: string[] = [];
  const policies = config.connectionId
    ? await connections.use(await postgresOnly(connections, config.connectionId, run.userId), (driver) => copyPolicies(driver, notes))
    : [config.policies ?? ''];

  await progress(20, 'Filling a throwaway database for two tenants');
  const owner = await sandbox.owner();
  await createTables(owner, design, schema.name);
  if (config.identity === 'supabase') await owner.query(SUPABASE);
  await owner.query(`GRANT USAGE ON SCHEMA public TO ${sandbox.appRole}`);
  await owner.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${sandbox.appRole}`);

  const paths = new Map(design.tables.map((t) => [t.id, pathTo(design, t, tenants)]));
  const { tables, data } = generate(design, { seed: 7, realistic: false, rows: Object.fromEntries(design.tables.map((t) => [t.id, t === tenants ? 2 : 30])) });
  for (const [i, name] of ['Tenant A', 'Tenant B'].entries()) {
    const text = tenants.columns.find((c) => c.dataType === 'VARCHAR' && !c.isPrimaryKey && !c.isUnique);
    const row = data.get(tenants.id)![i];
    if (row && text) row[text.name] = name;
  }
  await owner.query(formatSQL(tables, data, 'postgresql'));
  // All of this comes from the rows as they were made, before any rule can hide them
  const [us, them] = data.get(tenants.id)!.map((r) => r[tenantKey[0].name]);
  const owned = tables.flatMap((t): Owned[] => {
    const path = paths.get(t.id);
    const key = t.columns.filter((c) => c.isPrimaryKey);
    if (!path || key.length === 0) return [];
    const of = (tenant: unknown): Row[] => data.get(t.id)!.filter((r) => ownerOf(r, path, t, design, data, tenantKey[0]) === tenant);
    const [ours, theirs] = [of(us), of(them)];
    return ours.length > 0 && theirs.length > 0 ? [{ table: t, path, key, ours: ours[0], theirs: theirs[0], theirCount: theirs.length }] : [];
  });

  await progress(45, 'Adding the policies');
  for (const sql of policies.filter((p) => p.trim())) {
    try {
      await owner.query(sql);
    } catch (err) {
      const message = (err as Error).message;
      if (!config.connectionId) throw new ExpectedError(`The policies did not run: ${message}`);
      notes.push(`Could not copy a policy, so its table is tested without: ${message}. ${sql.split('\n')[0]}`);
    }
  }

  await progress(60, 'Trying to reach the other tenant’s rows');
  const app = await sandbox.app();
  const identify = config.identity === 'supabase' ? 'request.jwt.claim.sub' : config.settingName;
  const attempt = (o: Owned): Promise<Attempt> => tryTable(app, o, identify, String(us));
  const results = new Map<Owned, Attempt>();
  for (const o of owned) results.set(o, await attempt(o));

  const report: TenantsReport['tables'] = tables.map((t) => {
    const path = paths.get(t.id);
    const o = owned.find((x) => x.table === t);
    const result = o && results.get(o);
    if (!path) notes.push(`${t.name} has no link to ${tenants.name}, so every tenant shares it. It was not tested.`);
    else if (!o) notes.push(`${t.name} could not be tested: it needs a primary key.`);
    return {
      name: t.name,
      path: path ? describePath(design, t, path) : null,
      leaks: result?.leaks ?? [],
      ownRowsVisible: result?.ownRowsVisible ?? true,
      fix: result && (result.leaks.length > 0 || !result.ownRowsVisible) ? fixFor(t, path!, design, tenantKey[0], config) : null,
    };
  });

  const fixes = report.flatMap((t) => (t.fix ? [t.fix] : []));
  let fixesWork: boolean | null = null;
  if (fixes.length > 0) {
    await progress(80, 'Checking that the fixes work');
    for (const fix of fixes) await owner.query(fix);
    fixesWork = true;
    for (const o of owned) {
      const again = await attempt(o);
      if (again.leaks.length > 0 || !again.ownRowsVisible) fixesWork = false;
    }
  }
  return { kind: 'tenants', tables: report, fixesWork, notes };
}

// ── Whose row is it? ─────────────────────────────────────────────────────────

/** The shortest way up to the tenants, preferring links that are always there. */
export function pathTo(design: Design, table: TableDef, tenants: TableDef): Path | null {
  let paths: Array<{ at: TableDef; path: Path }> = [{ at: table, path: [] }];
  const seen = new Set([table.id]);
  while (paths.length > 0) {
    const done = paths.find((p) => p.at === tenants);
    if (done) return done.path;
    const next: typeof paths = [];
    for (const { at, path } of paths) {
      const isRequired = (r: RelationshipDef): boolean => !at.columns.find((c) => c.id === r.sourceColumnId)?.isNullable;
      const links = design.relationships.filter((r) => r.sourceTableId === at.id && !seen.has(r.targetTableId)).sort((a, b) => Number(isRequired(b)) - Number(isRequired(a)));
      for (const link of links) {
        const parent = design.tables.find((t) => t.id === link.targetTableId);
        if (!parent || seen.has(parent.id)) continue;
        seen.add(parent.id);
        next.push({ at: parent, path: [...path, link] });
      }
    }
    paths = next;
  }
  return null;
}

function ownerOf(row: Row, path: Path, table: TableDef, design: Design, data: Map<string, Row[]>, tenantKey: ColumnDef): unknown {
  let current: Row | undefined = row;
  let at = table;
  for (const link of path) {
    const [from, parent] = [at.columns.find((c) => c.id === link.sourceColumnId)!, design.tables.find((t) => t.id === link.targetTableId)!];
    const to = parent.columns.find((c) => c.id === link.targetColumnId)!;
    const value: unknown = current?.[from.name];
    current = data.get(parent.id)?.find((r) => r[to.name] === value);
    at = parent;
  }
  return current?.[tenantKey.name];
}

function describePath(design: Design, table: TableDef, path: Path): string {
  return [table.name, ...path.map((l) => design.tables.find((t) => t.id === l.targetTableId)!.name)].join(' → ');
}

// ── Trying ───────────────────────────────────────────────────────────────────

interface Attempt {
  leaks: TenantAction[];
  ownRowsVisible: boolean;
}

async function tryTable(app: Client, { table, path, key, ours, theirs, theirCount }: Owned, setting: string, us: string): Promise<Attempt> {
  const t = q(table.name);
  const literal = (c: ColumnDef, row: Row): string => sqlLiteral(row[c.name], c.dataType, 'postgresql');
  const where = (row: Row): string => key.map((c) => `${q(c.name)} = ${literal(c, row)}`).join(' AND ');
  /** Rows reached, or null when row-level security refused. Leaves nothing behind. */
  const reach = async (sql: string): Promise<number | null> => {
    await app.query('BEGIN');
    try {
      await app.query('SELECT set_config($1, $2, true)', [setting, us]);
      return (await app.query(sql)).rowCount ?? 0;
    } catch (err) {
      // Refused by a policy. Any other refusal, such as by a foreign key, comes
      // after the policies let it through.
      return (err as { code?: string }).code === '42501' ? null : 1;
    } finally {
      await app.query('ROLLBACK');
    }
  };

  const leaks: TenantAction[] = [];
  const visible = await reach(`SELECT 1 FROM ${t} WHERE ${where(theirs)}`);
  if (visible) leaks.push('read');

  const link = path[0]?.sourceColumnId;
  const copy: Row = { ...theirs };
  for (const c of table.columns) if ((c.isPrimaryKey || c.isUnique) && c.id !== link) copy[c.name] = another(c, theirs[c.name], theirCount);
  // A new tenant is not a row in someone else's name
  if (path.length > 0) {
    const values = table.columns.map((c) => literal(c, copy)).join(', ');
    if (await reach(`INSERT INTO ${t} (${table.columns.map((c) => q(c.name)).join(', ')}) VALUES (${values})`)) leaks.push('add');
  }
  const plain = table.columns.find((c) => !c.isPrimaryKey) ?? key[0];
  if (await reach(`UPDATE ${t} SET ${q(plain.name)} = ${q(plain.name)} WHERE ${where(theirs)}`)) leaks.push('change');
  if (await reach(`DELETE FROM ${t} WHERE ${where(theirs)}`)) leaks.push('delete');
  const via = table.columns.find((c) => c.id === link);
  if (via && !via.isPrimaryKey && theirs[via.name] !== ours[via.name] && (await reach(`UPDATE ${t} SET ${q(via.name)} = ${literal(via, theirs)} WHERE ${where(ours)}`))) leaks.push('give away');
  return { leaks, ownRowsVisible: (await reach(`SELECT 1 FROM ${t} WHERE ${where(ours)}`)) === 1 };
}

/** A key or a unique value that no row has yet. */
function another(c: ColumnDef, value: unknown, n: number): unknown {
  switch (c.dataType) {
    case 'UUID': return 'ffffffff-ffff-4fff-8fff-ffffffffffff';
    case 'SERIAL':
    case 'INTEGER':
    case 'BIGINT':
    case 'DECIMAL': return 9_000_000 + n;
    case 'VARCHAR':
    case 'TEXT': return `tenant-check-${n}`;
    case 'DATE': return '1901-01-01';
    case 'TIMESTAMP': return '1901-01-01T00:00:00Z';
    default: return value;
  }
}

// ── The rule that closes a leak ──────────────────────────────────────────────

export function fixFor(table: TableDef, path: Path, design: Design, tenantKey: ColumnDef, config: Pick<LabConfig<'tenants'>, 'identity' | 'settingName'>): string {
  const type = postgresBuilder.PG_TYPE_MAP[tenantKey.dataType === 'SERIAL' ? 'INTEGER' : tenantKey.dataType].replace(/\(.*\)/, '');
  const who = config.identity === 'supabase' ? '(SELECT auth.uid())' : `NULLIF(current_setting('${config.settingName}', true), '')::${type}`;
  const t = q(table.name);
  const column = (owner: TableDef, id: string): string => q(owner.columns.find((c) => c.id === id)!.name);

  let rule: string;
  if (path.length === 0) rule = `${q(tenantKey.name)} = ${who}`;
  else if (path.length === 1 && path[0].targetColumnId === tenantKey.id) rule = `${column(table, path[0].sourceColumnId)} = ${who}`;
  else {
    // Up to the table before the tenants, which holds their key itself
    const last = path[path.length - 1];
    const direct = last.targetColumnId === tenantKey.id;
    const steps = direct ? path.slice(0, -1) : path;
    let from = '';
    let at = table;
    let alias = t;
    let first = '';
    steps.forEach((link, i) => {
      const parent = design.tables.find((x) => x.id === link.targetTableId)!;
      const [name, on] = [`p${i + 1}`, `p${i + 1}.${column(parent, link.targetColumnId)} = ${alias}.${column(at, link.sourceColumnId)}`];
      if (i === 0) [from, first] = [`${q(parent.name)} AS ${name}`, on];
      else from += `\n      JOIN ${q(parent.name)} AS ${name} ON ${on}`;
      [at, alias] = [parent, name];
    });
    rule = `EXISTS (\n    SELECT 1 FROM ${from}\n    WHERE ${first}\n      AND ${alias}.${direct ? column(at, last.sourceColumnId) : q(tenantKey.name)} = ${who}\n  )`;
  }
  // Policies add up, so one that lets too much through has to go
  return [
    `DO $$ DECLARE p record; BEGIN\n  FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = '${table.name.replace(/'/g, "''")}' LOOP\n    EXECUTE format('DROP POLICY %I ON %I', p.policyname, '${table.name.replace(/'/g, "''")}');\n  END LOOP;\nEND $$;`,
    `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`,
    `CREATE POLICY tenant_isolation ON ${t}\n  USING (${rule})\n  WITH CHECK (${rule});`,
  ].join('\n');
}

// ── Policies that are already there ──────────────────────────────────────────

/** What policies written for Supabase call. */
const SUPABASE = `
  CREATE SCHEMA auth;
  GRANT USAGE ON SCHEMA auth TO PUBLIC;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT 'authenticated'::text $$;
  CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT jsonb_build_object('sub', auth.uid(), 'role', 'authenticated') $$;`;

async function postgresOnly(connections: ConnectionsService, id: string, userId: string) {
  const connection = await connections.find(id, userId);
  if (connection.row.dialect !== 'postgresql') throw new ExpectedError('MySQL has no row-level security, so there is nothing to check.');
  return connection;
}

/** The policies of a database, as SQL. Reads its catalog and nothing else. */
async function copyPolicies(driver: IDbDriver, notes: string[]): Promise<string[]> {
  const query = async <T>(sql: string): Promise<T[]> => (await driver.executeQuery(sql)).rows as T[];
  const tables = await query<{ name: string }>(
    `SELECT relname AS name FROM pg_catalog.pg_class WHERE relnamespace = (SELECT oid FROM pg_catalog.pg_namespace WHERE nspname = current_schema()) AND relkind IN ('r', 'p') AND relrowsecurity`,
  );
  const policies = await query<{ table: string; name: string; permissive: string; roles: string; cmd: string; using: string | null; check: string | null }>(
    `SELECT tablename AS "table", policyname AS name, permissive, array_to_string(roles, ',') AS roles, cmd, qual AS "using", with_check AS "check" FROM pg_catalog.pg_policies WHERE schemaname = current_schema()`,
  );
  if (tables.length === 0) notes.push('No table in that database has row-level security switched on.');
  const known = ['public', 'authenticated', 'anon'];
  return [
    ...tables.map((t) => `ALTER TABLE ${q(t.name)} ENABLE ROW LEVEL SECURITY;`),
    ...policies.flatMap((p) => {
      const roles = p.roles.split(',').filter((r) => known.includes(r));
      if (roles.length === 0) {
        notes.push(`Left out policy ${p.name} on ${p.table}: it is only for ${p.roles}.`);
        return [];
      }
      return [`CREATE POLICY ${q(p.name)} ON ${q(p.table)} AS ${p.permissive === 'RESTRICTIVE' ? 'RESTRICTIVE' : 'PERMISSIVE'} FOR ${p.cmd} TO ${roles.map((r) => (r === 'public' ? 'PUBLIC' : r)).join(', ')}${p.using ? `\nUSING (${p.using})` : ''}${p.check ? `\nWITH CHECK (${p.check})` : ''};`];
    }),
  ];
}
