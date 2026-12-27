import { fakeDataFor, type Constraint, type DataType, type OnDeleteAction, type Operation, type ParsedColumn, type ParsedStatement, type TableReference } from "@relatrix/contracts";
import { readConstants, type Expression } from "./typescript";

// Reads tables written with drizzle-orm. What a design can't hold is named in
// `leftOut`, as the SQL parser does.

const TYPES: Record<string, DataType> = {
  varchar: "VARCHAR", char: "VARCHAR", text: "TEXT", tinytext: "TEXT", mediumtext: "TEXT", longtext: "TEXT", citext: "TEXT", mysqlEnum: "VARCHAR",
  integer: "INTEGER", int: "INTEGER", smallint: "INTEGER", tinyint: "INTEGER", mediumint: "INTEGER", bigint: "BIGINT",
  serial: "SERIAL", bigserial: "SERIAL", smallserial: "SERIAL",
  decimal: "DECIMAL", numeric: "DECIMAL", real: "DECIMAL", doublePrecision: "DECIMAL", double: "DECIMAL", float: "DECIMAL",
  boolean: "BOOLEAN", timestamp: "TIMESTAMP", datetime: "TIMESTAMP", date: "DATE", uuid: "UUID", json: "JSON", jsonb: "JSON",
};
const ON_DELETE: Record<string, OnDeleteAction> = { cascade: "CASCADE", "set null": "SET_NULL", restrict: "RESTRICT", "no action": "NO_ACTION" };
/** Parts of a column that only matter to the program, or are read elsewhere. */
const QUIET = new Set(["$type", "$defaultFn", "$default", "$onUpdate", "$onUpdateFn", "unsigned", "onUpdateNow"]);

interface Call {
  name: string;
  args: Expression[];
}

/** uuid('id').notNull() → uuid('id'), notNull(). A name in front, as in t.uuid(), is dropped. */
function callsOf(e: Expression): Call[] {
  if (e.kind !== "call") return [];
  if (e.of.kind === "name") return [{ name: e.of.text, args: e.args }];
  if (e.of.kind !== "member") return [];
  return [...callsOf(e.of.of), { name: e.of.name, args: e.args }];
}

type Constants = Map<string, Expression>;
interface TableCode {
  /** The constant. */
  name: string;
  table: string;
  columns: Array<{ key: string; value: Expression }>;
  extras: Expression[];
}

function entriesOf(e: Expression | undefined, constants: Constants, depth = 0): Array<{ key: string; value: Expression }> {
  if (!e || depth > 5) return [];
  if (e.kind === "function") return entriesOf(e.returns, constants, depth + 1);
  if (e.kind === "name") return entriesOf(constants.get(e.text), constants, depth + 1);
  if (e.kind !== "object") return [];
  return e.entries.flatMap((x) => ("spread" in x ? entriesOf(x.spread, constants, depth + 1) : [x]));
}

function property(e: Expression | undefined, key: string): Expression | undefined {
  return e?.kind === "object" ? e.entries.flatMap((x) => ("key" in x && x.key === key ? [x.value] : []))[0] : undefined;
}

const strings = (e: Expression | undefined, constants: Constants): string[] => {
  const list = e?.kind === "name" ? constants.get(e.text) : e;
  return list?.kind === "list" ? list.items.flatMap((x) => (x.kind === "string" ? [x.text] : [])) : [];
};

/** table.id → table, id */
const memberOf = (e: Expression | undefined): { of: string; name: string } | undefined => (e?.kind === "member" && e.of.kind === "name" ? { of: e.of.text, name: e.name } : undefined);

export function parseDrizzle(source: string): ParsedStatement[] {
  const constants = readConstants(source);
  const enums = new Map<string, string[]>();
  const tables = new Map<string, TableCode>();
  for (const [name, value] of constants) {
    const [call] = callsOf(value).slice(-1);
    if (!call) continue;
    const first = call.args[0];
    if (/^(pgEnum|enum)$/.test(call.name)) enums.set(name, strings(call.args[1], constants));
    else if (/^((pg|mysql|sqlite|singlestore)Table|table)$/.test(call.name) && first?.kind === "string") {
      const last = call.args[2]?.kind === "function" ? call.args[2].returns : call.args[2];
      const extras = last?.kind === "list" ? last.items : last?.kind === "object" ? last.entries.map((x) => ("key" in x ? x.value : x.spread)) : [];
      tables.set(name, { name, table: first.text, columns: entriesOf(call.args[1], constants), extras });
    }
  }
  return [...tables.values()].map((t) => readTable(t, { constants, enums, tables }));
}

