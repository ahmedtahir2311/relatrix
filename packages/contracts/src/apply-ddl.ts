import { safeDefault } from "./assistant";
import { sqlIdentifier } from "./common";
import { parseDdl, type Constraint, type Operation, type ParsedColumn, type ParsedStatement, type TableReference } from "./ddl-parser";
import { MAX_ROWS_PER_TABLE } from "./generation";
import { randomUuid, type NewId } from "./ids";
import { freeSpot } from "./layout";
import type { Column, Schema, Table } from "./schemas";
import { TABLE_COLORS } from "./templates";

// The package has no DOM or Node types; both runtimes have this global
declare function structuredClone<T>(value: T): T;

export interface DdlLine {
  type: "ok" | "info" | "left_out" | "error";
  message: string;
}

export interface DdlResult {
  schema: Schema;
  lines: DdlLine[];
  changed: boolean;
}

export interface ApplyOptions {
  newId?: NewId;
  /** For SQL the user did not write: a default may be a value, but not an expression of its own. */
  plainDefaults?: boolean;
}

/** Something this schema can't do, for the user to read. */
class Refused extends Error {}

const nameSchema = sqlIdentifier("A name");

/**
 * Runs SQL on a design. Gives a new schema and says what each statement did,
 * including what it could not do. Foreign keys may come before the tables they
 * point at.
 */
export function applyDdl(before: Schema, sql: string, newId?: NewId): DdlResult {
  return applyStatements(before, parseDdl(sql), { newId });
}

