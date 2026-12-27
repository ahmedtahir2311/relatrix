import { fakeDataFor, type Constraint, type DataType, type OnDeleteAction, type ParsedColumn, type ParsedStatement, type TableReference } from "@relatrix/contracts";

// Reads the models of a Prisma schema. What a design can't hold is named in
// `leftOut`, as the SQL parser does.

const TYPES: Record<string, DataType> = {
  Boolean: "BOOLEAN", Int: "INTEGER", BigInt: "BIGINT", Float: "DECIMAL", Decimal: "DECIMAL", DateTime: "TIMESTAMP", Json: "JSON",
};
/** What @db.X says about a type, where that is more than the type itself does. */
const NATIVE_TYPES: Record<string, DataType> = {
  VarChar: "VARCHAR", Char: "VARCHAR", NVarChar: "VARCHAR", Text: "TEXT", TinyText: "TEXT", MediumText: "TEXT", LongText: "TEXT", Citext: "TEXT",
  Uuid: "UUID", Date: "DATE", SmallInt: "INTEGER", TinyInt: "INTEGER", MediumInt: "INTEGER", Oid: "INTEGER",
};
const ON_DELETE: Record<string, OnDeleteAction> = { Cascade: "CASCADE", SetNull: "SET_NULL", Restrict: "RESTRICT", NoAction: "NO_ACTION" };

interface Attribute {
  name: string;
  /** Without the parentheses. */
  args: string;
}
interface Field {
  name: string;
  type: string;
  isList: boolean;
  isOptional: boolean;
  attributes: Attribute[];
}
interface Model {
  name: string;
  table: string;
  fields: Field[];
  attributes: Attribute[];
}

/** Comments become spaces, but not inside strings. */
function withoutComments(source: string): string {
  return source.replace(/"(?:[^"\\\n]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (found) => (found.startsWith('"') ? found : " "));
}

/** Where the bracket at `open` is closed, not counting brackets in strings. */
function closing(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === '"') {
      for (i++; i < text.length && text[i] !== '"'; i++) if (text[i] === "\\") i++;
    } else if ("([{".includes(text[i])) depth++;
    else if (")]}".includes(text[i]) && --depth === 0) return i;
  }
  return text.length;
}

/** The parts between commas that are not inside brackets or strings. */
function split(args: string): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '"') for (i++; i < args.length && args[i] !== '"'; i++) if (args[i] === "\\") i++;
    if ("([{".includes(args[i])) i = closing(args, i);
    else if (args[i] === ",") {
      parts.push(args.slice(start, i));
      start = i + 1;
    }
  }
  return [...parts, args.slice(start)].map((p) => p.trim()).filter(Boolean);
}

/** An argument by its name, or the first that has none. */
function argument({ args }: Attribute, name: string, isFirst = false): string | undefined {
  const parts = split(args);
  const own = parts.find((p) => new RegExp(`^${name}\\s*:`).test(p));
  if (own) return own.slice(own.indexOf(":") + 1).trim();
  return isFirst && parts[0] && !/^\w+\s*:/.test(parts[0]) ? parts[0] : undefined;
}

function unquote(text: string | undefined): string | undefined {
  if (!text?.startsWith('"')) return undefined;
  try {
    return JSON.parse(text) as string;
  } catch {
    return text.slice(1, -1);
  }
}

/** [a, b(sort: Desc)] → a, b */
const names = (list: string | undefined): string[] => split((list ?? "").replace(/^\[|\]$/g, "")).map((n) => /^\w+/.exec(n)?.[0] ?? n);

function readAttributes(text: string): Attribute[] {
  const found: Attribute[] = [];
  const pattern = /@@?([\w.]+)\s*/g;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const at = pattern.lastIndex;
    const end = text[at] === "(" ? closing(text, at) : at;
    found.push({ name: match[1], args: text.slice(at + 1, end) });
    pattern.lastIndex = text[at] === "(" ? end + 1 : at;
  }
  return found;
}

/** The lines of a block. One goes on while a bracket is open. */
function linesOf(body: string): string[] {
  const lines: string[] = [];
  let start = 0;
  for (let i = 0; i <= body.length; i++) {
    if (body[i] === '"') for (i++; i < body.length && body[i] !== '"'; i++) if (body[i] === "\\") i++;
    if (i < body.length && "([".includes(body[i])) i = closing(body, i);
    else if (i === body.length || body[i] === "\n") {
      lines.push(body.slice(start, i).trim());
      start = i + 1;
    }
  }
  return lines.filter(Boolean);
}

