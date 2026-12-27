import type { DataType, OnDeleteAction } from "./common";

// Reads CREATE, ALTER and DROP TABLE as PostgreSQL and MySQL write them.
// Whatever a design can't hold is named in `leftOut`, never dropped in silence.

export interface TableReference {
  table: string;
  /** Null when the statement names none: the target's primary key. */
  column: string | null;
  onDelete: OnDeleteAction;
}

export interface ParsedColumn {
  name: string;
  dataType: DataType;
  isPrimaryKey: boolean;
  isNullable: boolean;
  isUnique: boolean;
  defaultValue: string | null;
  /** For what is read from code: an enum’s values to pick from. */
  fakerProvider?: string | null;
  references?: TableReference;
}

export type Constraint =
  | { kind: "primary_key"; columns: string[] }
  | { kind: "unique"; column: string }
  | { kind: "foreign_key"; column: string; references: TableReference };

export type ColumnChange = Partial<Pick<ParsedColumn, "dataType" | "isNullable" | "defaultValue">>;

export type Operation =
  | { kind: "create"; table: string; ifNotExists: boolean; columns: ParsedColumn[]; constraints: Constraint[] }
  | { kind: "drop"; table: string; ifExists: boolean }
  | { kind: "add_column"; table: string; column: ParsedColumn; ifNotExists: boolean }
  | { kind: "drop_column"; table: string; column: string; ifExists: boolean }
  | { kind: "change_column"; table: string; column: string; change: ColumnChange }
  | { kind: "rename_column"; table: string; column: string; to: string }
  | { kind: "rename_table"; table: string; to: string }
  | { kind: "add_constraint"; table: string; constraint: Constraint };

export interface ParsedStatement {
  /** The start of the statement, for messages. */
  text: string;
  operations: Operation[];
  /** Parts that a design can't hold, in words. */
  leftOut: string[];
  /** Set when none of it could be used. */
  error?: string;
}

// ── Tokens ───────────────────────────────────────────────────────────────────

type TokenKind = "word" | "quoted" | "string" | "symbol";
interface Token {
  kind: TokenKind;
  /** Upper case for a word, the name itself when quoted. */
  text: string;
  start: number;
  end: number;
}

class DdlError extends Error {}

function tokenise(sql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const add = (kind: TokenKind, text: string, end: number): void => {
    tokens.push({ kind, text, start: i, end });
    i = end;
  };
  /** The end of text in quotes; a doubled quote stands for one inside it. */
  const closing = (quote: string): number => {
    let at = i + 1;
    for (; at < sql.length; at++) {
      if (sql[at] !== quote) continue;
      if (sql[at + 1] !== quote) return at + 1;
      at++;
    }
    return sql.length;
  };
  while (i < sql.length) {
    const rest = sql.slice(i, i + 64);
    const ch = sql[i];
    if (/\s/.test(ch)) i++;
    else if (rest.startsWith("--") || ch === "#") {
      const end = sql.indexOf("\n", i);
      i = end === -1 ? sql.length : end;
    } else if (rest.startsWith("/*")) {
      const end = sql.indexOf("*/", i + 2);
      i = end === -1 ? sql.length : end + 2;
    } else if (ch === "'") add("string", "", closing("'"));
    else if (ch === '"' || ch === "`") {
      const end = closing(ch);
      add("quoted", sql.slice(i + 1, end - 1).replaceAll(ch + ch, ch), end);
    } else {
      const dollar = /^\$\w*\$/.exec(rest);
      const word = dollar ? null : /^[\p{L}_][\p{L}\p{N}_$]*/u.exec(sql.slice(i, i + 256));
      const number = /^\d+(\.\d+)?/.exec(rest);
      if (dollar) {
        const end = sql.indexOf(dollar[0], i + dollar[0].length);
        add("string", "", end === -1 ? sql.length : end + dollar[0].length);
      } else if (word) add("word", word[0].toUpperCase(), i + word[0].length);
      else if (number) add("symbol", number[0], i + number[0].length);
      else add("symbol", rest.startsWith("::") ? "::" : ch, i + (rest.startsWith("::") ? 2 : 1));
    }
  }
  return tokens;
}

