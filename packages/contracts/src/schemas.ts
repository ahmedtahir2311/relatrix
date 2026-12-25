import { z } from 'zod';
import {
  DATA_TYPES,
  HEX_COLOR,
  ON_DELETE_ACTIONS,
  RELATIONSHIP_TYPES,
  paginationQuerySchema,
  sqlIdentifier,
  type DataType,
  type OnDeleteAction,
  type RelationshipType,
} from './common';

const atLeastOneField = {
  error: 'At least one field must be provided',
} as const;

const descriptionSchema = z.string().max(500, 'Max 500 characters').nullish();

// ── Schemas (the user's database designs) ────────────────────────────────────

export const createSchemaSchema = z.object({
  name: sqlIdentifier('Schema name'),
  description: descriptionSchema,
});
export type CreateSchemaRequest = z.input<typeof createSchemaSchema>;
export type CreateSchemaDto = z.output<typeof createSchemaSchema>;

export const updateSchemaSchema = z
  .object({
    name: sqlIdentifier('Schema name').optional(),
    description: descriptionSchema,
  })
  .refine((d) => Object.values(d).some((v) => v !== undefined), atLeastOneField);
export type UpdateSchemaRequest = z.input<typeof updateSchemaSchema>;
export type UpdateSchemaDto = z.output<typeof updateSchemaSchema>;

export const querySchemasSchema = paginationQuerySchema.extend({
  search: z.string().max(100).optional(),
});
export type QuerySchemasRequest = z.input<typeof querySchemasSchema>;
export type QuerySchemasDto = z.output<typeof querySchemasSchema>;

// ── Tables ───────────────────────────────────────────────────────────────────

/** A column without the table it goes into. */
const newColumnSchema = z.object({
  name: sqlIdentifier('Column name'),
  dataType: z.enum(DATA_TYPES).default('TEXT'),
  isPrimaryKey: z.boolean().default(false),
  isNullable: z.boolean().default(true),
  isUnique: z.boolean().default(false),
  isForeignKey: z.boolean().default(false),
  defaultValue: z.string().max(500, 'Max 500 characters').nullish(),
  fakerProvider: z.string().max(100).nullish(),
  position: z.number().int().min(0).default(0),
});

export const createTableSchema = z.object({
  name: sqlIdentifier('Table name'),
  displayName: z.string().min(1).max(100).optional(),
  color: z.string().regex(HEX_COLOR, 'Use a hex colour like #6366f1').default('#6366f1'),
  positionX: z.number().default(0),
  positionY: z.number().default(0),
  /** Created with the table, so a copy of a table is one request. */
  columns: z.array(newColumnSchema).default([]),
});
export type CreateTableRequest = z.input<typeof createTableSchema>;
export type CreateTableDto = z.output<typeof createTableSchema>;

export const updateTableSchema = z.object({
  name: sqlIdentifier('Table name').optional(),
  displayName: z.string().min(1).max(100).optional(),
  color: z.string().regex(HEX_COLOR, 'Use a hex colour like #6366f1').optional(),
  positionX: z.number().optional(),
  positionY: z.number().optional(),
});
export type UpdateTableRequest = z.input<typeof updateTableSchema>;
export type UpdateTableDto = z.output<typeof updateTableSchema>;

// ── Columns ──────────────────────────────────────────────────────────────────

export const createColumnSchema = newColumnSchema.extend({
  tableId: z.uuid('Invalid table ID'),
});
export type CreateColumnRequest = z.input<typeof createColumnSchema>;
export type CreateColumnDto = z.output<typeof createColumnSchema>;

export const updateColumnSchema = z.object({
  name: sqlIdentifier('Column name').optional(),
  dataType: z.enum(DATA_TYPES).optional(),
  isPrimaryKey: z.boolean().optional(),
  isNullable: z.boolean().optional(),
  isUnique: z.boolean().optional(),
  isForeignKey: z.boolean().optional(),
  defaultValue: z.string().max(500, 'Max 500 characters').nullish(),
  fakerProvider: z.string().max(100).nullish(),
  position: z.number().int().min(0).optional(),
});
export type UpdateColumnRequest = z.input<typeof updateColumnSchema>;
export type UpdateColumnDto = z.output<typeof updateColumnSchema>;

// ── Relationships ────────────────────────────────────────────────────────────

