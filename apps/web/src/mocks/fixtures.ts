import type { DbConnection } from "@/types/connection.types";
import type { GenerationJob } from "@/types/generation.types";
import type { Schema, SchemaSummary } from "@/types/schema.types";

export const ECOMMERCE_SCHEMA: Schema = {
  id: "sch_ecom",
  name: "ecommerce_v1",
  description: "Reference e-commerce schema with users, orders, products, and a join table.",
  version: 4,
  createdAt: "2026-04-01T09:00:00Z",
  updatedAt: "2026-04-28T15:23:00Z",
  tables: [
    {
      id: "t_users",
      schemaId: "sch_ecom",
      name: "users",
      displayName: "Users",
      color: "#6366f1",
      positionX: 80,
      positionY: 80,
      columns: [
        { id: "c_users_id", tableId: "t_users", name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, position: 0 },
        { id: "c_users_email", tableId: "t_users", name: "email", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: true, isForeignKey: false, fakerProvider: "internet.email", position: 1 },
        { id: "c_users_name", tableId: "t_users", name: "full_name", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, fakerProvider: "name.full", position: 2 },
        { id: "c_users_created", tableId: "t_users", name: "created_at", dataType: "TIMESTAMP", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: "now()", position: 3 },
      ],
    },
    {
      id: "t_orders",
      schemaId: "sch_ecom",
      name: "orders",
      displayName: "Orders",
      color: "#22c55e",
      positionX: 480,
      positionY: 60,
      columns: [
        { id: "c_orders_id", tableId: "t_orders", name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, position: 0 },
        { id: "c_orders_user", tableId: "t_orders", name: "user_id", dataType: "UUID", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: true, position: 1 },
        { id: "c_orders_total", tableId: "t_orders", name: "total_amount", dataType: "DECIMAL", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, fakerProvider: "finance.amount", position: 2 },
        { id: "c_orders_status", tableId: "t_orders", name: "status", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: "'pending'", position: 3 },
        { id: "c_orders_created", tableId: "t_orders", name: "created_at", dataType: "TIMESTAMP", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, position: 4 },
      ],
    },
    {
      id: "t_products",
      schemaId: "sch_ecom",
      name: "products",
      displayName: "Products",
      color: "#f59e0b",
      positionX: 80,
      positionY: 360,
      columns: [
        { id: "c_products_id", tableId: "t_products", name: "id", dataType: "SERIAL", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, position: 0 },
        { id: "c_products_sku", tableId: "t_products", name: "sku", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: true, isForeignKey: false, position: 1 },
        { id: "c_products_name", tableId: "t_products", name: "name", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, fakerProvider: "commerce.productName", position: 2 },
        { id: "c_products_price", tableId: "t_products", name: "price", dataType: "DECIMAL", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, fakerProvider: "finance.amount", position: 3 },
        { id: "c_products_stock", tableId: "t_products", name: "stock", dataType: "INTEGER", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: "0", position: 4 },
      ],
    },
    {
      id: "t_order_items",
      schemaId: "sch_ecom",
      name: "order_items",
      displayName: "Order Items",
      color: "#8b5cf6",
      positionX: 880,
      positionY: 220,
      columns: [
        { id: "c_oi_id", tableId: "t_order_items", name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, position: 0 },
        { id: "c_oi_order", tableId: "t_order_items", name: "order_id", dataType: "UUID", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: true, position: 1 },
        { id: "c_oi_product", tableId: "t_order_items", name: "product_id", dataType: "INTEGER", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: true, position: 2 },
        { id: "c_oi_qty", tableId: "t_order_items", name: "quantity", dataType: "INTEGER", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, position: 3 },
      ],
    },
  ],
  relationships: [
    {
      // source = the FK-holding (child) side, target = the referenced (parent)
      // side — matches the real backend's DDL: ALTER TABLE <source> ADD
      // FOREIGN KEY (...) REFERENCES <target>(...).
      id: "r_users_orders",
      schemaId: "sch_ecom",
      sourceTableId: "t_orders",
      sourceColumnId: "c_orders_user",
      targetTableId: "t_users",
      targetColumnId: "c_users_id",
      relationshipType: "ONE_TO_MANY",
      minCardinality: 1,
      maxCardinality: 8,
      onDelete: "CASCADE",
    },
    {
      id: "r_orders_items",
      schemaId: "sch_ecom",
      sourceTableId: "t_order_items",
      sourceColumnId: "c_oi_order",
      targetTableId: "t_orders",
      targetColumnId: "c_orders_id",
      relationshipType: "ONE_TO_MANY",
      minCardinality: 1,
      maxCardinality: 5,
      onDelete: "CASCADE",
    },
    {
      id: "r_products_items",
      schemaId: "sch_ecom",
      sourceTableId: "t_order_items",
      sourceColumnId: "c_oi_product",
      targetTableId: "t_products",
      targetColumnId: "c_products_id",
      relationshipType: "ONE_TO_MANY",
      minCardinality: 0,
      maxCardinality: 50,
      onDelete: "RESTRICT",
    },
  ],
};

