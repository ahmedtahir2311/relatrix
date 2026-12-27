import { delay, http, HttpResponse } from "msw";
import { applySuggestion, designFromDraft, draftSchemaSchema, type DraftColumn, type SchemaDraft, type SchemaSuggestions, type Suggestion } from "@relatrix/contracts";
import { getMockDb } from "./db";

const ok = (data: unknown) => HttpResponse.json({ success: true, message: "OK", data });
const fail = (code: string, message: string, status: number) => HttpResponse.json({ success: false, error: { code, message } }, { status });
const notConnected = () => fail("AI_NOT_CONNECTED", "Connect an AI service under Integrations first.", 400);

const col = (name: string, dataType: DraftColumn["dataType"], extra: Partial<DraftColumn> = {}): DraftColumn => ({
  name, dataType, isPrimaryKey: false, isRequired: true, isUnique: false, defaultValue: null, values: null, provider: null, references: null, ...extra,
});
const id = col("id", "SERIAL", { isPrimaryKey: true });
const to = (table: string, column: string, maxChildren: number) =>
  col(column, "INTEGER", { references: { table, column: "id", minChildren: 0, maxChildren, onDelete: "RESTRICT" } });

/** The same gym whatever is asked: there is no AI behind the sample data. */
const GYM = [
  { name: "members", columns: [id, col("full_name", "VARCHAR"), col("email", "VARCHAR", { isUnique: true }), col("joined_at", "DATE")] },
  { name: "trainers", columns: [id, col("full_name", "VARCHAR"), col("speciality", "VARCHAR", { values: ["Yoga", "Strength", "Spinning"] })] },
  { name: "classes", columns: [id, to("trainers", "trainer_id", 8), col("title", "VARCHAR"), col("starts_at", "TIMESTAMP"), col("capacity", "INTEGER")] },
  { name: "bookings", columns: [id, to("members", "member_id", 12), to("classes", "class_id", 20), col("status", "VARCHAR", { values: ["booked", "attended", "missed"] })] },
  { name: "payments", columns: [id, to("members", "member_id", 6), col("amount", "DECIMAL"), col("paid_at", "TIMESTAMP")] },
];

export const assistantHandlers = [
  http.post("/api/assistant/draft", async ({ request }) => {
    const parsed = draftSchemaSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    const { ai } = getMockDb().integrations;
    if (!ai) return notConnected();
    await delay();
    const draft: SchemaDraft = { provider: ai.provider, name: "gym", description: "Members, their classes and what they pay.", ...designFromDraft(GYM) };
    return ok(draft);
  }),
  http.post("/api/assistant/suggest", async ({ request }) => {
    const { schemaId } = (await request.json()) as { schemaId: string };
    const schema = getMockDb().schemas.find((s) => s.id === schemaId);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const { ai } = getMockDb().integrations;
    if (!ai) return notConnected();
    await delay();
    const table = schema.tables[0];
    const first: Suggestion[] = [
      { id: "1", title: "Add a table: audit_log", reason: "Without it, nobody can tell who changed what.", change: { kind: "table", table: { name: "audit_log", columns: [id, col("action", "VARCHAR"), col("created_at", "TIMESTAMP")] } } },
      ...(table ? [{ id: "2", title: `Add archived_at to ${table.name}`, reason: "Deleting a row loses its history. A date keeps it out of sight instead.", change: { kind: "column" as const, table: table.name, column: col("archived_at", "TIMESTAMP", { isRequired: false }) } }] : []),
    ];
    const name = table?.columns.find((c) => !c.isPrimaryKey && !c.isUnique && !c.isForeignKey)?.name;
    const suggestions: SchemaSuggestions = {
      provider: ai.provider,
      suggestions: [
        ...first.filter((s) => applySuggestion(schema, s.change)),
        ...(table && name ? [{ id: "3", title: `Index ${table.name} by ${name}`, reason: "Searching by it reads every row until it has one.", change: { kind: "index" as const, table: table.name, columns: [name], sql: `CREATE INDEX "idx_${table.name}_${name}" ON "${table.name}" ("${name}");` } }] : []),
      ],
    };
    return ok(suggestions);
  }),
];