// ── Types ────────────────────────────────────────────────────────────────────

const TYPES: Record<string, DataType> = {
  VARCHAR: "VARCHAR", CHAR: "VARCHAR", CHARACTER: "VARCHAR", BPCHAR: "VARCHAR", "CHARACTER VARYING": "VARCHAR", "CHAR VARYING": "VARCHAR", NVARCHAR: "VARCHAR",
  TEXT: "TEXT", TINYTEXT: "TEXT", MEDIUMTEXT: "TEXT", LONGTEXT: "TEXT", CITEXT: "TEXT",
  INT: "INTEGER", INTEGER: "INTEGER", INT4: "INTEGER", INT2: "INTEGER", SMALLINT: "INTEGER", TINYINT: "INTEGER", MEDIUMINT: "INTEGER",
  BIGINT: "BIGINT", INT8: "BIGINT",
  DECIMAL: "DECIMAL", NUMERIC: "DECIMAL", FLOAT: "DECIMAL", FLOAT4: "DECIMAL", FLOAT8: "DECIMAL", REAL: "DECIMAL", DOUBLE: "DECIMAL", "DOUBLE PRECISION": "DECIMAL",
  BOOLEAN: "BOOLEAN", BOOL: "BOOLEAN",
  TIMESTAMP: "TIMESTAMP", TIMESTAMPTZ: "TIMESTAMP", DATETIME: "TIMESTAMP",
  DATE: "DATE",
  UUID: "UUID",
  SERIAL: "SERIAL", BIGSERIAL: "SERIAL", SMALLSERIAL: "SERIAL", SERIAL4: "SERIAL", SERIAL8: "SERIAL",
  JSON: "JSON", JSONB: "JSON",
};
const TWO_WORDS = new Set(["DOUBLE PRECISION", "CHARACTER VARYING", "CHAR VARYING"]);

/** What ends a default, or the type before it. */
const COLUMN_KEYWORDS = new Set(["NOT", "NULL", "DEFAULT", "PRIMARY", "UNIQUE", "REFERENCES", "CHECK", "CONSTRAINT", "GENERATED", "AUTO_INCREMENT", "AUTOINCREMENT", "COLLATE", "COMMENT", "ON", "AS"]);

const ON_DELETE: Record<string, OnDeleteAction> = { CASCADE: "CASCADE", "SET NULL": "SET_NULL", RESTRICT: "RESTRICT", "NO ACTION": "NO_ACTION" };

// ── Parser ───────────────────────────────────────────────────────────────────

/** Reads one statement, or the inside of one. */
class Reader {
  private at = 0;
  readonly leftOut: string[] = [];

  constructor(private readonly sql: string, private readonly tokens: Token[]) {}

  get done(): boolean {
    return this.at >= this.tokens.length;
  }

  /** Whether the next tokens are these words or symbols. */
  is(...words: string[]): boolean {
    return words.every((w, i) => {
      const t = this.tokens[this.at + i];
      return (t?.kind === "word" || t?.kind === "symbol") && t.text === w;
    });
  }

  /** Steps over these words if they come next. */
  take(...words: string[]): boolean {
    if (!this.is(...words)) return false;
    this.at += words.length;
    return true;
  }

  expect(...words: string[]): void {
    if (!this.take(...words)) throw new DdlError(`Expected ${words.join(" ")}${this.done ? " at the end" : ` before ${this.rest(20)}`}`);
  }

  /** What is left, as it was written. */
  rest(max = 60): string {
    return this.done ? "" : short(this.sql.slice(this.tokens[this.at].start, this.tokens.at(-1)!.end), max);
  }

  name(): string {
    const t = this.tokens[this.at];
    if (t?.kind !== "word" && t?.kind !== "quoted") throw new DdlError(`Expected a name${this.done ? " at the end" : ` before ${this.rest(20)}`}`);
    this.at++;
    return t.kind === "quoted" ? t.text : t.text.toLowerCase();
  }

