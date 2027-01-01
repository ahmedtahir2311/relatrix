import type { AuthSession, Column, DbConnection, GenerationJob, Relationship, Schema, Table } from "@relatrix/contracts";

const now = "2026-04-30T00:00:00.000Z";

export const session = (overrides: Partial<AuthSession> = {}): AuthSession => ({
  user: { id: "u1", email: "ada@example.com", name: "Ada", avatarUrl: null, mustConfirmEmail: false, pendingEmail: null, createdAt: now, updatedAt: now },
  token: "access-1",
  refreshToken: "refresh-1",
  expiresAt: new Date(Date.now() + 900_000).toISOString(),
  ...overrides,
});

export const column = (id: string, overrides: Partial<Column> = {}): Column => ({
  id, tableId: "", name: id, dataType: "UUID", isPrimaryKey: false, isNullable: false, isUnique: false,
  isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0, ...overrides,
});

export const table = (id: string, columns: Column[] = [], overrides: Partial<Table> = {}): Table => ({
  id, schemaId: "s", name: id, displayName: id, color: "#6366f1", positionX: 0, positionY: 0,
  columns: columns.map((c) => ({ ...c, tableId: id })), ...overrides,
});

/** `from` holds the foreign key and points at `to`: "orders.user_id" → "users.id". */
export const relationship = (from: string, to: string, overrides: Partial<Relationship> = {}): Relationship => ({
  id: `${from}>${to}`, schemaId: "s",
  sourceTableId: from.split(".")[0], sourceColumnId: from, targetTableId: to.split(".")[0], targetColumnId: to,
  relationshipType: "ONE_TO_MANY", minCardinality: 0, maxCardinality: 5, onDelete: "CASCADE", ...overrides,
});

export const schema = (overrides: Partial<Schema> = {}): Schema => ({
  id: "s", name: "shop", description: null, version: 1, createdAt: now, updatedAt: now, tables: [], relationships: [], ...overrides,
});

/** users ← orders. Column IDs are "table.column". */
export const shop = (overrides: Partial<Schema> = {}): Schema =>
  schema({
    tables: [
      table("users", [column("users.id", { name: "id", isPrimaryKey: true })]),
      table("orders", [
        column("orders.id", { name: "id", isPrimaryKey: true }),
        column("orders.user_id", { name: "user_id", isForeignKey: true }),
      ]),
    ],
    relationships: [relationship("orders.user_id", "users.id")],
    ...overrides,
  });

export const job = (overrides: Partial<GenerationJob> = {}): GenerationJob => ({
  id: "j1", schemaId: "s", schemaName: "shop", status: "running",
  config: { schemaId: "s", tableRowCounts: {}, seed: 1, batchSize: 10, locale: "en", exportFormat: "SQL" },
  estimate: { totalRows: 20, perTable: { users: 10, orders: 10 }, estimatedDurationMs: 1, estimatedSizeBytes: 1, insertOrder: ["users", "orders"] },
  rowsGenerated: 0, rowsEstimated: 20, exportInfo: null, errorInfo: null, hasReport: false, createdAt: now, startedAt: now, completedAt: null,
  ...overrides,
});

export const connection = (overrides: Partial<DbConnection> = {}): DbConnection => ({
  id: "c1", name: "Local", dialect: "postgresql", host: "db.test", port: 5432, database: "shop", username: "app", ssl: false, sslAllowSelfSigned: false,
  status: "ok", lastTestedAt: null, lastError: null, createdAt: now, updatedAt: now, ...overrides,
});
