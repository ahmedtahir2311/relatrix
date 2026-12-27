import { FactError, planGeneration, type GenerateOptions } from "@relatrix/engine";
import { MAX_ROWS_PER_JOB, type GenerationJobConfig, type GenerationEstimate, type GenerationJob, type Schema, type StartGenerationDto } from "@relatrix/contracts";
import { getMockDb } from "./db";
import type { DemoResult, DemoWork } from "./generation.work";
import type { WorkerAnswer } from "./generation.worker";

/** A message for the user when the job can't run. */
export function estimateOf(schema: Schema, dto: StartGenerationDto): GenerationEstimate | string {
  let plan: ReturnType<typeof planGeneration>;
  try {
    plan = planGeneration(schema, optionsOf(schema, dto));
  } catch (err) {
    if (err instanceof FactError) return err.message;
    throw err;
  }
  const totalRows = Object.values(plan.counts).reduce((sum, n) => sum + n, 0);
  if (totalRows > MAX_ROWS_PER_JOB) {
    return `That is ${totalRows.toLocaleString("en")} rows. One job can make ${MAX_ROWS_PER_JOB.toLocaleString("en")} for all tables together, so ask for fewer.`;
  }
  return {
    totalRows,
    perTable: plan.counts,
    estimatedDurationMs: Math.ceil(1_000 + totalRows * 0.05),
    estimatedSizeBytes: totalRows * 220,
    insertOrder: plan.tables.map((t) => t.id),
    warnings: plan.warnings,
  };
}

function optionsOf({ tables }: Pick<Schema, "tables">, config: Omit<GenerationJobConfig, "seed"> & { seed?: number }): GenerateOptions {
  return {
    rows: Object.fromEntries(tables.map((t) => [t.id, config.tableRowCounts[t.id] ?? config.batchSize ?? 100])),
    seed: config.seed,
    locale: config.locale,
    today: config.today ? new Date(config.today) : undefined,
    realistic: config.realistic,
    difficult: config.difficult,
    facts: config.facts,
  };
}

/** Only the last one: a file can be large, and making it again gives the same rows. */
let last: { jobId: string; result: Promise<DemoResult> } | null = null;

/** The file and the report of a job. */
export function resultOf(job: GenerationJob): Promise<DemoResult> {
  if (last?.jobId === job.id) return last.result;
  const db = getMockDb();
  const design = db.designs[job.id] ?? db.schemas.find((s) => s.id === job.schemaId);
  if (!design) return Promise.reject(new Error("The schema of this job is gone"));
  const result = run({
    design: { tables: design.tables, relationships: design.relationships },
    options: optionsOf(design, job.config),
    format: job.config.exportFormat,
    dialect: job.config.dialect ?? "postgresql",
  });
  last = { jobId: job.id, result };
  return result;
}

/** In a thread of its own, so that the page keeps moving. */
async function run(work: DemoWork): Promise<DemoResult> {
  // In tests
  if (typeof Worker === "undefined") return (await import("./generation.work")).makeJob(work);
  const worker = new Worker(new URL("./generation.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => ("result" in data ? resolve(data.result) : reject(new Error(data.error)));
      worker.onerror = (e) => reject(new Error(e.message || "The rows could not be made"));
      worker.postMessage(work);
    });
  } finally {
    worker.terminate();
  }
}