interface Context {
  constants: Constants;
  enums: Map<string, string[]>;
  tables: Map<string, TableCode>;
}

/** What a column is called in the database: its own first argument, or else its key. */
function columnName(entry: { key: string; value: Expression }): string {
  const first = callsOf(entry.value)[0]?.args[0];
  return first?.kind === "string" ? first.text : entry.key;
}

function targetOf(e: Expression | undefined, { tables }: Context): { table: string; column: string } | undefined {
  const target = memberOf(e?.kind === "function" ? e.returns : e);
  const table = target && tables.get(target.of);
  const entry = table?.columns.find((c) => c.key === target?.name);
  return table && entry ? { table: table.table, column: columnName(entry) } : undefined;
}

function readTable(code: TableCode, context: Context): ParsedStatement {
  const leftOut: string[] = [];
  const constraints: Constraint[] = [];
  const columns = code.columns.flatMap((entry) => {
    const name = columnName(entry);
    const calls = callsOf(entry.value);
    if (calls.length === 0) {
      leftOut.push(`${code.table}.${entry.key}, which is not written as a column here`);
      return [];
    }
    return [readColumn(name, calls, context, (what) => leftOut.push(`${code.table}.${name}: ${what}`))];
  });

  const nameOf = (e: Expression): string | undefined => {
    const member = memberOf(e.kind === "call" ? callsOwner(e) : e);
    const entry = code.columns.find((c) => c.key === member?.name);
    return entry && columnName(entry);
  };
  const namesOf = (list: Expression[]): string[] => list.map((e) => nameOf(e) ?? "?");
  const listed = (e: Expression | undefined): Expression[] => (e?.kind === "list" ? e.items : []);

  for (const extra of code.extras) {
    const calls = callsOf(extra);
    const [first] = calls;
    if (!first) continue;
    const on = calls.find((c) => c.name === "on" || c.name === "using");
    if (first.name === "primaryKey") {
      const inObject = property(first.args[0], "columns");
      constraints.push({ kind: "primary_key", columns: namesOf(inObject ? listed(inObject) : first.args) });
    } else if (first.name === "unique" || first.name === "uniqueIndex") {
      const names = namesOf(on?.args ?? []);
      // Unique only for some rows is not the same rule
      if (names.length === 1 && names[0] !== "?" && !calls.some((c) => c.name === "where")) constraints.push({ kind: "unique", column: names[0] });
      else leftOut.push(`${code.table}: unique on ${names.join(", ")}, as only one column on its own can be unique`);
    } else if (first.name === "foreignKey") {
      const from = namesOf(listed(property(first.args[0], "columns")));
      const to = listed(property(first.args[0], "foreignColumns")).map((e) => targetOf(e, context));
      const onDelete = calls.find((c) => c.name === "onDelete")?.args[0];
      if (from.length === 1 && to[0]) constraints.push({ kind: "foreign_key", column: from[0], references: { ...to[0], onDelete: actionOf(onDelete, (what) => leftOut.push(`${code.table}: ${what}`)) } });
      else leftOut.push(`${code.table}: the link from ${from.join(", ")}, as a relationship joins one column to one`);
    } else if (first.name === "index") leftOut.push(`${code.table}: the index on ${namesOf((on?.args ?? []).filter((a) => a.kind !== "string")).join(", ")}`);
    else leftOut.push(`${code.table}: ${first.name}`);
  }
  const create: Operation = { kind: "create", table: code.table, ifNotExists: false, columns, constraints };
  return { text: code.name, operations: [create], leftOut };
}

/** t.name in t.name.desc() */
function callsOwner(e: Expression): Expression {
  if (e.kind === "call" && e.of.kind === "member") return callsOwner(e.of.of);
  return e;
}

