import type {
  DbConnection,
  GenerationJob,
  Schema,
  SchemaSummary,
} from "@relatrix/contracts";

/** A fixed UUID for each readable name. The API contract only accepts UUIDs as ids. */
function id(name: string): string {
  let hash = 0;
  for (const char of name) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return `${hash.toString(16).padStart(8, "0")}-0000-4000-8000-000000000000`;
}

export const ECOMMERCE_SCHEMA: Schema = {
  id: id("sch_ecom"),
  name: "ecommerce_v1",
  description: "Reference e-commerce schema with users, orders, products, and a join table.",
  version: 4,
  createdAt: "2026-04-01T09:00:00Z",
  updatedAt: "2026-04-28T15:23:00Z",
  tables: [
    {
      id: id("t_users"),
      schemaId: id("sch_ecom"),
      name: "users",
      displayName: "Users",
      color: "#6366f1",
      positionX: 80,
      positionY: 80,
      columns: [
        { id: id("c_users_id"), tableId: id("t_users"), name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0 },
        { id: id("c_users_email"), tableId: id("t_users"), name: "email", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: true, isForeignKey: false, fakerProvider: "internet.email", defaultValue: null, position: 1 },
        { id: id("c_users_name"), tableId: id("t_users"), name: "full_name", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, fakerProvider: "name.full", defaultValue: null, position: 2 },
        { id: id("c_users_created"), tableId: id("t_users"), name: "created_at", dataType: "TIMESTAMP", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: "now()", fakerProvider: null, position: 3 },
      ],
    },
    {
      id: id("t_orders"),
      schemaId: id("sch_ecom"),
      name: "orders",
      displayName: "Orders",
      color: "#22c55e",
      positionX: 480,
      positionY: 60,
      columns: [
        { id: id("c_orders_id"), tableId: id("t_orders"), name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0 },
        { id: id("c_orders_user"), tableId: id("t_orders"), name: "user_id", dataType: "UUID", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: true, defaultValue: null, fakerProvider: null, position: 1 },
        { id: id("c_orders_total"), tableId: id("t_orders"), name: "total_amount", dataType: "DECIMAL", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, fakerProvider: "finance.amount", defaultValue: null, position: 2 },
        { id: id("c_orders_status"), tableId: id("t_orders"), name: "status", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: "'pending'", fakerProvider: null, position: 3 },
        { id: id("c_orders_created"), tableId: id("t_orders"), name: "created_at", dataType: "TIMESTAMP", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 4 },
      ],
    },
    {
      id: id("t_products"),
      schemaId: id("sch_ecom"),
      name: "products",
      displayName: "Products",
      color: "#f59e0b",
      positionX: 80,
      positionY: 360,
      columns: [
        { id: id("c_products_id"), tableId: id("t_products"), name: "id", dataType: "SERIAL", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0 },
        { id: id("c_products_sku"), tableId: id("t_products"), name: "sku", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: true, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 1 },
        { id: id("c_products_name"), tableId: id("t_products"), name: "name", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, fakerProvider: "commerce.productName", defaultValue: null, position: 2 },
        { id: id("c_products_price"), tableId: id("t_products"), name: "price", dataType: "DECIMAL", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, fakerProvider: "finance.amount", defaultValue: null, position: 3 },
        { id: id("c_products_stock"), tableId: id("t_products"), name: "stock", dataType: "INTEGER", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: "0", fakerProvider: null, position: 4 },
      ],
    },
    {
      id: id("t_order_items"),
      schemaId: id("sch_ecom"),
      name: "order_items",
      displayName: "Order Items",
      color: "#8b5cf6",
      positionX: 880,
      positionY: 220,
      columns: [
        { id: id("c_oi_id"), tableId: id("t_order_items"), name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0 },
        { id: id("c_oi_order"), tableId: id("t_order_items"), name: "order_id", dataType: "UUID", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: true, defaultValue: null, fakerProvider: null, position: 1 },
        { id: id("c_oi_product"), tableId: id("t_order_items"), name: "product_id", dataType: "INTEGER", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: true, defaultValue: null, fakerProvider: null, position: 2 },
        { id: id("c_oi_qty"), tableId: id("t_order_items"), name: "quantity", dataType: "INTEGER", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 3 },
      ],
    },
  ],
  relationships: [
    {
      // source = the FK-holding (child) side, target = the referenced (parent)
      // side — matches the real backend's DDL: ALTER TABLE <source> ADD
      // FOREIGN KEY (...) REFERENCES <target>(...).
      id: id("r_users_orders"),
      schemaId: id("sch_ecom"),
      sourceTableId: id("t_orders"),
      sourceColumnId: id("c_orders_user"),
      targetTableId: id("t_users"),
      targetColumnId: id("c_users_id"),
      relationshipType: "ONE_TO_MANY",
      minCardinality: 1,
      maxCardinality: 8,
      onDelete: "CASCADE",
    },
    {
      id: id("r_orders_items"),
      schemaId: id("sch_ecom"),
      sourceTableId: id("t_order_items"),
      sourceColumnId: id("c_oi_order"),
      targetTableId: id("t_orders"),
      targetColumnId: id("c_orders_id"),
      relationshipType: "ONE_TO_MANY",
      minCardinality: 1,
      maxCardinality: 5,
      onDelete: "CASCADE",
    },
    {
      id: id("r_products_items"),
      schemaId: id("sch_ecom"),
      sourceTableId: id("t_order_items"),
      sourceColumnId: id("c_oi_product"),
      targetTableId: id("t_products"),
      targetColumnId: id("c_products_id"),
      relationshipType: "ONE_TO_MANY",
      minCardinality: 0,
      maxCardinality: 50,
      onDelete: "RESTRICT",
    },
  ],
};

