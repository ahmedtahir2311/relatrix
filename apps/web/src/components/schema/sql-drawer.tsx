"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Terminal,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useCreateTable,
  useCreateColumn,
  useDeleteTable,
  useUpdateTable,
  useDeleteColumn,
  useCreateRelationship,
} from "@/hooks/queries/use-schemas";
import { cn } from "@/lib/utils";
import type {
  DataType,
  Schema,
} from "@relatrix/contracts";

// ── Tokeniser ─────────────────────────────────────────────────────────────────
// Splits a column definition on whitespace, keeping (…) groups attached to
// the preceding token so "DECIMAL(10,2)" stays as one token.

function tokeniseColDef(s: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  for (const ch of s) {
    if (ch === "(") { depth++; cur += ch; }
    else if (ch === ")") { depth--; cur += ch; }
    else if ((ch === " " || ch === "\t") && depth === 0) {
      if (cur) { out.push(cur); cur = ""; }
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

// ── Type resolver ─────────────────────────────────────────────────────────────

const TYPE_MAP: Record<string, DataType> = {
  VARCHAR: "VARCHAR", "CHARACTER VARYING": "VARCHAR", "CHAR VARYING": "VARCHAR",
  TEXT: "TEXT",
  INT: "INTEGER", INTEGER: "INTEGER", INT4: "INTEGER", INT2: "INTEGER", SMALLINT: "INTEGER",
  BIGINT: "BIGINT", INT8: "BIGINT",
  DECIMAL: "DECIMAL", NUMERIC: "DECIMAL", FLOAT: "DECIMAL", REAL: "DECIMAL", "DOUBLE PRECISION": "DECIMAL",
  BOOLEAN: "BOOLEAN", BOOL: "BOOLEAN",
  TIMESTAMP: "TIMESTAMP", TIMESTAMPTZ: "TIMESTAMP",
  "TIMESTAMP WITH TIME ZONE": "TIMESTAMP", "TIMESTAMP WITHOUT TIME ZONE": "TIMESTAMP",
  DATE: "DATE",
  UUID: "UUID",
  SERIAL: "SERIAL", BIGSERIAL: "SERIAL", SMALLSERIAL: "SERIAL",
  JSON: "JSON", JSONB: "JSON",
};

// Multi-word types that must be matched before the single-word fallback
const MULTI_WORD_TYPES: [string, DataType][] = [
  ["DOUBLE PRECISION", "DECIMAL"],
  ["CHARACTER VARYING", "VARCHAR"],
  ["CHAR VARYING", "VARCHAR"],
  ["TIMESTAMP WITH TIME ZONE", "TIMESTAMP"],
  ["TIMESTAMP WITHOUT TIME ZONE", "TIMESTAMP"],
];

function resolveDataType(token: string): DataType {
  // Strip size param: "VARCHAR(255)" → "VARCHAR"
  const up = token.toUpperCase().replace(/\(.*\)$/, "").trim();
  return TYPE_MAP[up] ?? "TEXT";
}

// ── Column definition parser ──────────────────────────────────────────────────

type ParsedColumn = {
  name: string;
  dataType: DataType;
  isPrimaryKey: boolean;
  isNullable: boolean;
  isUnique: boolean;
  isForeignKey: boolean;
  defaultValue?: string;
  references?: { table: string; column: string };
};

function parseColumnDef(def: string): ParsedColumn | null {
  const trimmed = def.trim();
  // Skip table-level constraints
  if (/^(PRIMARY\s+KEY|UNIQUE|FOREIGN\s+KEY|CHECK|CONSTRAINT|INDEX)/i.test(trimmed)) return null;

  const tokens = tokeniseColDef(trimmed);
  if (tokens.length < 2) return null;

  const name = tokens[0].replace(/^["'`]|["'`]$/g, "").toLowerCase();
  const upperRest = tokens.slice(1).map((t) => t.toUpperCase());

  // Try multi-word type first
  let dataType: DataType = "TEXT";
  let constraintStart = 2; // 1 (name) + 1 (type token)

  let matchedMulti = false;
  for (const [mwt, dt] of MULTI_WORD_TYPES) {
    const words = mwt.split(" ");
    if (upperRest.slice(0, words.length).join(" ") === mwt) {
      dataType = dt;
      constraintStart = 1 + words.length;
      matchedMulti = true;
      break;
    }
  }
  if (!matchedMulti) {
    dataType = resolveDataType(tokens[1]);
    constraintStart = 2;
  }

  const cTokens = tokens.slice(constraintStart);       // constraint tokens (original case)
  const cUp = cTokens.map((t) => t.toUpperCase());     // upper-cased for matching
  const cStr = cUp.join(" ");

  const isPrimaryKey = /PRIMARY\s+KEY/.test(cStr);
  const isUnique = /\bUNIQUE\b/.test(cStr);
  const isNullable = isPrimaryKey ? false : !/NOT\s+NULL/.test(cStr);

  // DEFAULT — take the token immediately after the keyword
  let defaultValue: string | undefined;
  const defIdx = cUp.indexOf("DEFAULT");
  if (defIdx !== -1 && defIdx + 1 < cTokens.length) defaultValue = cTokens[defIdx + 1];

  // REFERENCES other_table(col) or REFERENCES other_table
  let references: { table: string; column: string } | undefined;
  const refIdx = cUp.indexOf("REFERENCES");
  if (refIdx !== -1 && refIdx + 1 < cTokens.length) {
    const ref = cTokens[refIdx + 1].match(/^(\w+)(?:\((\w+)\))?/i);
    if (ref) references = { table: ref[1].toLowerCase(), column: (ref[2] ?? "id").toLowerCase() };
  }

  return { name, dataType, isPrimaryKey, isNullable, isUnique, isForeignKey: !!references, defaultValue, references };
}

// ── Statement splitter (respects parentheses) ─────────────────────────────────

function splitStatements(sql: string): string[] {
  const stmts: string[] = [];
  let cur = "";
  let depth = 0;
  let inString = false;
  let strChar = "";

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];

    if (inString) {
      cur += ch;
      if (ch === strChar) inString = false;
      continue;
    }
    if (ch === "'" || ch === '"') { inString = true; strChar = ch; cur += ch; continue; }
    if (sql[i] === "-" && sql[i + 1] === "-") {
      // skip line comment
      while (i < sql.length && sql[i] !== "\n") i++;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === ";" && depth === 0) {
      const s = cur.trim();
      if (s) stmts.push(s);
      cur = "";
      continue;
    }
    cur += ch;
  }
  const s = cur.trim();
  if (s) stmts.push(s);
  return stmts;
}

// ── Split column defs (respects parentheses) ──────────────────────────────────

function splitByComma(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")") depth--;
    else if (s[i] === "," && depth === 0) {
      parts.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(s.slice(start).trim());
  return parts.filter(Boolean);
}

// ── Operation types ───────────────────────────────────────────────────────────

type Operation =
  | { kind: "create"; tableName: string; columns: ParsedColumn[] }
  | { kind: "drop"; tableName: string }
  | { kind: "add_column"; tableName: string; column: ParsedColumn }
  | { kind: "drop_column"; tableName: string; columnName: string }
  | { kind: "rename_table"; tableName: string; newName: string };

function parseStatement(raw: string): Operation | null {
  const s = raw.trim();

  // CREATE TABLE
  if (/^CREATE\s+(TEMP\s+|TEMPORARY\s+)?TABLE\s+/i.test(s)) {
    const nameMatch = s.match(
      /CREATE\s+(?:TEMP\s+|TEMPORARY\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["'`]?(\w+)["'`]?\s*\(/i,
    );
    if (!nameMatch) return null;
    const tableName = nameMatch[1].toLowerCase();
    const bodyStart = s.indexOf("(");
    const bodyEnd = s.lastIndexOf(")");
    if (bodyStart === -1 || bodyEnd === -1) return null;
    const body = s.slice(bodyStart + 1, bodyEnd);
    const columns = splitByComma(body)
      .map(parseColumnDef)
      .filter((c): c is ParsedColumn => c !== null);
    return { kind: "create", tableName, columns };
  }

  // DROP TABLE
  if (/^DROP\s+TABLE\s+/i.test(s)) {
    const m = s.match(/DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?["'`]?(\w+)["'`]?/i);
    if (!m) return null;
    return { kind: "drop", tableName: m[1].toLowerCase() };
  }

  // ALTER TABLE
  if (/^ALTER\s+TABLE\s+/i.test(s)) {
    const tblMatch = s.match(/ALTER\s+TABLE\s+["'`]?(\w+)["'`]?\s+/i);
    if (!tblMatch) return null;
    const tableName = tblMatch[1].toLowerCase();
    const rest = s.slice(tblMatch[0].length).trim();

    if (/^ADD\s+(COLUMN\s+)?/i.test(rest)) {
      const colDef = rest.replace(/^ADD\s+(COLUMN\s+)?/i, "").trim();
      const col = parseColumnDef(colDef);
      if (!col) return null;
      return { kind: "add_column", tableName, column: col };
    }
    if (/^DROP\s+(COLUMN\s+)?/i.test(rest)) {
      const colName = rest.replace(/^DROP\s+(COLUMN\s+)?/i, "").trim()
        .replace(/^["'`]|["'`]$/g, "").toLowerCase();
      return { kind: "drop_column", tableName, columnName: colName };
    }
    if (/^RENAME\s+TO\s+/i.test(rest)) {
      const newName = rest.replace(/^RENAME\s+TO\s+/i, "").trim()
        .replace(/^["'`]|["'`]$/g, "").toLowerCase();
      return { kind: "rename_table", tableName, newName };
    }
  }

  return null;
}

// ── Log ───────────────────────────────────────────────────────────────────────

type LogEntry =
  | { type: "ok"; message: string }
  | { type: "err"; message: string }
  | { type: "info"; message: string };

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  open: boolean;
  onClose: () => void;
  schema: Schema;
}

const PLACEHOLDER = `-- SQL edits this schema directly — no database needed
-- Ctrl + Enter to run

CREATE TABLE products (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(255) NOT NULL,
  price      DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP   NOT NULL DEFAULT NOW()
);

ALTER TABLE products ADD COLUMN stock INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products DROP COLUMN stock;
ALTER TABLE products RENAME TO items;
DROP TABLE items;`;

export function SqlDrawer({ open, onClose, schema }: Props): React.ReactElement {
  const [sql, setSql] = useState("");
  const [log, setLog] = useState<LogEntry[]>([]);
  const [running, setRunning] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const createTableMut    = useCreateTable(schema.id);
  const deleteTableMut    = useDeleteTable(schema.id);
  const updateTableMut    = useUpdateTable(schema.id);
  const createColumnMut   = useCreateColumn(schema.id);
  const deleteColumnMut   = useDeleteColumn(schema.id);
  const createRelMut      = useCreateRelationship(schema.id);

  const run = async () => {
    const stmts = splitStatements(sql);
    const ops = stmts.map(parseStatement).filter((o): o is Operation => o !== null);

    if (ops.length === 0) {
      setLog([{ type: "err", message: "No valid DDL found. Supported: CREATE TABLE, DROP TABLE, ALTER TABLE ADD/DROP COLUMN, RENAME TO." }]);
      return;
    }

    setLog([]);
    setRunning(true);

    // live copy — updated from every mutation return value so subsequent ops
    // can find tables/columns that were just created in this same run
    let live: Schema = schema;

    // Deferred FK ops — collected during CREATE TABLE, applied after all tables exist
    type FkOp = { fromTable: string; fromCol: string; toTable: string; toCol: string };
    const fkQueue: FkOp[] = [];

    const addLog = (entry: LogEntry) => setLog((p) => [...p, entry]);

    for (const op of ops) {
      try {
        // ── CREATE TABLE ───────────────────────────────────────────────────────
        if (op.kind === "create") {
          const col = live.tables.length % 4;
          const row = Math.floor(live.tables.length / 4);

          live = await createTableMut.mutateAsync({
            name: op.tableName,
            displayName: op.tableName.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
            positionX: 80 + col * 340,
            positionY: 80 + row * 280,
          });

          const created = live.tables.find((t) => t.name === op.tableName);
          if (!created) { addLog({ type: "err", message: `Created table "${op.tableName}" but couldn't resolve its ID.` }); continue; }

          addLog({ type: "ok", message: `CREATE TABLE ${op.tableName}` });

          for (const colDef of op.columns) {
            live = await createColumnMut.mutateAsync({ tableId: created.id, ...colDef });
            addLog({ type: "info", message: `  + ${colDef.name}  ${colDef.dataType}${colDef.isPrimaryKey ? "  PK" : ""}${!colDef.isNullable ? "  NOT NULL" : ""}` });

            if (colDef.references) {
              fkQueue.push({ fromTable: op.tableName, fromCol: colDef.name, toTable: colDef.references.table, toCol: colDef.references.column });
            }
          }
        }

        // ── DROP TABLE ─────────────────────────────────────────────────────────
        else if (op.kind === "drop") {
          const target = live.tables.find((t) => t.name === op.tableName);
          if (!target) { addLog({ type: "err", message: `DROP TABLE: "${op.tableName}" not found in schema.` }); continue; }
          live = await deleteTableMut.mutateAsync(target.id);
          addLog({ type: "ok", message: `DROP TABLE ${op.tableName}` });
        }

        // ── ALTER TABLE ADD COLUMN ─────────────────────────────────────────────
        else if (op.kind === "add_column") {
          const target = live.tables.find((t) => t.name === op.tableName);
          if (!target) { addLog({ type: "err", message: `ALTER TABLE: "${op.tableName}" not found in schema.` }); continue; }
          live = await createColumnMut.mutateAsync({ tableId: target.id, ...op.column });
          addLog({ type: "ok", message: `ALTER TABLE ${op.tableName} ADD COLUMN ${op.column.name} ${op.column.dataType}` });
        }

        // ── ALTER TABLE DROP COLUMN ────────────────────────────────────────────
        else if (op.kind === "drop_column") {
          const target = live.tables.find((t) => t.name === op.tableName);
          if (!target) { addLog({ type: "err", message: `ALTER TABLE: "${op.tableName}" not found in schema.` }); continue; }
          const col = target.columns.find((c) => c.name === op.columnName);
          if (!col) { addLog({ type: "err", message: `ALTER TABLE: column "${op.columnName}" not found in "${op.tableName}".` }); continue; }
          live = await deleteColumnMut.mutateAsync(col.id);
          addLog({ type: "ok", message: `ALTER TABLE ${op.tableName} DROP COLUMN ${op.columnName}` });
        }

        // ── ALTER TABLE RENAME TO ──────────────────────────────────────────────
        else if (op.kind === "rename_table") {
          const target = live.tables.find((t) => t.name === op.tableName);
          if (!target) { addLog({ type: "err", message: `ALTER TABLE: "${op.tableName}" not found in schema.` }); continue; }
          live = await updateTableMut.mutateAsync({ id: target.id, name: op.newName });
          addLog({ type: "ok", message: `ALTER TABLE ${op.tableName} RENAME TO ${op.newName}` });
        }
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { error?: { message?: string } } } })
            ?.response?.data?.error?.message ??
          (err as Error)?.message ?? "Unknown error";
        addLog({ type: "err", message: `Error: ${msg}` });
      }
    }

    // ── Create FK relationships after all tables/columns exist ─────────────────
    for (const fk of fkQueue) {
      const srcTable = live.tables.find((t) => t.name === fk.fromTable);
      const tgtTable = live.tables.find((t) => t.name === fk.toTable);
      if (!srcTable || !tgtTable) {
        addLog({ type: "err", message: `FK: could not find "${fk.fromTable}" → "${fk.toTable}"` });
        continue;
      }
      const srcCol = srcTable.columns.find((c) => c.name === fk.fromCol);
      const tgtCol = tgtTable.columns.find((c) => c.name === fk.toCol);
      if (!srcCol || !tgtCol) {
        addLog({ type: "err", message: `FK: column "${fk.fromCol}" or "${fk.toCol}" not found.` });
        continue;
      }
      try {
        live = await createRelMut.mutateAsync({
          sourceTableId: srcTable.id,
          sourceColumnId: srcCol.id,
          targetTableId: tgtTable.id,
          targetColumnId: tgtCol.id,
          relationshipType: "ONE_TO_MANY",
          minCardinality: 0,
          maxCardinality: 10,
          onDelete: "NO_ACTION",
        });
        addLog({ type: "info", message: `  → FK  ${fk.fromTable}.${fk.fromCol} → ${fk.toTable}.${fk.toCol}` });
      } catch {
        addLog({ type: "err", message: `FK: failed to create ${fk.fromTable}.${fk.fromCol} → ${fk.toTable}.${fk.toCol}` });
      }
    }

    setRunning(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); }
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = sql.slice(0, start) + "  " + sql.slice(end);
      setSql(next);
      requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = start + 2; });
    }
  };

  const hasErrors = log.some((l) => l.type === "err");
  const hasOk     = log.some((l) => l.type === "ok");
  const lineCount  = (sql || PLACEHOLDER).split("\n").length;

  return (
    <>
      <div
        className={cn(
          "absolute inset-0 z-20 bg-background/30 backdrop-blur-[1px] transition-opacity duration-300",
          open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className={cn(
          "absolute inset-x-0 bottom-0 z-30 flex flex-col border-t border-border bg-panel shadow-2xl transition-transform duration-300 ease-in-out",
          open ? "translate-y-0" : "translate-y-full",
        )}
        style={{ height: "52%" }}
      >
        {/* Toolbar */}
        <div className="flex h-10 shrink-0 items-center gap-3 border-b border-border px-4">
          <Terminal className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">SQL</span>
          <span className="text-[10px] text-muted-foreground/40">— edits this schema directly</span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setSql(""); setLog([]); }}
              disabled={!sql && log.length === 0}
              className="rounded px-2 py-1 text-[10px] text-muted-foreground transition hover:bg-panel-2 hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
            >
              Clear
            </button>
            <Button size="sm" className="h-6 px-3 text-[11px]" onClick={run} disabled={!sql.trim() || running}>
              {running ? "Running…" : "Run"}
              <kbd className="ml-1.5 rounded border border-white/20 bg-white/10 px-1 text-[9px]">⌘↵</kbd>
            </Button>
            <button type="button" onClick={onClose} className="ml-1 rounded p-1 text-muted-foreground hover:bg-panel-2 hover:text-foreground">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Editor + Output */}
        <div className="flex flex-1 overflow-hidden">
          {/* Editor */}
          <div className="relative flex-1 overflow-hidden border-r border-border">
            <div
              className="pointer-events-none absolute left-0 top-0 z-10 w-9 border-r border-[#21262d] bg-[#0d1117] select-none overflow-hidden"
              style={{ height: "100%" }}
            >
              {Array.from({ length: lineCount }, (_, i) => (
                <div key={i} className="flex h-[21px] items-center justify-end pr-2 font-mono text-[10px] text-[#484f58]">
                  {i + 1}
                </div>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={PLACEHOLDER}
              spellCheck={false}
              className="h-full w-full resize-none bg-[#0d1117] py-1 pr-4 font-mono text-[13px] text-[#e6edf3] outline-none placeholder:text-[#484f58]"
              style={{ paddingLeft: "2.75rem", caretColor: "#58a6ff" }}
            />
          </div>

          {/* Output */}
          <div className="flex w-[38%] shrink-0 flex-col overflow-hidden">
            <div className="flex h-8 shrink-0 items-center gap-1.5 border-b border-border px-3">
              <ChevronDown className="h-3 w-3 text-muted-foreground" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Output</span>
              {log.length > 0 && (
                <span className={cn("ml-1 rounded-full px-1.5 py-0.5 text-[9px] font-medium", hasErrors ? "bg-danger/20 text-danger" : "bg-emerald-500/20 text-emerald-400")}>
                  {hasErrors ? "errors" : "ok"}
                </span>
              )}
            </div>
            <div className="flex-1 overflow-auto p-3">
              {log.length === 0 && !running && (
                <div className="flex h-full flex-col items-center justify-center gap-1.5 text-center">
                  <Terminal className="h-6 w-6 text-muted-foreground/20" />
                  <p className="text-[11px] text-muted-foreground/40">
                    CREATE TABLE · DROP TABLE<br />ALTER TABLE ADD / DROP COLUMN · RENAME TO<br />REFERENCES creates FK arrows on the canvas
                  </p>
                </div>
              )}

              {running && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-border border-t-primary" />
                  Applying…
                </div>
              )}

              {log.length > 0 && !running && (
                <div className="space-y-1 font-mono text-[11px]">
                  {log.map((entry, i) => (
                    <div
                      key={i}
                      className={cn(
                        "flex items-start gap-2 leading-relaxed",
                        entry.type === "err"  && "text-danger",
                        entry.type === "ok"   && "text-emerald-400",
                        entry.type === "info" && "text-muted-foreground",
                      )}
                    >
                      {entry.type === "ok"  && <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />}
                      {entry.type === "err" && <AlertCircle  className="mt-0.5 h-3 w-3 shrink-0" />}
                      {entry.type === "info" && <span className="w-3 shrink-0" />}
                      <span>{entry.message}</span>
                    </div>
                  ))}
                  {!hasErrors && hasOk && (
                    <div className="mt-3 rounded-md border border-emerald-500/20 bg-emerald-500/10 p-2 text-[10px] text-emerald-400/80">
                      Done — canvas updated.
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
