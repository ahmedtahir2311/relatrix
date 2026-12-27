import { http, HttpResponse } from "msw";
import {
  QUERY_SCALES,
  recipeFilesSchema,
  shareRecipeSchema,
  startLabRunSchema,
  type GenerationJob,
  type GenerationReport,
  type LabReport,
  type LabRun,
  type Recipe,
  type Schema,
} from "@relatrix/contracts";
import { getMockDb } from "./db";

// Stand-ins for the lab and for recipes. The numbers are made up, but have the
// shape of the real ones. Kept for as long as the page is open.

const RUN_MS = 3_000;
const runs: Array<LabRun & { until: number }> = [];
const recipes = new Map<string, { recipe: Recipe; createdAt: string }>();

const ok = (data: unknown, meta?: object): Response => HttpResponse.json({ success: true, message: "OK", data, ...(meta && { meta }) } as never);
const fail = (code: string, message: string, status: number): Response => HttpResponse.json({ success: false, error: { code, message } }, { status });
const schemaOf = (id: string | null): Schema | undefined => getMockDb().schemas.find((s) => s.id === id);

/** A run as it is by now. */
function advance(run: (typeof runs)[number]): LabRun {
  const left = run.until - Date.now();
  if (run.status === "running") {
    run.progress = { percent: Math.min(99, Math.round((1 - left / RUN_MS) * 100)), message: "Working on it" };
    if (run.kind === "live") run.report = reportFor(run);
    if (left <= 0) Object.assign(run, { status: "completed", progress: { percent: 100, message: "Done" }, report: reportFor(run), finishedAt: new Date().toISOString() });
  }
  const shown: LabRun & { until?: number } = { ...run };
  delete shown.until;
  return shown;
}

function reportFor(run: (typeof runs)[number]): LabReport {
  const schema = schemaOf(run.schemaId);
  const tables = schema?.tables ?? [];
  const config = run.config;
  const first = tables[0]?.name ?? "users";
  switch (config.kind) {
    case "rehearsal": {
      const sql = `ALTER TABLE "${first}" ADD COLUMN "nickname" VARCHAR(255);`;
      const step = { sql, ms: 2.1, blocks: [{ table: first, what: "reads and writes" as const }] };
      return {
        kind: "rehearsal", tables: tables.map((t) => ({ name: t.name, rows: 100_000, realRows: 100_000 })), safer: null, advice: [], badRows: [],
        direct: { statements: [step], totalMs: 4, longestReadMs: 6, longestWriteMs: 9 },
        back: { statements: [{ ...step, sql: `ALTER TABLE "${first}" DROP COLUMN "nickname";` }], totalMs: 3, longestReadMs: 0, longestWriteMs: 0, warnings: [] },
      };
    }
    case "queries":
      return {
        kind: "queries", timeLimitMs: 10_000, slowTableIds: tables.slice(0, 1).map((t) => t.id),
        sizes: QUERY_SCALES.map((scale) => ({ scale, rows: scale * config.rows * tables.length })),
        queries: config.queries.map((sql) => ({ sql, fullScans: [first], points: QUERY_SCALES.map((scale) => ({ scale, ms: 0.4 * scale })) })),
        indexes: [{ table: first, columns: ["created_at"], sql: `CREATE INDEX "idx_${first}_created_at" ON "${first}" ("created_at");`, sizeBytes: 2_200_000, helps: [{ query: 0, beforeMs: 40, afterMs: 0.3 }] }],
      };
    case "tenants":
      return {
        kind: "tenants", fixesWork: true, notes: [],
        tables: tables.map((t) => ({ name: t.name, path: t.name, leaks: t.name === first ? ["read"] : [], ownRowsVisible: true, fix: t.name === first ? `ALTER TABLE "${t.name}" ENABLE ROW LEVEL SECURITY;` : null })),
      };
    case "live": {
      const done = Math.max(0, Math.round((1 - (run.until - Date.now()) / RUN_MS) * 50));
      return { kind: "live", inserted: done, updated: Math.floor(done / 3), refused: 0, firstError: null, clock: new Date().toISOString(), recent: [`New ${first} ${done}`], rewound: run.report?.kind === "live" && run.report.rewound };
    }
  }
}

const find = (id: unknown) => runs.find((r) => r.id === id);

