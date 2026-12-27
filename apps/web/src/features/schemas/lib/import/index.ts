import { applyStatements, layoutTables, parseDdl, toIdentifier, type DesignRequest, type ParsedStatement, type Schema } from "@relatrix/contracts";
import { parseDrizzle } from "./drizzle";
import { parsePrisma } from "./prisma";

/** Room for a schema dump. One with all the rows of a database is something else. */
export const MAX_IMPORT_BYTES = 5_000_000;
/** What the file picker offers. */
export const IMPORT_TYPES = ".prisma,.ts,.mts,.js,.mjs,.sql";

export interface CodeFile {
  name: string;
  text: string;
}

export interface ImportedDesign {
  /** A name for the schema, from the file's. */
  name: string;
  design: DesignRequest;
  /** What is different from the files, in words. */
  notes: string[];
}

type Kind = "prisma" | "drizzle" | "sql";

function kindOf({ name, text }: CodeFile): Kind {
  if (/\.prisma$/i.test(name)) return "prisma";
  if (/\.sql$/i.test(name)) return "sql";
  if (/\.[cm]?[jt]sx?$/i.test(name)) return "drizzle";
  if (/^\s*model\s+\w+\s*\{/m.test(text)) return "prisma";
  return /\bcreate\s+table\b/i.test(text) ? "sql" : "drizzle";
}

function parseSql(text: string): ParsedStatement[] {
  // The rows in a dump are not SQL
  const statements = parseDdl(text.replace(/^COPY [^;]*FROM stdin;[\s\S]*?^\\\.$/gim, ""));
  // A dump is full of these, and none of them is part of a design
  const about = statements.filter((s) => !s.error || /^(CREATE|ALTER|DROP)\s+(\w+\s+)?TABLE\b/i.test(s.text));
  const skipped = statements.length - about.length;
  return skipped === 0 ? about : [...about, { text: "", operations: [], leftOut: [`${skipped} SQL ${skipped === 1 ? "statement" : "statements"} that no table is made with`] }];
}

const PARSERS: Record<Kind, (text: string) => ParsedStatement[]> = { prisma: parsePrisma, drizzle: parseDrizzle, sql: parseSql };

/** Makes a design of Prisma, Drizzle and SQL files. They are read here, in the browser, and never run. */
export function designFromFiles(files: CodeFile[]): ImportedDesign {
  // Together, as one file can point at tables in another
  const statements = (Object.keys(PARSERS) as Kind[]).flatMap((kind) => {
    const text = files.filter((f) => kindOf(f) === kind).map((f) => f.text).join("\n");
    return text ? PARSERS[kind](text) : [];
  });

  const now = new Date().toISOString();
  const empty: Schema = { id: "", name: "", description: null, version: 1, createdAt: now, updatedAt: now, tables: [], relationships: [] };
  const { schema, lines } = applyStatements(empty, statements);
  return {
    name: nameFrom(files),
    design: { tables: layoutTables(schema.tables, schema.relationships), relationships: schema.relationships },
    notes: [...new Set(lines.filter((l) => l.type === "error" || l.type === "left_out").map((l) => l.message))],
  };
}

function nameFrom(files: CodeFile[]): string {
  const base = toIdentifier((files[0]?.name ?? "").replace(/\.[^.]+$/, ""));
  // schema.prisma and schema.ts say nothing about what is in them
  return !base || /^(schema|index|dump|tables|models)$/i.test(base) ? "imported" : base;
}
