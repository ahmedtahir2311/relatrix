import { strToU8, zipSync } from "fflate";
import { csvPieces, generateTables, jsonPieces, sqlPieces, type Design, type Generated, type GenerateOptions } from "@relatrix/engine";
import type { DbDialect, ExportFormat, GenerationReport } from "@relatrix/contracts";

/** Everything a job needs, as plain data, because it goes to another thread. */
export interface DemoWork {
  design: Design;
  options: GenerateOptions;
  format: ExportFormat;
  dialect: DbDialect;
}

export interface DemoResult {
  file: Blob;
  rows: number;
  report: GenerationReport;
}

/** The rows of a job, made by the same engine as in the API. */
export function makeJob({ design, options, format, dialect }: DemoWork): DemoResult {
  const steps = generateTables(design, options);
  let step = steps.next();
  while (!step.done) step = steps.next();
  const made = step.value;
  return {
    file: fileOf(made, format, dialect),
    rows: [...made.data.values()].reduce((sum, rows) => sum + rows.length, 0),
    report: made.report(dialect),
  };
}

function fileOf({ tables, data }: Generated, format: ExportFormat, dialect: DbDialect): Blob {
  switch (format) {
    case "SQL":
      return new Blob([...sqlPieces(tables, data, dialect)], { type: "application/sql" });
    case "JSON":
      return new Blob([...jsonPieces(tables, data)], { type: "application/json" });
    case "CSV": {
      const files = tables.map((t) => [`${t.name}.csv`, strToU8([...csvPieces(t, data.get(t.id) ?? [])].join(""))]);
      return new Blob([zipSync(Object.fromEntries(files))], { type: "application/zip" });
    }
    // There is no database to fill
    case "DIRECT_SEED":
      return new Blob([]);
  }
}