export const createRelationshipSchema = z.object({
  sourceTableId: z.uuid('Invalid source table ID'),
  sourceColumnId: z.uuid('Invalid source column ID'),
  targetTableId: z.uuid('Invalid target table ID'),
  targetColumnId: z.uuid('Invalid target column ID'),
  relationshipType: z.enum(RELATIONSHIP_TYPES).default('ONE_TO_MANY'),
  minCardinality: z.number().int().min(0).default(0),
  maxCardinality: z.number().int().min(1).default(1),
  onDelete: z.enum(ON_DELETE_ACTIONS).default('NO_ACTION'),
});
export type CreateRelationshipRequest = z.input<typeof createRelationshipSchema>;
export type CreateRelationshipDto = z.output<typeof createRelationshipSchema>;

export const updateRelationshipSchema = z.object({
  sourceTableId: z.uuid().optional(),
  sourceColumnId: z.uuid().optional(),
  targetTableId: z.uuid().optional(),
  targetColumnId: z.uuid().optional(),
  relationshipType: z.enum(RELATIONSHIP_TYPES).optional(),
  minCardinality: z.number().int().min(0).optional(),
  maxCardinality: z.number().int().min(1).optional(),
  onDelete: z.enum(ON_DELETE_ACTIONS).optional(),
});
export type UpdateRelationshipRequest = z.input<typeof updateRelationshipSchema>;
export type UpdateRelationshipDto = z.output<typeof updateRelationshipSchema>;

// ── Whole-schema save (PUT /schemas/:id, used by auto-save) ──────────────────

export const replaceSchemaSchema = z.object({
  name: sqlIdentifier('Schema name'),
  description: descriptionSchema,
  tables: z.array(
    z.object({
      id: z.uuid(),
      name: sqlIdentifier('Table name'),
      displayName: z.string().min(1).max(100),
      color: z.string().regex(HEX_COLOR, 'Use a hex colour like #6366f1').default('#6366f1'),
      positionX: z.number().default(0),
      positionY: z.number().default(0),
      columns: z.array(
        z.object({
          id: z.uuid(),
          name: sqlIdentifier('Column name'),
          dataType: z.enum(DATA_TYPES).default('TEXT'),
          isPrimaryKey: z.boolean().default(false),
          isNullable: z.boolean().default(true),
          isUnique: z.boolean().default(false),
          isForeignKey: z.boolean().default(false),
          defaultValue: z.string().nullish(),
          fakerProvider: z.string().nullish(),
          position: z.number().int().default(0),
        }),
      ),
    }),
  ),
  relationships: z.array(
    z.object({
      id: z.uuid(),
      sourceTableId: z.uuid(),
      sourceColumnId: z.uuid(),
      targetTableId: z.uuid(),
      targetColumnId: z.uuid(),
      relationshipType: z.enum(RELATIONSHIP_TYPES).default('ONE_TO_MANY'),
      minCardinality: z.number().int().default(0),
      maxCardinality: z.number().int().default(1),
      onDelete: z.enum(ON_DELETE_ACTIONS).default('NO_ACTION'),
    }),
  ),
});
export type ReplaceSchemaRequest = z.input<typeof replaceSchemaSchema>;
export type ReplaceSchemaDto = z.output<typeof replaceSchemaSchema>;

// ── Responses ────────────────────────────────────────────────────────────────

export interface Column {
  id: string;
  tableId: string;
  name: string;
  dataType: DataType;
  isPrimaryKey: boolean;
  isNullable: boolean;
  isUnique: boolean;
  isForeignKey: boolean;
  defaultValue: string | null;
  fakerProvider: string | null;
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
  /** Ordered by position. */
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

/** A full schema. Every endpoint that changes a schema returns it. */
export interface Schema {
  id: string;
  name: string;
  description: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  tables: Table[];
  relationships: Relationship[];
}

/** An item of GET /schemas. */
export interface SchemaSummary {
  id: string;
  name: string;
  description: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  tableCount: number;
  relationshipCount: number;
}

export interface ValidationIssue {
  level: 'error' | 'warning';
  code: string;
  message: string;
  tableId?: string;
  columnId?: string;
  relationshipId?: string;
}

/** POST /schemas/:id/validate. `valid` is false when any issue is an error. */
export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}
