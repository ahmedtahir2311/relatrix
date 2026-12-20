export type MigrationFormat = "SQL_FILE" | "DIRECT_APPLY";

export type MigrationMode =
  | "safe"     // CREATE TABLE IF NOT EXISTS
  | "replace"; // DROP TABLE IF EXISTS + CREATE TABLE

export interface MigrationConfig {
  schemaId: string;
  format: MigrationFormat;
  mode: MigrationMode;
  connectionId?: string;
}

export interface MigrationTablePreview {
  tableId: string;
  tableName: string;
  sql: string;
}

export interface MigrationPreview {
  tables: MigrationTablePreview[];
  totalStatements: number;
  fullSql: string;
}

export type MigrationStatus = "pending" | "running" | "completed" | "failed";

export interface MigrationJob {
  id: string;
  schemaId: string;
  schemaName: string;
  status: MigrationStatus;
  config: MigrationConfig;
  createdAt: string;
  completedAt?: string;
  tablesApplied: number;
  errorInfo?: { message: string; tableName?: string };
  exportInfo?: { downloadUrl: string; fileName: string; fileSizeBytes: number };
}
