import {
  SCHEMA_TEMPLATES,
  buildTemplate,
  replaceSchemaSchema,
  type DbConnection,
  type GenerationJob,
  type Schema,
  type SchemaTemplate,
} from "@relatrix/contracts";

/** A fixed UUID for each readable name. The API contract only accepts UUIDs as ids. */
function id(name: string): string {
  let hash = 0;
  for (const char of name) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return `${hash.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;
}

/** A ready-made design as a saved schema. Its IDs are the same on every visit. */
function sample(template: SchemaTemplate, updatedAt: string): Schema {
  const { schemaName, description } = SCHEMA_TEMPLATES[template];
  let n = 0;
  const newId = () => id(`${template}_${n++}`);
  const schemaId = id(`sch_${template}`);
  const { tables, relationships } = replaceSchemaSchema.parse({ name: schemaName, ...buildTemplate(template, newId) });
  return {
    id: schemaId, name: schemaName, description, version: 1, createdAt: "2026-12-01T09:00:00Z", updatedAt,
    tables: tables.map((t) => ({
      ...t, schemaId,
      columns: t.columns.map((c) => ({ ...c, tableId: t.id, defaultValue: c.defaultValue ?? null, fakerProvider: c.fakerProvider ?? null })),
    })),
    relationships: relationships.map((r) => ({ ...r, schemaId })),
  };
}

export const SCHEMAS: Schema[] = [
  sample("erp", "2026-12-30T15:20:00Z"),
  sample("crm", "2026-12-29T12:10:00Z"),
  sample("wms", "2026-12-28T10:05:00Z"),
  sample("saas", "2026-12-27T16:40:00Z"),
];

export const CONNECTIONS: DbConnection[] = [
  {
    id: id("conn_local"),
    name: "Local Postgres",
    dialect: "postgresql",
    host: "localhost",
    port: 5432,
    database: "relatrix_dev",
    username: "postgres",
    ssl: false,
    sslAllowSelfSigned: false,
    status: "ok",
    lastTestedAt: "2026-12-29T18:00:00Z",
    lastError: null,
    createdAt: "2026-12-01T09:00:00Z",
    updatedAt: "2026-12-29T18:00:00Z",
  },
  {
    id: id("conn_staging"),
    name: "Staging Replica",
    dialect: "postgresql",
    host: "staging-db.internal",
    port: 5432,
    database: "relatrix_staging",
    username: "relatrix_rw",
    ssl: true,
    sslAllowSelfSigned: true,
    status: "failed",
    lastTestedAt: "2026-12-30T09:12:00Z",
    lastError: "connection timeout after 30s",
    createdAt: "2026-12-10T14:00:00Z",
    updatedAt: "2026-12-30T09:12:00Z",
  },
];

export const RECENT_JOBS: GenerationJob[] = [
  {
    id: id("job_001"),
    schemaId: id("sch_crm"),
    schemaName: "retail_crm",
    status: "completed",
    config: {
      schemaId: id("sch_crm"),
      tableRowCounts: {},
      seed: 42,
      batchSize: 100,
      locale: "en_US",
      exportFormat: "SQL",
    },
    createdAt: "2026-12-29T14:02:00Z",
    startedAt: "2026-12-29T14:02:01Z",
    completedAt: "2026-12-29T14:02:03Z",
    rowsGenerated: 5_300,
    rowsEstimated: 5_300,
    exportInfo: {
      format: "SQL",
      fileName: "retail_crm_seed_20261229.sql",
      fileSizeBytes: 900_000,
      downloadUrl: "/api/generation/jobs/job_001/export",
    },
    estimate: null,
    errorInfo: null,
    hasReport: false,
  },
  {
    id: id("job_002"),
    schemaId: id("sch_saas"),
    schemaName: "saas_platform",
    status: "failed",
    config: {
      schemaId: id("sch_saas"),
      tableRowCounts: {},
      seed: 7,
      batchSize: 5_000,
      locale: "en_US",
      exportFormat: "DIRECT_SEED",
      connectionId: id("conn_staging"),
    },
    createdAt: "2026-12-30T09:15:00Z",
    startedAt: "2026-12-30T09:15:01Z",
    completedAt: "2026-12-30T09:15:32Z",
    rowsGenerated: 12_400,
    rowsEstimated: 1_300_000,
    errorInfo: {
      code: "CONNECTION_TIMEOUT",
      message: "Could not reach staging-db.internal:5432 after 30s",
    },
    hasReport: false,
    estimate: null,
    exportInfo: null,
  },
];
