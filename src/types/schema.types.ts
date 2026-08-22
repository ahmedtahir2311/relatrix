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

export type RelationshipType = "ONE_TO_ONE" | "ONE_TO_MANY" | "MANY_TO_MANY";

export type OnDeleteAction = "CASCADE" | "SET_NULL" | "RESTRICT" | "NO_ACTION";

export interface Column {
  id: string;
  tableId: string;
  name: string;
  dataType: DataType;
  isPrimaryKey: boolean;
  isNullable: boolean;
  isUnique: boolean;
  isForeignKey: boolean;
  defaultValue?: string;
  fakerProvider?: string;
  position: number;
}

export interface Table {
  id: string;
  schemaId: string;
  name: string;
  displayName: string;
  color: string;
  positionX: number;
  positionY: number;
  columns: Column[];
}

export interface Relationship {
  id: string;
  schemaId: string;
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  relationshipType: RelationshipType;
  minCardinality: number;
  maxCardinality: number;
  onDelete: OnDeleteAction;
}

export interface Schema {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  tables: Table[];
  relationships: Relationship[];
}

export interface SchemaSummary {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  tableCount: number;
  relationshipCount: number;
}

export interface CreateSchemaRequest {
  name: string;
  description?: string;
}

export interface UpdateSchemaRequest {
  name?: string;
  description?: string;
}

export interface CreateTableRequest {
  name: string;
  displayName?: string;
  color?: string;
  positionX?: number;
  positionY?: number;
}

export interface UpdateTableRequest {
  id: string;
  name?: string;
  displayName?: string;
  color?: string;
  positionX?: number;
  positionY?: number;
}

export interface CreateColumnRequest {
  tableId: string;
  name: string;
  dataType: DataType;
  isPrimaryKey?: boolean;
  isNullable?: boolean;
  isUnique?: boolean;
  isForeignKey?: boolean;
  defaultValue?: string;
  fakerProvider?: string;
}

export interface UpdateColumnRequest extends Partial<CreateColumnRequest> {
  id: string;
}

export interface CreateRelationshipRequest {
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  relationshipType: RelationshipType;
  minCardinality: number;
  maxCardinality: number;
  onDelete?: OnDeleteAction;
}

export interface ValidationIssue {
  level: "error" | "warning";
  code: string;
  message: string;
  tableId?: string;
  columnId?: string;
  relationshipId?: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}
