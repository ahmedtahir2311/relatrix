import { closeSync, openSync, writeSync } from 'fs';
import type { DbDialect, GenerationReport } from '@relatrix/contracts';
import { csvPieces, generateTables, jsonPieces, sqlPieces, type Design, type Generated, type GenerateOptions } from '@relatrix/engine';
import { csvZipPieces } from './csv-zip';

/** Everything a job needs, as plain data, because it goes to another thread. */
export interface Work {
  design: Design;
  options: GenerateOptions;
  dialect: DbDialect;
  /** A file to write, or null for SQL to run in a database. */
  file: { format: 'SQL' | 'JSON' | 'CSV'; path: string } | null;
}

export type WorkStep =
  | { type: 'table'; tableId: string; tableName: string; rows: number }
  /** All rows are there. A fact can add some to those of the tables. */
  | { type: 'made'; rows: number }
  | { type: 'sql'; sql: string };

export interface WorkResult {
  fileSizeBytes: number;
  report: GenerationReport;
}

/** Makes the rows of a job and writes them. Takes seconds without a pause, so it runs in GenerationRunner's thread. */
export function* work({ design, options, dialect, file }: Work): Generator<WorkStep, WorkResult> {
  const steps = generateTables(design, options);
  let step = steps.next();
  while (!step.done) {
    const { table, rows } = step.value;
    yield { type: 'table', tableId: table.id, tableName: table.displayName, rows };
    step = steps.next();
  }
  const made = step.value;
  yield { type: 'made', rows: [...made.data.values()].reduce((sum, rows) => sum + rows.length, 0) };

  let fileSizeBytes = 0;
  if (file) fileSizeBytes = write(file.path, piecesOf(made, file.format, dialect));
  else for (const sql of sqlPieces(made.tables, made.data, dialect)) yield { type: 'sql', sql };
  return { fileSizeBytes, report: made.report(dialect) };
}

function piecesOf({ tables, data }: Generated, format: 'SQL' | 'JSON' | 'CSV', dialect: DbDialect): Iterable<string | Uint8Array> {
  switch (format) {
    case 'SQL': return sqlPieces(tables, data, dialect);
    case 'JSON': return jsonPieces(tables, data);
    case 'CSV': return csvZipPieces(tables.map((t) => ({ name: t.name, pieces: csvPieces(t, data.get(t.id) ?? []) })));
    default: throw new Error(`Unknown export format: ${String(format)}`);
  }
}

/** Returns the size in bytes. */
function write(path: string, pieces: Iterable<string | Uint8Array>): number {
  let size = 0;
  // Only for the owner: it holds a user's design
  const file = openSync(path, 'w', 0o600);
  try {
    for (const piece of pieces) {
      const bytes = typeof piece === 'string' ? Buffer.from(piece) : piece;
      for (let done = 0; done < bytes.length; ) done += writeSync(file, bytes, done);
      size += bytes.length;
    }
  } finally {
    closeSync(file);
  }
  return size;
}
