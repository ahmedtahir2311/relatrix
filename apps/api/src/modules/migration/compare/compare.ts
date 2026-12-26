import type { ChangeRisk, DataType, SchemaChange } from '@relatrix/contracts';
import { isExpression, sameDefault } from '../../../integrations/target-db/default-value';
import type { DbColumn, DbForeignKey, DbKey, DbSnapshot, DbTable } from '../../../integrations/target-db/db-snapshot';
import type { ColumnDef, TableDef } from '../sql-builder';
import type { Design } from './design';
import { WRITERS, nativeType, type ColumnUpdate } from './writer';

export interface Comparison {
  changes: SchemaChange[];
  notes: string[];
  /** In the order they have to run. */
  statements: string[];
}

// The order in which changes are safe to make
const STEPS = [
  'rename', 'dropForeignKeys', 'pauseNumbering', 'dropKeys', 'createTables', 'addColumns', 'updateColumns',
  'dropColumns', 'dropTables', 'addKeys', 'startNumbering', 'addIndexes', 'addForeignKeys',
] as const;

interface Link {
  table: string;
  column: string;
  refTable: string;
  refColumn: string;
  onDelete: DbForeignKey['onDelete'];
}

/**
 * What would make the database match the design.
 *
 * `base` is the design as it was when it last matched this database. It tells
 * a renamed column from a dropped and a new one, and what was taken out of the
 * design from what was never in it. Only the first kind is ever removed: the
 * database may hold tables and columns that belong to something else.
 */