  /** A table's name without the schema or database in front of it. */
  tableName(): string {
    let name = this.name();
    while (this.take(".")) name = this.name();
    return name;
  }

  /** What is inside the parentheses that come next, and steps over them. */
  inside(): Reader {
    this.expect("(");
    const start = this.at;
    for (let depth = 1; depth > 0; this.at++) {
      if (this.done) throw new DdlError("A ( is never closed");
      if (this.is("(")) depth++;
      else if (this.is(")")) depth--;
    }
    return new Reader(this.sql, this.tokens.slice(start, this.at - 1));
  }

  /** The parts between commas, not counting commas inside parentheses. */
  parts(): Reader[] {
    const parts: Reader[] = [];
    let start = this.at;
    let depth = 0;
    for (; !this.done; this.at++) {
      if (this.is("(")) depth++;
      else if (this.is(")")) depth--;
      else if (depth === 0 && this.is(",")) {
        parts.push(new Reader(this.sql, this.tokens.slice(start, this.at)));
        start = this.at + 1;
      }
    }
    if (start < this.at) parts.push(new Reader(this.sql, this.tokens.slice(start)));
    return parts;
  }

  names(): string[] {
    return this.inside().parts().map((p) => {
      const name = p.name();
      if (p.is("(")) p.inside(); // MySQL: the length to index
      if (!p.take("ASC")) p.take("DESC");
      if (!p.done) throw new DdlError(`${short(p.rest())} is not a column`);
      return name;
    });
  }

  type(): { dataType: DataType; written: string; numbersItself: boolean } {
    const first = this.name().toUpperCase();
    let written = first;
    const next = this.tokens[this.at];
    if (next?.kind === "word" && TWO_WORDS.has(`${first} ${next.text}`)) written = `${first} ${this.name().toUpperCase()}`;
    // public.citext, pg_catalog.int4
    while (this.take(".")) written = this.name().toUpperCase();
    const isFlag = written === "TINYINT" && this.is("(", "1", ")");
    if (this.is("(")) this.inside();
    for (const extra of ["UNSIGNED", "SIGNED", "ZEROFILL"]) this.take(extra);
    if (!this.take("WITH", "TIME", "ZONE")) this.take("WITHOUT", "TIME", "ZONE");
    if (this.take("CHARACTER", "SET")) this.name();
    const isList = this.is("[");
    while (this.is("[") || this.is("]") || (isList && /^\d+$/.test(this.tokens[this.at]?.text ?? ""))) this.at++;
    const dataType = isList ? undefined : isFlag ? "BOOLEAN" : Object.hasOwn(TYPES, written) ? TYPES[written] : undefined;
    if (!dataType) this.leftOut.push(`the type ${written.toLowerCase()}${isList ? "[]" : ""}, so the column became TEXT`);
    return { dataType: dataType ?? "TEXT", written, numbersItself: dataType === "SERIAL" };
  }

  /** The SQL up to the next column keyword, as a design holds it. */
  expression(): string | null {
    const start = this.at;
    let castAt: number | null = null;
    while (!this.done) {
      const t = this.tokens[this.at];
      if (this.at > start && t.kind === "word" && COLUMN_KEYWORDS.has(t.text)) break;
      if (this.is("(")) this.inside();
      else {
        if (this.is("::")) castAt ??= this.at;
        this.at++;
      }
    }
    if (this.at === start) throw new DdlError("DEFAULT needs a value");
    // 'x'::text is 'x'
    const end = castAt !== null && castAt > start ? castAt : this.at;
    const text = this.sql.slice(this.tokens[start].start, this.tokens[end - 1].end);
    if (/^null$/i.test(text)) return null;
    // A design would take a bare word for text
    if (/^(current_timestamp|localtimestamp)$/i.test(text)) return "now()";
    return /^current_(date|time|user)$/i.test(text) ? `(${text})` : text;
  }