export const SAAS_SCHEMA: Schema = {
  id: "sch_saas",
  name: "saas_billing",
  description: "Multi-tenant SaaS schema with workspaces, members, and subscriptions.",
  version: 1,
  createdAt: "2026-04-15T11:00:00Z",
  updatedAt: "2026-04-29T12:11:00Z",
  tables: [
    {
      id: "t_ws", schemaId: "sch_saas", name: "workspaces", displayName: "Workspaces", color: "#06b6d4",
      positionX: 80, positionY: 80,
      columns: [
        { id: "c_ws_id", tableId: "t_ws", name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, position: 0 },
        { id: "c_ws_name", tableId: "t_ws", name: "name", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, position: 1 },
      ],
    },
    {
      id: "t_members", schemaId: "sch_saas", name: "members", displayName: "Members", color: "#ec4899",
      positionX: 480, positionY: 80,
      columns: [
        { id: "c_m_id", tableId: "t_members", name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, position: 0 },
        { id: "c_m_ws", tableId: "t_members", name: "workspace_id", dataType: "UUID", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: true, position: 1 },
        { id: "c_m_email", tableId: "t_members", name: "email", dataType: "VARCHAR", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, position: 2 },
      ],
    },
  ],
  relationships: [
    {
      id: "r_ws_m", schemaId: "sch_saas",
      sourceTableId: "t_members", sourceColumnId: "c_m_ws",
      targetTableId: "t_ws", targetColumnId: "c_ws_id",
      relationshipType: "ONE_TO_MANY", minCardinality: 1, maxCardinality: 25, onDelete: "CASCADE",
    },
  ],
};

export const SCHEMAS: Schema[] = [ECOMMERCE_SCHEMA, SAAS_SCHEMA];

export const SCHEMA_SUMMARIES: SchemaSummary[] = SCHEMAS.map((s) => ({
  id: s.id,
  name: s.name,
  description: s.description,
  createdAt: s.createdAt,
  updatedAt: s.updatedAt,
  tableCount: s.tables.length,
  relationshipCount: s.relationships.length,
}));

export const CONNECTIONS: DbConnection[] = [
  {
    id: "conn_local",
    name: "Local Postgres",
    dialect: "postgresql",
    host: "localhost",
    port: 5432,
    database: "relatrix_dev",
    username: "postgres",
    ssl: false,
    status: "ok",
    lastTestedAt: "2026-04-29T18:00:00Z",
    createdAt: "2026-04-01T09:00:00Z",
  },
  {
    id: "conn_staging",
    name: "Staging Replica",
    dialect: "postgresql",
    host: "staging-db.internal",
    port: 5432,
    database: "relatrix_staging",
    username: "relatrix_rw",
    ssl: true,
    status: "failed",
    lastTestedAt: "2026-04-30T09:12:00Z",
    lastError: "connection timeout after 30s",
    createdAt: "2026-04-10T14:00:00Z",
  },
];

export const RECENT_JOBS: GenerationJob[] = [
  {
    id: "job_001",
    schemaId: "sch_ecom",
    schemaName: "ecommerce_v1",
    status: "completed",
    config: {
      schemaId: "sch_ecom",
      tableRowCounts: {},
      seed: 42,
      batchSize: 5_000,
      locale: "en_US",
      exportFormat: "SQL",
    },
    createdAt: "2026-04-29T14:02:00Z",
    startedAt: "2026-04-29T14:02:01Z",
    completedAt: "2026-04-29T14:04:18Z",
    rowsGenerated: 624_000,
    rowsEstimated: 624_000,
    exportInfo: {
      format: "SQL",
      fileName: "ecommerce_v1_seed_20260429.sql",
      sizeBytes: 184 * 1024 * 1024,
    },
  },
  {
    id: "job_002",
    schemaId: "sch_saas",
    schemaName: "saas_billing",
    status: "failed",
    config: {
      schemaId: "sch_saas",
      tableRowCounts: {},
      seed: 7,
      batchSize: 5_000,
      locale: "en_US",
      exportFormat: "DIRECT_SEED",
      connectionId: "conn_staging",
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
  },
];