export function compareDesign(wanted: Design, database: DbSnapshot, base?: Design): Comparison {
  const { dialect } = database;
  const w = WRITERS[dialect];
  const db = structuredClone(database);
  const design = structuredClone(wanted);
  const changes: SchemaChange[] = [];
  const notes: string[] = [];
  const steps = Object.fromEntries(STEPS.map((s) => [s, [] as string[]])) as Record<(typeof STEPS)[number], string[]>;

  const change = (risk: ChangeRisk, table: string, column: string | undefined, summary: string, warning?: string): void => {
    changes.push({ table, ...(column !== undefined && { column }), summary, risk, ...(warning !== undefined && { warning }) });
  };

  const names = new Set(db.tables.flatMap((t) => [t.primaryKey, ...t.uniques, ...t.indexes, ...t.foreignKeys].map((k) => k?.name.toLowerCase())));
  /** A key name nothing else has. Old names stay when a column is renamed. */
  const freeName = (name: string): string => {
    let free = w.fit(name);
    for (let n = 2; names.has(free.toLowerCase()); n++) free = `${w.fit(name).slice(0, 59)}_${n}`;
    names.add(free.toLowerCase());
    return free;
  };

  // MySQL ignores case in column names, and on some systems in table names
  const find = <T extends { name: string }>(list: T[], name: string): T | undefined =>
    list.find((x) => x.name === name) ?? (dialect === 'mysql' ? list.find((x) => x.name.toLowerCase() === name.toLowerCase()) : undefined);

  // ── Renames ────────────────────────────────────────────────────────────────

  const baseTables = new Map(base?.tables.map((t) => [t.id, t]));
  /** The old name is free for the taking, or a new table or column has taken it. */
  const gaveUp = (name: string, now: Array<{ id: string; name: string }>, before: Array<{ id: string }>): boolean => {
    const holder = find(now, name);
    return !holder || !before.some((b) => b.id === holder.id);
  };
  for (const t of design.tables) {
    const before = baseTables.get(t.id);
    const existing = before && before.name !== t.name ? find(db.tables, before.name) : undefined;
    if (!existing || find(db.tables, t.name) || !gaveUp(existing.name, design.tables, base!.tables)) continue;
    const old = existing.name;
    steps.rename.push(`ALTER TABLE ${w.q(old)} RENAME TO ${w.q(t.name)};`);
    change('safe', t.name, undefined, `Rename table ${old} to ${t.name}`, 'Queries that use the old name will stop working.');
    existing.name = t.name;
    for (const fk of db.tables.flatMap((x) => x.foreignKeys)) if (fk.refTable === old) fk.refTable = t.name;
  }

  /** Tables that are in both, with the name the database uses. */
  const pairs: Array<{ table: TableDef; existing: DbTable; before: TableDef | undefined }> = [];
  for (const table of design.tables) {
    const existing = find(db.tables, table.name);
    if (!existing) continue;
    table.name = existing.name;
    const before = baseTables.get(table.id);
    pairs.push({ table, existing, before });

    for (const c of table.columns) {
      const old = before?.columns.find((b) => b.id === c.id);
      const column = old && old.name !== c.name ? find(existing.columns, old.name) : undefined;
      if (column && !find(existing.columns, c.name) && gaveUp(column.name, table.columns, before!.columns)) {
        const from = column.name;
        steps.rename.push(`ALTER TABLE ${w.q(table.name)} RENAME COLUMN ${w.q(from)} TO ${w.q(c.name)};`);
        change('safe', table.name, c.name, `Rename ${from} to ${c.name}`, 'Queries that use the old name will stop working.');
        const renamed = (list: string[]): string[] => list.map((n) => (n === from ? c.name : n));
        column.name = c.name;
        for (const k of [existing.primaryKey, ...existing.uniques, ...existing.indexes, ...existing.foreignKeys]) if (k) k.columns = renamed(k.columns);
        for (const fk of db.tables.flatMap((x) => x.foreignKeys)) if (fk.refTable === table.name) fk.refColumns = renamed(fk.refColumns);
      }
    }
    // Only once every old name is free
    for (const c of table.columns) c.name = find(existing.columns, c.name)?.name ?? c.name;
  }

  // ── What the design links ──────────────────────────────────────────────────

  const links = new Map<string, Link>();
  const linkKey = (l: Omit<Link, 'onDelete'>): string => JSON.stringify([l.table, l.column, l.refTable, l.refColumn]);
  const designTables = new Map(design.tables.map((t) => [t.id, t]));
  for (const r of design.relationships) {
    const [from, to] = [designTables.get(r.sourceTableId), designTables.get(r.targetTableId)];
    const column = from?.columns.find((c) => c.id === r.sourceColumnId);
    const refColumn = to?.columns.find((c) => c.id === r.targetColumnId);
    if (!from || !to || !column || !refColumn) continue;
    const link = { table: from.name, column: column.name, refTable: to.name, refColumn: refColumn.name, onDelete: r.onDelete };
    links.set(linkKey(link), link);
    // Both sides of a MySQL foreign key need the same type, down to UNSIGNED and the collation
    const parent = find(db.tables, to.name)?.columns.find((c) => c.name === refColumn.name);
    if (dialect === 'mysql' && parent && !find(find(db.tables, from.name)?.columns ?? [], column.name) && parent.dataTypes.includes(column.dataType)) {
      column.nativeType = nativeType(parent);
    }
  }

  // ── New and removed tables ─────────────────────────────────────────────────

  const collations = db.tables.flatMap((t) => t.columns.map((c) => c.collation)).filter((c) => c?.startsWith('utf8mb4'));
  const collation = mostCommon(collations as string[]);
  const newTables = new Set<string>();
  for (const t of design.tables) {
    if (pairs.some((p) => p.table === t)) continue;
    newTables.add(t.name);
    steps.createTables.push(w.createTable(t, collation));
    change('safe', t.name, undefined, `Create table ${t.name} with ${count(t.columns.length, 'column')}`);
  }

  const droppedTables = new Set<string>();
  const foreign: string[] = [];
  for (const t of db.tables) {
    if (pairs.some((p) => p.existing === t)) continue;
    const wasOurs = base?.tables.some((b) => find([t], b.name) && !designTables.has(b.id));
    if (!wasOurs) {
      foreign.push(t.name);
      continue;
    }
    droppedTables.add(t.name);
    steps.dropTables.push(`DROP TABLE ${w.q(t.name)};`);
    change('loses_data', t.name, undefined, `Drop table ${t.name}`, 'Deletes the table and every row in it.');
  }
  if (foreign.length > 0) notes.push(`Left alone, because they were never in this design: ${list(foreign)}.`);

  // ── Columns and keys ───────────────────────────────────────────────────────

  /** Columns whose foreign keys must be off while they change. */
  const disturbed = new Set<string>();
  const at = (table: string, column: string): string => JSON.stringify([table, column]);
  const droppedColumns = new Set<string>();

  for (const { table, existing, before } of pairs) {
    const name = table.name;
    const extra: string[] = [];
    for (const c of existing.columns) {
      if (find(table.columns, c.name)) continue;
      const wasOurs = before?.columns.some((b) => find([c], b.name) && !table.columns.some((d) => d.id === b.id));
      if (!wasOurs) {
        extra.push(c.name);
        continue;
      }
      droppedColumns.add(at(name, c.name));
      disturbed.add(at(name, c.name));
      if (c.autoIncrement) steps.pauseNumbering.push(...w.pauseNumbering(name, c));
      steps.dropColumns.push(`ALTER TABLE ${w.q(name)} DROP COLUMN ${w.q(c.name)};`);
      change('loses_data', name, c.name, `Drop ${c.name}`, 'Deletes the values this column holds in every row.');
    }
    if (extra.length > 0) notes.push(`Left alone in ${name}, because they were never in this design: ${list(extra)}.`);

    // Primary key
    const wantedKey = table.columns.filter((c) => c.isPrimaryKey).map((c) => c.name);
    const currentKey = existing.primaryKey;
    const removesKey = wantedKey.length === 0 && !!before?.columns.some((c) => c.isPrimaryKey);
    const keyChanges = !sameSet(wantedKey, currentKey?.columns ?? []) && (wantedKey.length > 0 || removesKey);
    if (currentKey && keyChanges) {
      steps.dropKeys.push(w.dropPrimaryKey(name, currentKey));
      for (const c of currentKey.columns) disturbed.add(at(name, c));
    } else if (currentKey && wantedKey.length === 0) {
      notes.push(`${name} keeps its primary key (${currentKey.columns.join(', ')}), which was never in this design.`);
    }
    if (keyChanges && wantedKey.length > 0) {
      steps.addKeys.push(`ALTER TABLE ${w.q(name)} ADD CONSTRAINT ${w.q(freeName(`pk_${name}`))} PRIMARY KEY (${wantedKey.map(w.q).join(', ')});`);
      change('may_fail', name, undefined, `Make ${wantedKey.join(' and ')} the primary key`, 'Refused if two rows have the same value, or one is empty.');
    } else if (keyChanges) {
      change('safe', name, undefined, 'Remove the primary key');
    }

    for (const c of table.columns) {
      const current = find(existing.columns, c.name);
      const old = before?.columns.find((b) => b.id === c.id);
      if (!current) {
        addColumn(name, c);
        continue;
      }
      if (current.generated) {
        notes.push(`${name}.${c.name} is calculated by the database and stays as it is.`);
        continue;
      }
      updateColumn(name, c, current, old, currentKey, keyChanges);

      // Unique keys on this column alone
      const own = existing.uniques.filter((k) => k.columns.length === 1 && k.columns[0] === c.name);
      const wantsUnique = !c.isPrimaryKey && (c.isUnique || (dialect === 'mysql' && c.dataType === 'SERIAL'));
      if (wantsUnique && own.length === 0 && !(currentKey?.columns.length === 1 && currentKey.columns[0] === c.name && !keyChanges)) {
        steps.addKeys.push(`ALTER TABLE ${w.q(name)} ADD CONSTRAINT ${w.q(freeName(`uq_${name}_${c.name}`))} UNIQUE (${w.q(c.name)});`);
        change('may_fail', name, c.name, `Make ${c.name} unique`, 'Refused if two rows have the same value.');
      } else if (!wantsUnique && !c.isPrimaryKey && own.length > 0) {
        if (old?.isUnique || old?.isPrimaryKey) {
          for (const k of own) steps.dropKeys.push(w.dropUnique(name, k));
          disturbed.add(at(name, c.name));
          change('safe', name, c.name, `Allow the same ${c.name} more than once`);
        } else {
          notes.push(`${name}.${c.name} stays unique in the database. It never was in this design.`);
        }
      }
    }
  }

  function addColumn(table: string, c: ColumnDef): void {
    const key = freeName(`uq_${table}_${c.name}`);
    steps.addColumns.push(w.addColumn(table, c, key));
    const required = !effectivelyNullable(c) && c.dataType !== 'SERIAL' && w.defaultOf(c) === null;
    if (required) {
      change('may_fail', table, c.name, `Add ${c.name} (${w.typeOf(c)}), required`,
        dialect === 'postgresql'
          ? 'Refused if the table has rows, as they would have no value. Give it a default, or let it be empty.'
          : 'Rows that are already there get 0 or an empty text. Refused if that is not a valid value.');
    } else {
      change('safe', table, c.name, `Add ${c.name} (${w.typeOf(c)})`);
    }
    // MySQL got the key along with a column that numbers itself
    if (c.isUnique && !c.isPrimaryKey && !(dialect === 'mysql' && c.dataType === 'SERIAL')) {
      steps.addKeys.push(`ALTER TABLE ${w.q(table)} ADD CONSTRAINT ${w.q(key)} UNIQUE (${w.q(c.name)});`);
      if (w.defaultOf(c) !== null) {
        change('may_fail', table, c.name, `Make ${c.name} unique`, 'Refused if the table has more than one row, as they all get the same default.');
      }
    }
  }

  function updateColumn(table: string, c: ColumnDef, current: DbColumn, old: ColumnDef | undefined, key: DbKey | null, keyChanges: boolean): void {
    const wants = { type: !fits(c, current), numbers: c.dataType === 'SERIAL' };
    const update: ColumnUpdate = {
      table, design: { ...c, isNullable: effectivelyNullable(c) }, current, type: wants.type, nullable: false, default: 'keep', numbering: 'keep',
    };

    if (wants.type) {
      const [risk, warning] = conversionRisk(current.dataTypes[0], c.dataType);
      change(risk, table, c.name, `Change ${c.name} from ${current.type} to ${w.typeOf(c)}`, warning);
    }
    if (wants.numbers && !current.autoIncrement) {
      update.numbering = 'start';
      change('safe', table, c.name, `Let the database number ${c.name}`);
    } else if (!wants.numbers && current.autoIncrement && (wants.type || c.dataType === 'INTEGER')) {
      update.numbering = 'stop';
      change('safe', table, c.name, `Stop numbering ${c.name}`, 'New rows will have to bring their own value.');
    }

    // A key makes its columns required by itself
    if (update.design.isNullable !== current.isNullable && !(c.isPrimaryKey && keyChanges) && !wants.numbers) {
      update.nullable = true;
      if (update.design.isNullable) change('safe', table, c.name, `Let ${c.name} be empty`);
      else change('may_fail', table, c.name, `Make ${c.name} required`, 'Refused if a row has no value for it.');
    }

    if (!wants.numbers && update.numbering !== 'stop') {
      if (c.defaultValue) {
        const same = sameDefault(c.defaultValue, current.defaultValue);
        if (same === 'unknown') {
          notes.push(`Check the default of ${table}.${c.name} yourself: the database has ${current.defaultValue}, the design ${c.defaultValue}.`);
        } else if (!same) {
          update.default = 'set';
          change('safe', table, c.name, `Set the default of ${c.name} to ${c.defaultValue}`, 'For new rows. The others keep their value.');
        }
      } else if (current.defaultValue !== null && old?.defaultValue && !isExpression(current.defaultValue)) {
        update.default = 'drop';
        change('safe', table, c.name, `Remove the default of ${c.name}`);
      }
    } else if (c.defaultValue && update.numbering === 'stop') {
      update.default = 'set';
    }

    const pausesForKey = dialect === 'mysql' && current.autoIncrement && keyChanges && !!key?.columns.includes(c.name);
    if (pausesForKey) {
      steps.pauseNumbering.push(...w.pauseNumbering(table, current));
      if (wants.numbers) update.numbering = 'start';
    }
    const changesNow = update.type || update.nullable || update.default !== 'keep' || update.numbering === 'stop';
    if (changesNow) {
      const statements = w.updateColumn(update);
      // It has to stop before its key goes
      const step = dialect === 'mysql' && update.numbering === 'stop' && !pausesForKey ? steps.pauseNumbering : steps.updateColumns;
      step.push(...statements);
    }
    if (update.numbering === 'start') steps.startNumbering.push(...w.startNumbering(update));
    // MySQL refuses any MODIFY that could affect a foreign key
    if (update.type || (dialect === 'mysql' && (changesNow || update.numbering === 'start' || pausesForKey))) disturbed.add(at(table, c.name));
  }

  function fits(c: ColumnDef, current: DbColumn): boolean {
    if (c.dataType === 'SERIAL') return current.dataTypes.includes('INTEGER') || (current.autoIncrement && current.dataTypes.includes('BIGINT'));
    // A type Relatrix has no name for is imported as TEXT
    if (current.dataTypes.length === 0) return c.dataType === 'TEXT';
    if (current.dataTypes.includes(c.dataType)) return true;
    // MySQL can't index TEXT, so it was made a VARCHAR
    return dialect === 'mysql' && c.dataType === 'TEXT' && w.typeOf(c) !== 'TEXT' && current.dataTypes.includes('VARCHAR');
  }

  // ── Foreign keys ───────────────────────────────────────────────────────────

  const baseLinks = new Set(base ? linksOf(base) : []);
  const add = (table: string, name: string, fk: Pick<DbForeignKey, 'columns' | 'refTable' | 'refColumns'>, onDelete: string): void => {
    steps.addForeignKeys.push(
      `ALTER TABLE ${w.q(table)} ADD CONSTRAINT ${w.q(name)} FOREIGN KEY (${fk.columns.map(w.q).join(', ')})` +
        ` REFERENCES ${w.q(fk.refTable)} (${fk.refColumns.map(w.q).join(', ')}) ON DELETE ${onDelete};`,
    );
  };
  const rule = (action: string): string => action.replace('_', ' ');
  const equalRules = (a: string, b: string): boolean => {
    // The same thing in MySQL
    const plain = (x: string): string => (dialect === 'mysql' && x === 'RESTRICT' ? 'NO_ACTION' : x);
    return plain(a) === plain(b);
  };

  const present = new Set<string>();
  for (const t of db.tables) {
    for (const fk of t.foreignKeys) {
      const single = fk.columns.length === 1 && !droppedTables.has(t.name) && !droppedTables.has(fk.refTable);
      const key = linkKey({ table: t.name, column: fk.columns[0], refTable: fk.refTable, refColumn: fk.refColumns[0] });
      const link = single ? links.get(key) : undefined;
      const parts = [...fk.columns.map((c) => at(t.name, c)), ...fk.refColumns.map((c) => at(fk.refTable, c))];
      const drop = (): void => void steps.dropForeignKeys.push(w.dropForeignKey(t.name, fk));

      if (link) present.add(key);
      if (link && !fk.setsDefault && !equalRules(link.onDelete, fk.onDelete)) {
        drop();
        add(t.name, fk.name, fk, rule(link.onDelete));
        change('safe', t.name, link.column, `When a ${fk.refTable} row is deleted: ${rule(link.onDelete)} instead of ${rule(fk.onDelete)}`);
      } else if (droppedTables.has(t.name) || parts.some((p) => droppedColumns.has(p))) {
        drop();
      } else if (droppedTables.has(fk.refTable)) {
        // Someone else's table still needs it: the database will refuse, and say so
        if (pairs.some((p) => p.existing === t)) drop();
      } else if (!link && single && baseLinks.has(key)) {
        drop();
        change('safe', t.name, fk.columns[0], `Stop linking ${fk.columns[0]} to ${fk.refTable}`, 'Rows may then point at something that is not there.');
      } else {
        if (!link && single && pairs.some((p) => p.existing === t) && pairs.some((p) => p.existing.name === fk.refTable)) {
          notes.push(`${t.name}.${fk.columns[0]} keeps its link to ${fk.refTable}, which was never in this design.`);
        }
        if (parts.some((p) => disturbed.has(p))) {
          drop();
          add(t.name, fk.name, fk, fk.setsDefault ? 'SET DEFAULT' : rule(fk.onDelete));
        }
      }
    }
  }

  for (const [key, link] of links) {
    if (present.has(key)) continue;
    const existing = db.tables.find((t) => t.name === link.table);
    const keys = existing ? [existing.primaryKey, ...existing.uniques, ...existing.indexes] : [];
    if (!keys.some((k) => k?.columns[0] === link.column)) {
      steps.addIndexes.push(`CREATE INDEX ${w.q(freeName(`idx_${link.table}_${link.column}`))} ON ${w.q(link.table)} (${w.q(link.column)});`);
    }
    add(link.table, freeName(`fk_${link.table}_${link.column}`), { columns: [link.column], refTable: link.refTable, refColumns: [link.refColumn] }, rule(link.onDelete));
    const summary = `Link ${link.column} to ${link.refTable}.${link.refColumn}`;
    if (newTables.has(link.table)) change('safe', link.table, link.column, summary);
    else change('may_fail', link.table, link.column, summary, `Refused if a row points at a ${link.refTable} row that is not there.`);
  }

  return { changes, notes, statements: STEPS.flatMap((s) => steps[s]) };

  function linksOf(from: Design): string[] {
    // By ID where the table or column still exists, so a rename doesn't hide it
    const current = new Map(design.tables.flatMap((t) => [[t.id, t.name] as const, ...t.columns.map((c) => [c.id, c.name] as const)]));
    const tables = new Map(from.tables.map((t) => [t.id, t]));
    return from.relationships.flatMap((r) => {
      const [source, target] = [tables.get(r.sourceTableId), tables.get(r.targetTableId)];
      const column = source?.columns.find((c) => c.id === r.sourceColumnId);
      const refColumn = target?.columns.find((c) => c.id === r.targetColumnId);
      if (!source || !target || !column || !refColumn) return [];
      const name = (x: { id: string; name: string }): string => current.get(x.id) ?? x.name;
      return [linkKey({ table: name(source), column: name(column), refTable: name(target), refColumn: name(refColumn) })];
    });
  }
}