export function parsePrisma(source: string): ParsedStatement[] {
  const text = withoutComments(source);
  const models: Model[] = [];
  const enums = new Map<string, Map<string, string>>();
  const skipped: ParsedStatement[] = [];
  let isMysql = false;

  const pattern = /\b(model|enum|view|type|datasource|generator)\s+(\w+)\s*\{/g;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const [, kind, name] = match;
    const open = pattern.lastIndex - 1;
    const end = closing(text, open);
    pattern.lastIndex = end;
    const lines = linesOf(text.slice(open + 1, end));
    if (kind === "datasource") isMysql = lines.some((l) => /^provider\s*=\s*"mysql"/.test(l));
    else if (kind === "enum") {
      enums.set(name, new Map(lines.filter((l) => !l.startsWith("@@")).map((l) => {
        const value = /^\w+/.exec(l)?.[0] ?? l;
        return [value, unquote(readAttributes(l).find((a) => a.name === "map")?.args.trim()) ?? value];
      })));
    } else if (kind === "model") {
      const attributes = readAttributes(lines.filter((l) => l.startsWith("@@")).join("\n"));
      const map = attributes.find((a) => a.name === "map");
      models.push({ name, attributes, table: (map && unquote(argument(map, "name", true))) ?? name, fields: lines.flatMap(readField) });
    } else if (kind !== "generator") skipped.push({ text: `${kind} ${name}`, operations: [], leftOut: [], error: `A ${kind} is not a table, skipped` });
  }

  const context: Context = { models: new Map(models.map((m) => [m.name, m])), enums, isMysql };
  return [...models.map((m) => readModel(m, context)), ...joinTables(models, context), ...skipped];
}

function readField(line: string): Field[] {
  const match = /^(\w+)\s+(Unsupported\s*\([^)]*\)|\w+)\s*(\[\])?\s*(\?)?/.exec(line);
  if (!match) return [];
  return [{ name: match[1], type: match[2], isList: Boolean(match[3]), isOptional: Boolean(match[4]), attributes: readAttributes(line.slice(match[0].length)) }];
}

interface Context {
  models: Map<string, Model>;
  enums: Map<string, Map<string, string>>;
  isMysql: boolean;
}

const attribute = (f: Field, name: string): Attribute | undefined => f.attributes.find((a) => a.name === name);

/** What a field is called in the database. */
function columnName(model: Model, field: string): string {
  const found = model.fields.find((f) => f.name === field);
  const map = found && attribute(found, "map");
  return (map && unquote(argument(map, "name", true))) ?? field;
}

function typeOf(f: Field, { enums, isMysql }: Context): DataType | undefined {
  if (f.isList) return undefined;
  if (enums.has(f.type)) return "VARCHAR";
  const written = f.attributes.find((a) => a.name.startsWith("db."));
  const native = written?.name.slice(3);
  // How MySQL holds a UUID, which it has no type for
  if (f.type === "String" && /^(Var)?Char$/.test(native ?? "") && written?.args.trim() === "36") return "UUID";
  if (native && Object.hasOwn(NATIVE_TYPES, native)) return NATIVE_TYPES[native];
  if (native && ["Time", "Timetz", "Xml", "Inet", "Bit", "VarBit"].includes(native)) return undefined;
  // What Prisma itself makes of a String
  if (f.type === "String") return isMysql ? "VARCHAR" : "TEXT";
  return Object.hasOwn(TYPES, f.type) ? TYPES[f.type] : undefined;
}

