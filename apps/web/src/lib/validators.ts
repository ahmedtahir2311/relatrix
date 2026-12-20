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

export const createConnectionSchema = z.object({
  name: z.string().min(1, "Connection name is required").max(64, "Max 64 characters"),
  dialect: z.enum(["postgresql", "mysql"]),
  host: z.string().min(1, "Host is required"),
  port: z
    .number({ error: "Port must be a number" })
    .int("Port must be a whole number")
    .min(1, "Port must be between 1 and 65535")
    .max(65535, "Port must be between 1 and 65535"),
  database: z.string().min(1, "Database name is required"),
  username: z.string().min(1, "Username is required"),
  password: z.string(),
  ssl: z.boolean().optional(),
});

export type CreateSchemaInput = z.infer<typeof createSchemaSchema>;
export type CreateConnectionInput = z.infer<typeof createConnectionSchema>;
