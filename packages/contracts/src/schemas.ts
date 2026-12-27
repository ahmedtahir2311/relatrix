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
import { SCHEMA_TEMPLATES, type SchemaTemplate } from './templates';

/** Room for a list of the user's own values: list:paid,shipped,delivered */
export const MAX_PROVIDER_LENGTH = 500;

const atLeastOneField = {
  error: 'At least one field must be provided',
} as const;

const descriptionSchema = z.string().max(500, 'Max 500 characters').nullish();

/** The tables of a schema and how they connect. */
const designSchema = z.object({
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
export type DesignRequest = z.input<typeof designSchema>;

// ── Schemas (the user's database designs) ────────────────────────────────────

export const createSchemaSchema = z.object({
  name: sqlIdentifier('Schema name'),
  description: descriptionSchema,
  /** Start from a ready-made design instead of an empty one. */
  template: z.enum(Object.keys(SCHEMA_TEMPLATES) as SchemaTemplate[]).optional(),
  /** Or from these tables, such as a draft from POST /assistant/draft. */
  design: designSchema.optional(),
}).refine((d) => !(d.template && d.design), { error: 'Start from a template or a design, not both' });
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
  fakerProvider: z.string().max(MAX_PROVIDER_LENGTH).nullish(),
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
  fakerProvider: z.string().max(MAX_PROVIDER_LENGTH).nullish(),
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

export const replaceSchemaSchema = designSchema.extend({
  name: sqlIdentifier('Schema name'),
  description: descriptionSchema,
});
export type ReplaceSchemaRequest = z.input<typeof replaceSchemaSchema>;
export type ReplaceSchemaDto = z.output<typeof replaceSchemaSchema>;

// ── Import and versions ──────────────────────────────────────────────────────

/** Body of POST /schemas/import: a new schema from the tables of a saved connection. */
export const importSchemaSchema = z.object({
  connectionId: z.uuid('Select a connection'),
  name: sqlIdentifier('Schema name'),
});
export type ImportSchemaRequest = z.input<typeof importSchemaSchema>;
export type ImportSchemaDto = z.output<typeof importSchemaSchema>;

/** Body of POST /schemas/:id/versions. */
export const saveVersionSchema = z.object({
  label: z.string().trim().min(1, 'Give the version a name').max(100, 'Max 100 characters'),
});
export type SaveVersionRequest = z.input<typeof saveVersionSchema>;
export type SaveVersionDto = z.output<typeof saveVersionSchema>;

/** Versions a schema keeps; the oldest go first. */
export const MAX_VERSIONS = 50;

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

export interface ImportSchemaResult {
  schema: Schema;
  /** What the database has that a design can't hold, in words. */
  notes: string[];
}

/**
 * Why a version was kept. saved: the user asked. imported and applied: the
 * design matched a database then. restored: what was there before going back.
 */
export const VERSION_REASONS = ['saved', 'imported', 'applied', 'restored'] as const;
export type VersionReason = (typeof VERSION_REASONS)[number];

/** An item of GET /schemas/:id/versions, newest first. */
export interface SchemaVersion {
  id: string;
  /** The schema's version number when this was kept. */
  version: number;
  reason: VersionReason;
  label: string;
  tableCount: number;
  createdAt: string;
}