function readModel(model: Model, context: Context): ParsedStatement {
  const { models, enums } = context;
  const leftOut: string[] = [];
  const columns: ParsedColumn[] = [];
  const constraints: Constraint[] = [];

  for (const f of model.fields) {
    if (models.has(f.type)) continue;
    const name = columnName(model, f.name);
    let dataType = typeOf(f, context);
    if (!dataType) {
      leftOut.push(`${model.table}.${name}: the type ${f.type}${f.isList ? "[]" : ""}, so the column became TEXT`);
      dataType = "TEXT";
    }
    const column: ParsedColumn = {
      name, dataType, isPrimaryKey: Boolean(attribute(f, "id")), isNullable: f.isOptional, isUnique: Boolean(attribute(f, "unique")), defaultValue: null,
    };
    const values = f.isList ? undefined : enums.get(f.type);
    const def = attribute(f, "default");
    const value = def && argument(def, "value", true);
    if (value && /^(autoincrement|sequence)\(/.test(value)) Object.assign(column, { dataType: "SERIAL", isNullable: false });
    else if (value && !f.isList) column.defaultValue = readDefault(value, column.dataType, values);
    if (values) column.fakerProvider = fakeDataFor({ ...column, isForeignKey: false }, { values: [...values.values()], provider: null });
    columns.push(column);
  }

  for (const f of model.fields) {
    const relation = attribute(f, "relation");
    const parent = models.get(f.type);
    const from = names(relation && argument(relation, "fields"));
    if (!relation || !parent || from.length === 0) continue;
    const to = names(argument(relation, "references"));
    if (from.length > 1) {
      leftOut.push(`${model.table}.${f.name}: a relationship joins one column to one, and this one uses ${from.join(" and ")}`);
      continue;
    }
    const onDelete = argument(relation, "onDelete");
    // Without one, Prisma decides by whether the link may be empty
    const references: TableReference = { table: parent.table, column: columnName(parent, to[0]), onDelete: onDelete === "SetDefault" ? "NO_ACTION" : ON_DELETE[onDelete ?? (f.isOptional ? "SetNull" : "Restrict")] ?? "NO_ACTION" };
    if (onDelete === "SetDefault") leftOut.push(`${model.table}.${f.name}: onDelete: SetDefault`);
    constraints.push({ kind: "foreign_key", column: columnName(model, from[0]), references });
  }

  for (const a of model.attributes) {
    const fields = names(argument(a, "fields", true)).map((n) => columnName(model, n));
    if (a.name === "id") constraints.push({ kind: "primary_key", columns: fields });
    else if (a.name === "unique" && fields.length === 1) constraints.push({ kind: "unique", column: fields[0] });
    else if (a.name === "unique") leftOut.push(`${model.table}: @@unique([${fields.join(", ")}]), as only one column on its own can be unique`);
    else if (a.name === "index" || a.name === "fulltext") leftOut.push(`${model.table}: the index on ${fields.join(", ")}`);
  }
  return { text: `model ${model.name}`, operations: [{ kind: "create", table: model.table, ifNotExists: false, columns, constraints }], leftOut };
}

function readDefault(value: string, dataType: DataType, values?: Map<string, string>): string | null {
  if (/^now\(\)$/.test(value)) return "now()";
  const sql = /^dbgenerated\(([\s\S]*)\)$/.exec(value);
  if (sql) return unquote(sql[1].trim()) || null;
  // uuid(), cuid() and the like are made by Prisma, not by the database
  if (/^\w+\(/.test(value)) return null;
  const text = unquote(value) ?? values?.get(value) ?? value;
  if (["INTEGER", "BIGINT", "DECIMAL", "BOOLEAN"].includes(dataType)) return text;
  return `'${text.replace(/'/g, "''")}'`;
}

/** Two lists that point at each other: Prisma keeps those pairs in a table that the schema never names. */
function joinTables(models: Model[], context: Context): ParsedStatement[] {
  const relationName = (f: Field): string | undefined => {
    const relation = attribute(f, "relation");
    return relation && unquote(argument(relation, "name", true));
  };
  const made = new Map<string, ParsedStatement>();
  for (const model of models) {
    for (const f of model.fields) {
      const other = f.isList ? context.models.get(f.type) : undefined;
      const back = other?.fields.find((x) => x !== f && x.isList && x.type === model.name && relationName(x) === relationName(f));
      if (!other || !back) continue;
      const [a, b] = [model, other].sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
      const table = `_${relationName(f) ?? `${a.name}To${b.name}`}`;
      if (made.has(table)) continue;
      const side = (name: string, target: Model): ParsedColumn => {
        const key = target.fields.find((x) => attribute(x, "id"));
        const type = (key && typeOf(key, context)) ?? "INTEGER";
        return {
          name, dataType: type, isPrimaryKey: true, isNullable: false, isUnique: false, defaultValue: null,
          references: { table: target.table, column: key ? columnName(target, key.name) : null, onDelete: "CASCADE" },
        };
      };
      made.set(table, { text: `${a.name} ↔ ${b.name}`, operations: [{ kind: "create", table, ifNotExists: false, columns: [side("A", a), side("B", b)], constraints: [] }], leftOut: [] });
    }
  }
  return [...made.values()];
}