  references(): TableReference & { columns: string[] } {
    const table = this.tableName();
    const columns = this.is("(") ? this.names() : [];
    let onDelete: OnDeleteAction = "NO_ACTION";
    for (;;) {
      if (this.take("ON", "DELETE")) {
        const action = this.action();
        if (Object.hasOwn(ON_DELETE, action)) onDelete = ON_DELETE[action];
        else this.leftOut.push(`ON DELETE ${action}`);
      } else if (this.take("ON", "UPDATE")) {
        const action = this.action();
        if (action !== "NO ACTION" && action !== "RESTRICT") this.leftOut.push(`ON UPDATE ${action}`);
      } else if (this.take("MATCH")) this.leftOut.push(`MATCH ${this.name().toUpperCase()}`);
      else if (this.take("NOT", "DEFERRABLE")) continue;
      else if (this.take("DEFERRABLE")) this.leftOut.push("DEFERRABLE");
      else if (this.take("INITIALLY")) this.name();
      else if (!this.take("NOT", "VALID")) return { table, column: columns[0] ?? null, columns, onDelete };
    }
  }

  private action(): string {
    for (const two of [["SET", "NULL"], ["SET", "DEFAULT"], ["NO", "ACTION"]]) if (this.take(...two)) return two.join(" ");
    return this.name().toUpperCase();
  }