/** What happens to the rows when a column gets another type. */
function conversionRisk(from: DataType | undefined, to: DataType): [ChangeRisk, string?] {
  const isInteger = (t: DataType | undefined): boolean => t === 'INTEGER' || t === 'SERIAL';
  if (from === 'TIMESTAMP' && to === 'DATE') return ['loses_data', 'Cuts off the time of day in every row.'];
  if (from === 'DECIMAL' && (isInteger(to) || to === 'BIGINT')) return ['loses_data', 'Rounds every value to a whole number.'];
  if (from !== 'BOOLEAN' && from !== undefined && to === 'BOOLEAN' && (isInteger(from) || from === 'BIGINT' || from === 'DECIMAL')) {
    return ['loses_data', 'Only zero or not zero is left of every value.'];
  }
  if (to === 'TEXT') return ['safe'];
  if (isInteger(from) && to === 'BIGINT') return ['safe'];
  if (from === 'DATE' && to === 'TIMESTAMP') return ['safe'];
  if (from === 'BOOLEAN' && (isInteger(to) || to === 'BIGINT' || to === 'DECIMAL')) return ['safe'];
  if (to === 'VARCHAR' && from !== undefined && from !== 'TEXT' && from !== 'JSON') return ['safe'];
  if (to === 'VARCHAR') return ['may_fail', 'Refused if a value is longer than 255 characters.'];
  return ['may_fail', 'Refused if a value does not fit the new type.'];
}

function effectivelyNullable(c: ColumnDef): boolean {
  return c.isNullable && !c.isPrimaryKey && c.dataType !== 'SERIAL';
}

function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

function count(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

function list(names: string[]): string {
  const shown = names.slice(0, 10).join(', ');
  return names.length > 10 ? `${shown} and ${names.length - 10} more` : shown;
}

function mostCommon(values: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}