export const SAAS_SCHEMA: Schema = {
  id: id("sch_saas"),
  name: "saas_billing",
  description: "Multi-tenant SaaS schema with workspaces, members, and subscriptions.",
  version: 1,
  createdAt: "2026-04-15T11:00:00Z",
  updatedAt: "2026-04-29T12:11:00Z",
  tables: [
    {
      id: id("t_ws"), schemaId: id("sch_saas"), name: "workspaces", displayName: "Workspaces", color: "#06b6d4",
      positionX: 80, positionY: 80,
      columns: [
        { id: id("c_ws_id"), tableId: id("t_ws"), name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0 },
        { id: id("c_ws_name"), tableId: id("t_ws"), name: "name", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 1 },
      ],
    },
    {
      id: id("t_members"), schemaId: id("sch_saas"), name: "members", displayName: "Members", color: "#ec4899",
      positionX: 480, positionY: 80,
      columns: [
        { id: id("c_m_id"), tableId: id("t_members"), name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0 },
        { id: id("c_m_ws"), tableId: id("t_members"), name: "workspace_id", dataType: "UUID", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: true, defaultValue: null, fakerProvider: null, position: 1 },
        { id: id("c_m_email"), tableId: id("t_members"), name: "email", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 2 },
      ],
    },
  ],
  relationships: [
    {
      id: id("r_ws_m"), schemaId: id("sch_saas"),
      sourceTableId: id("t_members"), sourceColumnId: id("c_m_ws"),
      targetTableId: id("t_ws"), targetColumnId: id("c_ws_id"),
      relationshipType: "ONE_TO_MANY", minCardinality: 1, maxCardinality: 25, onDelete: "CASCADE",
    },
  ],
};

export const SCHEMAS: Schema[] = [ECOMMERCE_SCHEMA, SAAS_SCHEMA];

export const SCHEMA_SUMMARIES: SchemaSummary[] = SCHEMAS.map((s) => ({
  id: s.id,
  name: s.name,
  description: s.description,
  version: s.version,
  createdAt: s.createdAt,
  updatedAt: s.updatedAt,
  tableCount: s.tables.length,
  relationshipCount: s.relationships.length,
}));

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
    lastTestedAt: "2026-04-29T18:00:00Z",
    lastError: null,
    createdAt: "2026-04-01T09:00:00Z",
    updatedAt: "2026-04-29T18:00:00Z",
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
    lastTestedAt: "2026-04-30T09:12:00Z",
    lastError: "connection timeout after 30s",
    createdAt: "2026-04-10T14:00:00Z",
    updatedAt: "2026-04-30T09:12:00Z",
  },
];

export const RECENT_JOBS: GenerationJob[] = [
  {
    id: id("job_001"),
    schemaId: id("sch_ecom"),
    schemaName: "ecommerce_v1",
    status: "completed",
    config: {
      schemaId: id("sch_ecom"),
      tableRowCounts: { [id("t_users")]: 500, [id("t_orders")]: 2_000, [id("t_products")]: 200, [id("t_order_items")]: 4_000 },
      seed: 42,
      batchSize: 5_000,
      locale: "en_US",
      exportFormat: "SQL",
    },
    createdAt: "2026-04-29T14:02:00Z",
    startedAt: "2026-04-29T14:02:01Z",
    completedAt: "2026-04-29T14:02:03Z",
    rowsGenerated: 6_700,
    rowsEstimated: 6_700,
    exportInfo: {
      format: "SQL",
      fileName: "ecommerce_v1_seed_20260429.sql",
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
    schemaName: "saas_billing",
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
    createdAt: "2026-04-30T09:15:00Z",
    startedAt: "2026-04-30T09:15:01Z",
    completedAt: "2026-04-30T09:15:32Z",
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