  column(): ParsedColumn {
    const name = this.name();
    if (this.done) throw new DdlError(`${name} has no type`);
    const type = this.type();
    const column: ParsedColumn = { name, dataType: type.dataType, isPrimaryKey: false, isNullable: !type.numbersItself, isUnique: false, defaultValue: null };
    const numbered = (): void => {
      column.dataType = "SERIAL";
      column.isNullable = false;
    };
    while (!this.done) {
      if (this.take("CONSTRAINT")) this.name();
      else if (this.take("NOT", "NULL")) column.isNullable = false;
      else if (this.take("NULL")) column.isNullable = true;
      else if (this.take("PRIMARY", "KEY")) Object.assign(column, { isPrimaryKey: true, isNullable: false });
      else if (this.take("UNIQUE")) {
        this.take("KEY");
        column.isUnique = true;
      } else if (this.take("DEFAULT")) {
        const value = this.expression();
        // How a dump writes a SERIAL
        if (value && /^nextval\s*\(/i.test(value)) numbered();
        else column.defaultValue = value;
      } else if (this.take("REFERENCES")) column.references = this.references();
      else if (this.take("AUTO_INCREMENT") || this.take("AUTOINCREMENT")) numbered();
      else if (this.take("GENERATED")) {
        if (!this.take("ALWAYS")) this.expect("BY", "DEFAULT");
        this.expect("AS");
        if (this.take("IDENTITY")) {
          if (this.is("(")) this.inside();
          numbered();
        } else {
          this.inside();
          if (!this.take("STORED")) this.take("VIRTUAL");
          this.leftOut.push("how it is worked out from other columns");
        }
      } else if (this.take("CHECK")) {
        this.inside();
        this.leftOut.push("CHECK");
      } else if (this.take("COLLATE")) this.leftOut.push(`COLLATE ${this.tableName()}`);
      else if (this.take("COMMENT")) {
        this.at++;
        this.leftOut.push("COMMENT");
      } else if (this.take("ON", "UPDATE")) {
        this.name();
        if (this.is("(")) this.inside();
        this.leftOut.push("ON UPDATE");
      } else {
        this.leftOut.push(this.rest());
        this.at = this.tokens.length;
      }
    }
    return column;
  }

  /** Undefined when a constraint does not come next, null when a design can't hold it. */
  constraint(): Constraint | null | undefined {
    const from = this.at;
    const what = this.rest();
    if (this.take("CONSTRAINT") && !this.is("PRIMARY") && !this.is("UNIQUE") && !this.is("FOREIGN") && !this.is("CHECK") && !this.is("EXCLUDE")) this.name();
    const leaveOut = (reason = what): null => {
      this.leftOut.push(reason);
      this.at = this.tokens.length;
      return null;
    };
    if (this.take("PRIMARY", "KEY")) {
      if (this.take("USING")) return leaveOut();
      return this.end({ kind: "primary_key", columns: this.names() });
    }
    // unique_code TEXT is a column, UNIQUE (code) is not
    if (this.is("UNIQUE", "(") || this.is("UNIQUE", "KEY") || this.is("UNIQUE", "INDEX")) {
      this.at++;
      if (!this.take("KEY")) this.take("INDEX");
      if (!this.is("(")) this.name();
      const columns = this.names();
      if (columns.length > 1) return leaveOut(`UNIQUE (${columns.join(", ")}): only one column on its own can be unique`);
      return this.end({ kind: "unique", column: columns[0] });
    }
    if (this.take("FOREIGN", "KEY")) {
      if (!this.is("(")) this.name();
      const columns = this.names();
      this.expect("REFERENCES");
      const { columns: targets, ...references } = this.references();
      if (columns.length > 1 || targets.length > 1) return leaveOut(`FOREIGN KEY (${columns.join(", ")}): a relationship joins one column to one`);
      return this.end({ kind: "foreign_key", column: columns[0], references });
    }
    const second = this.tokens[this.at + 1];
    const names = second?.kind === "quoted" || (second?.kind === "word" && this.tokens[this.at + 2]?.text === "(" && !Object.hasOwn(TYPES, second.text));
    if (this.is("CHECK", "(") || this.is("EXCLUDE") || this.is("LIKE") || ((this.is("KEY") || this.is("INDEX") || this.is("FULLTEXT") || this.is("SPATIAL")) && (second?.text === "(" || names))) return leaveOut();
    this.at = from;
    return undefined;
  }

  private end(constraint: Constraint): Constraint {
    if (!this.done) this.leftOut.push(this.rest());
    this.at = this.tokens.length;
    return constraint;
  }
}

function short(text: string, max = 60): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max)}…` : line;
}

const UNSUPPORTED = "Not supported, skipped";

function parseStatement(sql: string, tokens: Token[]): ParsedStatement {
  const text = short(sql.slice(tokens[0].start, tokens.at(-1)!.end), 80);
  const reader = new Reader(sql, tokens);
  const leftOut: string[] = [];
  const operations: Operation[] = [];
  /** Says which column a part that was left out belonged to. */
  const collect = (part: Reader, of = ""): void => void leftOut.push(...part.leftOut.splice(0).map((l) => (of ? `${of}: ${l}` : l)));

  const createTable = (): void => {
    const ifNotExists = reader.take("IF", "NOT", "EXISTS");
    const table = reader.tableName();
    if (!reader.is("(")) throw new DdlError(UNSUPPORTED);
    const columns: ParsedColumn[] = [];
    const constraints: Constraint[] = [];
    for (const part of reader.inside().parts()) {
      const constraint = part.constraint();
      if (constraint === undefined) {
        const column = part.column();
        columns.push(column);
        collect(part, column.name);
      } else {
        if (constraint) constraints.push(constraint);
        collect(part);
      }
    }
    if (reader.is("AS") || reader.is("SELECT")) throw new DdlError(UNSUPPORTED);
    if (!reader.done) leftOut.push(reader.rest());
    operations.push({ kind: "create", table, ifNotExists, columns, constraints });
  };

  const alterTable = (): void => {
    reader.take("IF", "EXISTS");
    reader.take("ONLY");
    const table = reader.tableName();
    for (const part of reader.parts()) {
      const whole = part.rest();
      const operation = alterAction(part, table);
      if (operation === undefined) leftOut.push(whole);
      else if (operation) operations.push(operation);
      collect(part);
      if (operation && !part.done) leftOut.push(part.rest());
    }
    if (operations.length === 0 && leftOut.length > 0) throw new DdlError(UNSUPPORTED);
  };

  let error: string | undefined;
  try {
    if (reader.take("CREATE")) {
      if (!reader.take("TEMP")) reader.take("TEMPORARY");
      reader.take("UNLOGGED");
      if (reader.take("TABLE")) createTable();
      else if (reader.take("UNIQUE", "INDEX")) {
        reader.take("CONCURRENTLY");
        reader.take("IF", "NOT", "EXISTS");
        if (!reader.is("ON")) reader.tableName();
        reader.expect("ON");
        reader.take("ONLY");
        const table = reader.tableName();
        if (reader.take("USING")) reader.name();
        const columns = reader.names();
        // Unique only for some rows is not the same rule
        if (columns.length !== 1 || !reader.done) throw new DdlError(UNSUPPORTED);
        operations.push({ kind: "add_constraint", table, constraint: { kind: "unique", column: columns[0] } });
      } else throw new DdlError(UNSUPPORTED);
    } else if (reader.take("DROP", "TABLE")) {
      const ifExists = reader.take("IF", "EXISTS");
      for (const part of reader.parts()) operations.push({ kind: "drop", table: part.tableName(), ifExists });
    } else if (reader.take("ALTER", "TABLE")) alterTable();
    else throw new DdlError(UNSUPPORTED);
  } catch (err) {
    if (!(err instanceof DdlError)) throw err;
    error = err.message;
  }
  // Half a statement is worse than none
  return error ? { text, operations: [], leftOut: [], error } : { text, operations, leftOut };
}

/** Undefined when a design has no such thing, null when that is noted already. */
function alterAction(part: Reader, table: string): Operation | null | undefined {
  if (part.take("ADD")) {
    const constraint = part.constraint();
    if (constraint !== undefined) return constraint && { kind: "add_constraint", table, constraint };
    part.take("COLUMN");
    const ifNotExists = part.take("IF", "NOT", "EXISTS");
    return { kind: "add_column", table, column: part.column(), ifNotExists };
  }
  if (part.is("DROP", "CONSTRAINT") || part.is("DROP", "INDEX") || part.is("DROP", "KEY") || part.is("DROP", "PRIMARY") || part.is("DROP", "FOREIGN")) return undefined;
  if (part.take("DROP")) {
    part.take("COLUMN");
    const ifExists = part.take("IF", "EXISTS");
    const column = part.name();
    if (!part.take("CASCADE")) part.take("RESTRICT");
    return { kind: "drop_column", table, column, ifExists };
  }
  if (part.is("RENAME", "CONSTRAINT") || part.is("RENAME", "INDEX") || part.is("RENAME", "KEY")) return undefined;
  if (part.take("RENAME")) {
    if (part.take("TO")) return { kind: "rename_table", table, to: part.tableName() };
    part.take("COLUMN");
    const column = part.name();
    part.expect("TO");
    return { kind: "rename_column", table, column, to: part.name() };
  }
  if (part.take("ALTER")) {
    part.take("COLUMN");
    const column = part.name();
    const change = (c: ColumnChange): Operation => ({ kind: "change_column", table, column, change: c });
    if (part.take("SET", "NOT", "NULL")) return change({ isNullable: false });
    if (part.take("DROP", "NOT", "NULL")) return change({ isNullable: true });
    if (part.take("DROP", "DEFAULT")) return change({ defaultValue: null });
    if (part.take("SET", "DEFAULT")) {
      const value = part.expression();
      return change(value && /^nextval\s*\(/i.test(value) ? { dataType: "SERIAL", isNullable: false } : { defaultValue: value });
    }
    if (part.take("SET", "DATA", "TYPE") || part.take("TYPE")) return change({ dataType: part.type().dataType });
  }
  return undefined;
}

export function parseDdl(sql: string): ParsedStatement[] {
  const statements: Token[][] = [[]];
  for (const token of tokenise(sql)) {
    if (token.kind === "symbol" && token.text === ";") statements.push([]);
    else statements.at(-1)!.push(token);
  }
  return statements.filter((s) => s.length > 0).map((s) => parseStatement(sql, s));
}