/** The same for statements that are parsed already, whatever they were read from. */
export function applyStatements(before: Schema, statements: ParsedStatement[], { newId = randomUuid, plainDefaults = false }: ApplyOptions = {}): DdlResult {
  const schema = structuredClone(before);
  const lines: DdlLine[] = [];
  const waiting: Array<{ tableId: string; columnId: string; references: TableReference }> = [];
  let changed = false;

  const say = (type: DdlLine["type"], message: string): void => void lines.push({ type, message });
  const named = <T extends { name: string }>(items: T[], name: string): T | undefined => items.find((x) => x.name === name) ?? items.find((x) => x.name.toLowerCase() === name.toLowerCase());
  const findTable = (name: string): Table => {
    const table = named(schema.tables, name);
    if (!table) throw new Refused(`"${name}" is not in this schema`);
    return table;
  };
  const findColumn = (table: Table, name: string): Column => {
    const column = named(table.columns, name);
    if (!column) throw new Refused(`"${name}" is not a column of ${table.name}`);
    return column;
  };
  const checkName = (name: string, taken: Array<{ name: string }>, where: string): void => {
    const result = nameSchema.safeParse(name);
    if (!result.success) throw new Refused(`"${name}": ${result.error.issues[0].message}`);
    if (named(taken, name)) throw new Refused(`"${name}" is already ${where}`);
  };

  const plainDefault = (value: string | null, column: Pick<Column, "name" | "dataType">): string | null => {
    if (value === null || !plainDefaults) return value;
    const plain = safeDefault(value, column.dataType);
    if (plain === null) say("left_out", `Left out: the default of ${column.name}, which is not a plain value`);
    return plain;
  };

  const addColumn = (table: Table, { references, ...parsed }: ParsedColumn): void => {
    checkName(parsed.name, table.columns, `a column of ${table.name}`);
    const column: Column = { ...parsed, id: newId(), tableId: table.id, isForeignKey: false, defaultValue: plainDefault(parsed.defaultValue, parsed), fakerProvider: parsed.fakerProvider ?? null, position: Math.max(-1, ...table.columns.map((c) => c.position)) + 1 };
    table.columns.push(column);
    if (references) waiting.push({ tableId: table.id, columnId: column.id, references });
  };

  const addConstraint = (table: Table, constraint: Constraint): void => {
    if (constraint.kind === "primary_key") {
      const columns = constraint.columns.map((name) => findColumn(table, name));
      for (const c of table.columns) c.isPrimaryKey = columns.includes(c);
      for (const c of columns) c.isNullable = false;
    } else if (constraint.kind === "unique") findColumn(table, constraint.column).isUnique = true;
    else waiting.push({ tableId: table.id, columnId: findColumn(table, constraint.column).id, references: constraint.references });
  };

  const run = (op: Operation): void => {
    if (op.kind === "create") {
      if (op.ifNotExists && named(schema.tables, op.table)) return say("info", `${op.table} is already there, so nothing changed`);
      checkName(op.table, schema.tables, "a table here");
      const table: Table = {
        id: newId(), schemaId: schema.id, name: op.table,
        displayName: op.table.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        color: TABLE_COLORS[schema.tables.length % TABLE_COLORS.length],
        ...freeSpot(schema.tables, op.columns.length),
        columns: [],
      };
      const links = waiting.length;
      try {
        for (const column of op.columns) addColumn(table, column);
        for (const constraint of op.constraints) addConstraint(table, constraint);
      } catch (err) {
        waiting.length = links;
        throw err;
      }
      schema.tables.push(table);
      say("ok", `CREATE TABLE ${table.name}`);
      for (const c of table.columns) say("info", `  + ${c.name}  ${c.dataType}${c.isPrimaryKey ? "  PK" : ""}${c.isNullable ? "" : "  NOT NULL"}${c.isUnique ? "  UNIQUE" : ""}`);
      return;
    }
    if (op.kind === "drop" && op.ifExists && !named(schema.tables, op.table)) return say("info", `${op.table} is not here, so nothing changed`);

    const table = findTable(op.table);
    const alter = `ALTER TABLE ${table.name}`;
    switch (op.kind) {
      case "drop":
        schema.tables = schema.tables.filter((t) => t !== table);
        unlink(schema, (r) => r.sourceTableId === table.id || r.targetTableId === table.id);
        return say("ok", `DROP TABLE ${table.name}`);
      case "add_column":
        if (op.ifNotExists && named(table.columns, op.column.name)) return say("info", `${table.name}.${op.column.name} is already there, so nothing changed`);
        addColumn(table, op.column);
        // Only one column, or set of columns, can be the key
        if (op.column.isPrimaryKey) for (const c of table.columns.slice(0, -1)) c.isPrimaryKey = false;
        return say("ok", `${alter} ADD COLUMN ${op.column.name} ${op.column.dataType}`);
      case "drop_column": {
        if (op.ifExists && !named(table.columns, op.column)) return say("info", `${table.name}.${op.column} is not here, so nothing changed`);
        const column = findColumn(table, op.column);
        table.columns = table.columns.filter((c) => c !== column);
        unlink(schema, (r) => r.sourceColumnId === column.id || r.targetColumnId === column.id);
        return say("ok", `${alter} DROP COLUMN ${column.name}`);
      }
      case "change_column": {
        const column = findColumn(table, op.column);
        if (op.change.isNullable && column.isPrimaryKey) throw new Refused(`${column.name} is the primary key, which always needs a value`);
        Object.assign(column, op.change);
        if (op.change.defaultValue !== undefined) column.defaultValue = plainDefault(op.change.defaultValue, column);
        return say("ok", `${alter} ALTER COLUMN ${column.name}`);
      }
      case "rename_column": {
        const column = findColumn(table, op.column);
        checkName(op.to, table.columns.filter((c) => c !== column), `a column of ${table.name}`);
        say("ok", `${alter} RENAME COLUMN ${column.name} TO ${op.to}`);
        column.name = op.to;
        return;
      }
      case "rename_table":
        checkName(op.to, schema.tables.filter((t) => t !== table), "a table here");
        table.name = op.to;
        return say("ok", `${alter} RENAME TO ${op.to}`);
      case "add_constraint":
        addConstraint(table, op.constraint);
        if (op.constraint.kind !== "foreign_key") say("ok", op.constraint.kind === "unique" ? `${table.name}.${op.constraint.column} is unique` : `${table.name}: the primary key is ${op.constraint.columns.join(", ")}`);
    }
  };

  const link = ({ tableId, columnId, references }: (typeof waiting)[number], isLast: boolean): boolean => {
    const source = schema.tables.find((t) => t.id === tableId);
    const from = source?.columns.find((c) => c.id === columnId);
    // Dropped again by a later statement
    if (!source || !from) return true;
    const target = named(schema.tables, references.table);
    const keys = target?.columns.filter((c) => c.isPrimaryKey) ?? [];
    const to = references.column === null ? (keys.length === 1 ? keys[0] : undefined) : named(target?.columns ?? [], references.column);
    if (!target || !to) {
      if (isLast) say("error", `${source.name}.${from.name} points at ${references.table}${references.column ? `.${references.column}` : ""}, which is not in this schema, so there is no relationship`);
      return false;
    }
    if (schema.relationships.some((r) => r.sourceColumnId === from.id && r.targetColumnId === to.id)) return true;
    const single = from.isUnique || (from.isPrimaryKey && source.columns.filter((c) => c.isPrimaryKey).length === 1);
    from.isForeignKey = true;
    schema.relationships.push({
      id: newId(), schemaId: schema.id, sourceTableId: source.id, sourceColumnId: from.id, targetTableId: target.id, targetColumnId: to.id,
      relationshipType: single ? "ONE_TO_ONE" : "ONE_TO_MANY",
      minCardinality: 0,
      maxCardinality: single ? 1 : MAX_ROWS_PER_TABLE,
      onDelete: references.onDelete,
    });
    changed = true;
    say("info", `  ${source.name}.${from.name} → ${target.name}.${to.name}`);
    return true;
  };

  for (const statement of statements) {
    if (statement.error) {
      say("error", `${statement.error}: ${statement.text}`);
      continue;
    }
    for (const op of statement.operations) {
      const said = lines.length;
      try {
        run(op);
        if (lines.slice(said).some((l) => l.type === "ok")) changed = true;
      } catch (err) {
        if (!(err instanceof Refused)) throw err;
        say("error", `${err.message}: ${statement.text}`);
      }
      // Now if the target is there, so that a later rename can't lose it
      for (const item of waiting.splice(0)) if (!link(item, false)) waiting.push(item);
    }
    for (const part of statement.leftOut) say("left_out", `Left out: ${part}`);
  }
  for (const item of waiting) link(item, true);

  return { schema, lines, changed };
}

/** Takes relationships out, and the mark from columns that no longer hold one. */
function unlink(schema: Schema, gone: (r: Schema["relationships"][number]) => boolean): void {
  schema.relationships = schema.relationships.filter((r) => !gone(r));
  const linked = new Set(schema.relationships.map((r) => r.sourceColumnId));
  for (const t of schema.tables) for (const c of t.columns) if (!linked.has(c.id)) c.isForeignKey = false;
}
