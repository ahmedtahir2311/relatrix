export type DataType =
  | "VARCHAR"
  | "TEXT"
  | "INTEGER"
  | "BIGINT"
  | "DECIMAL"
  | "BOOLEAN"
  | "TIMESTAMP"
  | "DATE"
  | "UUID"
  | "SERIAL"
  | "JSON";

export const DATA_TYPES: DataType[] = [
  "VARCHAR",
  "TEXT",
  "INTEGER",
  "BIGINT",
  "DECIMAL",
  "BOOLEAN",
  "TIMESTAMP",
  "DATE",
  "UUID",
  "SERIAL",
  "JSON",
];

export interface Column {
  id: string;
  name: string;
  type: DataType;
  primaryKey: boolean;
  nullable: boolean;
  unique: boolean;
  defaultValue?: string;
}

export interface TableModel {
  id: string;
  name: string;
  columns: Column[];
  position: { x: number; y: number };
  rowCount?: number;
}

export type RelationshipType = "1:1" | "1:N" | "M:N";

export interface Relationship {
  id: string;
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  type: RelationshipType;
  minChildren: number;
  maxChildren: number;
}

export interface GenerationConfig {
  primaryRowCount: number;
  seed: number;
  batchSize: number;
  locale: string;
  dbHost: string;
  dbPort: number;
  dbName: string;
  dbUser: string;
}

export type ExportFormat = "sql" | "csv" | "json" | "direct";

export interface ProgressLogEntry {
  timestamp: number;
  level: "info" | "warn" | "error";
  message: string;
}

export interface GenerationProgress {
  status: "idle" | "running" | "complete" | "error";
  currentTable?: string;
  totalRows: number;
  completedRows: number;
  startTime?: number;
  etaSeconds?: number;
  log: ProgressLogEntry[];
  perTable: Record<string, { completed: number; total: number }>;
}