function actionOf(e: Expression | undefined, leaveOut: (what: string) => void): OnDeleteAction {
  if (e?.kind !== "string") return "NO_ACTION";
  if (Object.hasOwn(ON_DELETE, e.text)) return ON_DELETE[e.text];
  leaveOut(`on delete ${e.text}`);
  return "NO_ACTION";
}

function readColumn(name: string, [type, ...rest]: Call[], context: Context, leaveOut: (what: string) => void): ParsedColumn {
  const { constants, enums } = context;
  const options = type.args.find((a) => a.kind === "object");
  // An enum's own values, or those of text('x', { enum: [...] })
  const values = enums.get(type.name) ?? (type.name === "mysqlEnum" ? strings(type.args.at(-1), constants) : strings(property(options, "enum"), constants));
  let dataType: DataType | undefined = enums.has(type.name) ? "VARCHAR" : Object.hasOwn(TYPES, type.name) ? TYPES[type.name] : undefined;
  // How MySQL holds a UUID, which it has no type for
  const length = property(options, "length");
  if (/^(var)?char$/.test(type.name) && length?.kind === "number" && length.text === "36") dataType = "UUID";
  // SQLite keeps these in a number or in text
  const mode = property(options, "mode");
  if (mode?.kind === "string" && type.name === "integer") dataType = { boolean: "BOOLEAN" as const, timestamp: "TIMESTAMP" as const, timestamp_ms: "TIMESTAMP" as const }[mode.text] ?? dataType;
  if (mode?.kind === "string" && type.name === "text" && mode.text === "json") dataType = "JSON";
  const isList = rest.some((c) => c.name === "array");
  if (!dataType || isList) {
    leaveOut(`the type ${type.name}${isList ? "[]" : ""}, so the column became TEXT`);
    dataType = "TEXT";
  }
  const column: ParsedColumn = { name, dataType, isPrimaryKey: false, isNullable: dataType !== "SERIAL", isUnique: false, defaultValue: null };
  for (const { name: call, args } of rest) {
    if (call === "primaryKey") {
      Object.assign(column, { isPrimaryKey: true, isNullable: false });
      const auto = property(args[0], "autoIncrement");
      if (auto?.kind === "name" && auto.text === "true") column.dataType = "SERIAL";
    } else if (call === "notNull") column.isNullable = false;
    else if (call === "unique") column.isUnique = true;
    else if (call === "autoincrement" || call === "generatedAlwaysAsIdentity" || call === "generatedByDefaultAsIdentity") Object.assign(column, { dataType: "SERIAL", isNullable: false });
    else if (call === "defaultNow") column.defaultValue = "now()";
    else if (call === "defaultRandom") column.defaultValue = column.dataType === "UUID" ? "gen_random_uuid()" : null;
    else if (call === "default") {
      if (!isList) column.defaultValue = readDefault(args[0], leaveOut);
      // Drizzle takes a decimal as text
      if (column.dataType === "DECIMAL") column.defaultValue = column.defaultValue?.replace(/^'(-?[\d.]+)'$/, "$1") ?? null;
    } else if (call === "references") {
      const target = targetOf(args[0], context);
      if (target) column.references = { ...target, onDelete: actionOf(property(args[1], "onDelete"), leaveOut) } satisfies TableReference;
      else leaveOut(`its link, as the table it points at is not in this file`);
    } else if (call === "generatedAlwaysAs") leaveOut(`how it is worked out from other columns`);
    else if (call !== "array" && !QUIET.has(call)) leaveOut(call);
  }
  // A key that is a UUID makes itself one in any design
  if (column.isPrimaryKey && column.defaultValue === "gen_random_uuid()") column.defaultValue = null;
  if (values.length > 0) column.fakerProvider = fakeDataFor({ ...column, isForeignKey: Boolean(column.references) }, { values, provider: null });
  return column;
}

function readDefault(e: Expression | undefined, leaveOut: (what: string) => void): string | null {
  if (e?.kind === "sql") return /^(current_timestamp|localtimestamp)$/i.test(e.text.trim()) ? "now()" : e.text.trim() || null;
  if (e?.kind === "number" || (e?.kind === "name" && /^(true|false)$/.test(e.text))) return e.text;
  if (e?.kind === "string") return `'${e.text.replace(/'/g, "''")}'`;
  if (!(e?.kind === "name" && e.text === "null")) leaveOut("its default");
  return null;
}
