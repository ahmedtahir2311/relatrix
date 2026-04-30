import { z } from "zod";

const SQL_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export const schemaNameSchema = z
  .string()
  .min(1, "Required")
  .max(64, "Max 64 chars")
  .regex(SQL_IDENTIFIER, "Use letters, digits, underscores; must not start with a digit");

export const createSchemaSchema = z.object({
  name: schemaNameSchema,
  description: z.string().max(280).optional(),
});

export const createTableSchema = z.object({
  name: schemaNameSchema,
  displayName: z.string().max(64).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export const createColumnSchema = z.object({
  name: schemaNameSchema,
  dataType: z.enum([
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
  ]),
  isPrimaryKey: z.boolean().optional(),
  isNullable: z.boolean().optional(),
  isUnique: z.boolean().optional(),
  defaultValue: z.string().max(255).optional(),
  fakerProvider: z.string().max(64).optional(),
});

export const createConnectionSchema = z.object({
  name: z.string().min(1).max(64),
  dialect: z.enum(["postgresql", "mysql"]),
  host: z.string().min(1),
  port: z.number().int().min(1).max(65535),
  database: z.string().min(1),
  username: z.string().min(1),
  password: z.string().min(0),
  ssl: z.boolean().optional(),
});

export const generationConfigSchema = z.object({
  schemaId: z.string(),
  primaryRowCount: z.number().int().min(1).max(1_000_000),
  seed: z.number().int(),
  batchSize: z.number().int().min(100).max(50_000),
  locale: z.string(),
  exportFormat: z.enum(["SQL", "CSV", "JSON", "DIRECT_SEED"]),
  connectionId: z.string().optional(),
});

export type CreateSchemaInput = z.infer<typeof createSchemaSchema>;
export type CreateTableInput = z.infer<typeof createTableSchema>;
export type CreateColumnInput = z.infer<typeof createColumnSchema>;
export type CreateConnectionInput = z.infer<typeof createConnectionSchema>;
export type GenerationConfigInput = z.infer<typeof generationConfigSchema>;