export const labHandlers = [
  http.get("/api/lab", () => ok({ sandbox: true })),

  http.post("/api/lab/runs", async ({ request }) => {
    const parsed = startLabRunSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    const schema = schemaOf(parsed.data.schemaId);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    if (runs.some((r) => r.kind === parsed.data.kind && advance(r).status === "running")) return fail("CONFLICT", "One of these is still going. Stop it, or wait for it to end.", 409);
    const run = {
      id: crypto.randomUUID(), kind: parsed.data.kind, schemaId: schema.id, schemaName: schema.name, status: "running" as const, config: parsed.data,
      progress: { percent: 0, message: "Waiting" }, report: null, error: null, createdAt: new Date().toISOString(), finishedAt: null, until: Date.now() + RUN_MS,
    };
    runs.unshift(run);
    return ok(advance(run));
  }),

  http.get("/api/lab/runs", ({ request }) => {
    const { searchParams } = new URL(request.url);
    const [kind, schemaId] = [searchParams.get("kind"), searchParams.get("schemaId")];
    const list = runs.filter((r) => (!kind || r.kind === kind) && (!schemaId || r.schemaId === schemaId)).map(advance);
    return ok(list, { total: list.length, offset: 0, limit: 10 });
  }),

  http.get("/api/lab/runs/:id", ({ params }) => {
    const run = find(params.id);
    return run ? ok(advance(run)) : fail("NOT_FOUND", "Run not found", 404);
  }),

  http.post("/api/lab/runs/:id/stop", ({ params }) => {
    const run = find(params.id);
    if (!run) return fail("NOT_FOUND", "Run not found", 404);
    advance(run);
    if (run.status === "running") Object.assign(run, { status: "cancelled", finishedAt: new Date().toISOString() });
    return ok(advance(run));
  }),

  http.post("/api/lab/runs/:id/rewind", ({ params }) => {
    const run = find(params.id);
    if (run?.report?.kind !== "live") return fail("BAD_REQUEST", "Only a live run that wrote something can be taken back.", 400);
    run.report = { ...run.report, rewound: true };
    return ok(advance(run));
  }),
];

export const recipeHandlers = [
  http.post("/api/recipes", async ({ request }) => {
    const parsed = shareRecipeSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    const token = crypto.randomUUID().replaceAll("-", "");
    recipes.set(token, { recipe: parsed.data.recipe, createdAt: new Date().toISOString() });
    return ok({ token, isMine: true, ...recipes.get(token) });
  }),

  http.post("/api/recipes/files", async ({ request }) => {
    const parsed = recipeFilesSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    return ok([{ name: parsed.data.format === "prisma" ? "prisma/schema.prisma" : "schema.ts", content: `// ${parsed.data.recipe.design.name}\n` }]);
  }),

  http.get("/api/recipes/:token", ({ params }) => {
    const found = recipes.get(String(params.token));
    return found ? ok({ token: params.token, isMine: true, ...found }) : fail("NOT_FOUND", "This link does not work. It may have been switched off.", 404);
  }),

  http.post("/api/recipes/:token/copy", ({ params }) => {
    const found = recipes.get(String(params.token));
    if (!found) return fail("NOT_FOUND", "This link does not work. It may have been switched off.", 404);
    // The IDs stay the same, which nothing here minds
    const { recipe } = found;
    const now = new Date().toISOString();
    const schema: Schema = {
      id: crypto.randomUUID(), name: recipe.design.name, description: recipe.design.description ?? null, version: 1, createdAt: now, updatedAt: now,
      tables: recipe.design.tables.map((t) => ({ ...t, schemaId: "", columns: t.columns.map((c) => ({ ...c, tableId: t.id, defaultValue: c.defaultValue ?? null, fakerProvider: c.fakerProvider ?? null })) })),
      relationships: recipe.design.relationships.map((r) => ({ ...r, schemaId: "" })),
    };
    getMockDb().schemas.push(schema);
    return ok({ schema, recipe });
  }),

  http.delete("/api/recipes/:token", ({ params }) => {
    recipes.delete(String(params.token));
    return ok({ id: String(params.token) });
  }),
];

export function makeReport(job: GenerationJob): GenerationReport {
  const tables = schemaOf(job.schemaId)?.tables ?? [];
  const table = tables[0]?.name ?? "users";
  return {
    answers: (job.config.facts ?? []).map((f) => ({ type: f.type, question: `What does the ${f.type.replace("_", " ")} in ${table} come to?`, columns: ["month", "total"], rows: [["2026-05", "1080.00"], ["2026-06", "1166.40"]], sql: `SELECT * FROM "${table}";` })),
    difficult: job.config.difficult ? [{ table, key: { id: "1" }, column: "name", test: "Right-to-left text" }] : [],
    difficultTotal: job.config.difficult ? 1 : 0,
    refusals: job.config.difficult ? [{ table, test: "A second row with the same id", sql: `INSERT INTO "${table}" VALUES (1);`, refused: true }] : [],
  };
}
