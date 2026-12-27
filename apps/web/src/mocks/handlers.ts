"use client";

import { http, HttpResponse } from "msw";
import { z, type ZodType } from "zod";
import { validateSchema } from "@/features/schemas";
import { getMockDb, type MockVersion } from "./db";
import { assistantHandlers } from "./assistant";
import { accessHandlers } from "./access";
import { compareDesigns } from "./compare";
import { integrationHandlers } from "./integrations";
import { labHandlers, makeReport, recipeHandlers } from "./lab";
import {
  buildTemplate,
  compareSchemaSchema,
  createColumnSchema,
  createConnectionSchema,
  createMigrationJobSchema,
  createRelationshipSchema,
  createSchemaSchema,
  createTableSchema,
  importSchemaSchema,
  previewMigrationSchema,
  probeConnectionSchema,
  replaceSchemaSchema,
  saveVersionSchema,
  startGenerationSchema,
  MAX_ROWS_PER_JOB,
  updateDatabaseSchema,
  type AuthSession,
  type ChangePasswordRequest,
  type ForgotPasswordRequest,
  type GenerationEstimate,
  type GenerationJob,
  type MigrationJob,
  type MigrationPreview,
  type MigrationTablePreview,
  type ResetPasswordRequest,
  type Schema,
  type SchemaComparison,
  type DesignRequest,
  type SchemaVersion,
  type SignInRequest,
  type SignUpRequest,
  type QueryResult,
  TestConnectionResult,
  type UpdateProfileRequest,
} from "@relatrix/contracts";

const USERS_SAMPLE = ["Ada Lovelace", "Grace Hopper", "Alan Turing"];

const ok = <T,>(data: T, message = "OK"): Response =>
  HttpResponse.json({ success: true, message, data });

const okPaginated = <T,>(data: T[], total = data.length): Response =>
  HttpResponse.json({
    success: true,
    message: "OK",
    data,
    meta: { total, offset: 0, limit: data.length },
  });

const fail = (code: string, message: string, status = 400): Response =>
  HttpResponse.json(
    { success: false, error: { code, message, details: { status } } },
    { status },
  );

/**
 * Validate a body with the schema the real API uses, so the mock applies the
 * same defaults and rejects the same input. Returns a 400 Response on failure.
 */
async function parseBody<T extends ZodType>(request: Request, schema: T): Promise<z.output<T> | Response> {
  const result = schema.safeParse(await request.json());
  if (result.success) return result.data;
  return HttpResponse.json(
    {
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: z.flattenError(result.error).fieldErrors,
      },
    },
    { status: 400 },
  );
}

function findSchema(id: string): Schema | undefined {
  return getMockDb().schemas.find((s) => s.id === id);
}

function persistSchemaPatch(schemaId: string, patch: Partial<Schema>): Schema {
  const db = getMockDb();
  const idx = db.schemas.findIndex((s) => s.id === schemaId);
  if (idx === -1) throw new Error("not found");
  db.schemas[idx] = { ...db.schemas[idx], ...patch, updatedAt: new Date().toISOString() };
  return db.schemas[idx];
}

function fill(schema: Schema, design: DesignRequest): void {
  // The same defaults the API adds when it saves one
  const { tables, relationships } = replaceSchemaSchema.parse({ name: schema.name, ...design });
  schema.tables = tables.map((t) => ({
    ...t,
    schemaId: schema.id,
    columns: t.columns.map((c) => ({ ...c, tableId: t.id, defaultValue: c.defaultValue ?? null, fakerProvider: c.fakerProvider ?? null })),
  }));
  schema.relationships = relationships.map((r) => ({ ...r, schemaId: schema.id }));
}

function keepVersion(schema: Schema, extra: Pick<MockVersion, "reason" | "label" | "connectionId">): MockVersion {
  const version: MockVersion = {
    id: crypto.randomUUID(), schemaId: schema.id, version: schema.version, tableCount: schema.tables.length,
    createdAt: new Date().toISOString(), design: structuredClone(schema), ...extra,
  };
  getMockDb().versions.unshift(version);
  return version;
}

function toVersion({ id, version, reason, label, tableCount, createdAt }: MockVersion): SchemaVersion {
  return { id, version, reason, label, tableCount, createdAt };
}

/** The mock's databases hold what was last applied or imported, and nothing before that. */
function compareWithConnection(schema: Schema, connectionId: string): Response | undefined {
  const db = getMockDb();
  const connection = db.connections.find((c) => c.id === connectionId);
  if (!connection) return undefined;
  const last = db.versions.find((v) => v.schemaId === schema.id && v.connectionId === connectionId);
  return ok(compareDesigns(last?.design, schema, connection.dialect));
}

// Passwords aren't part of the public DbConnection shape (mirrors the real
// backend, which never returns them on list/create), so the mock keeps them
// in a side map keyed by connection id for the credentials-reveal endpoint.
const CONNECTION_PASSWORDS = new Map<string, string>();

const DUMMY_USERS = [
  {
    id: "user_001",
    email: "demo@relatrix.dev",
    password: "demo1234",
    name: "Demo User",
    avatarUrl: null as string | null,
    createdAt: "2026-01-15T10:00:00Z",
  },
];

function makeSession(user: (typeof DUMMY_USERS)[number]): AuthSession {
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
      updatedAt: user.createdAt,
    },
    token: `mock_${user.id}_${Date.now()}`,
    refreshToken: `mock_refresh_${user.id}_${Date.now()}`,
    expiresAt: expires,
  };
}

/** The user ID in a mock token: `<kind>_<user ID>_<time>`. The ID may contain "_" itself. */
function userIdOf(token: string): string {
  return token.replace(/^(mock_refresh|mock|reset)_/, "").replace(/_\d+$/, "");
}

export const handlers = [
  // ── Auth ──────────────────────────────────────────────────
  http.post("/api/auth/sign-in", async ({ request }) => {
    const body = (await request.json()) as SignInRequest;
    const found = DUMMY_USERS.find((u) => u.email.toLowerCase() === body.email.toLowerCase());
    if (!found) return fail("INVALID_CREDENTIALS", "No account with that email", 401);
    if (found.password !== body.password) {
      return fail("INVALID_CREDENTIALS", "Incorrect password", 401);
    }
    return ok(makeSession(found), "Signed in");
  }),

  http.post("/api/auth/sign-up", async ({ request }) => {
    const body = (await request.json()) as SignUpRequest;
    if (DUMMY_USERS.some((u) => u.email.toLowerCase() === body.email.toLowerCase())) {
      return fail("EMAIL_TAKEN", "An account with that email already exists", 409);
    }
    const newUser = {
      id: crypto.randomUUID(),
      email: body.email,
      password: body.password,
      name: body.name,
      avatarUrl: null as string | null,
      createdAt: new Date().toISOString(),
    };
    DUMMY_USERS.push(newUser);
    return ok(makeSession(newUser), "Account created");
  }),

  http.post("/api/auth/refresh", async ({ request }) => {
    const body = (await request.json()) as { refreshToken?: string };
    const token = body.refreshToken ?? "";
    if (!token.startsWith("mock_refresh_")) {
      return fail("INVALID_TOKEN", "Refresh token is invalid or expired", 401);
    }
    const userId = userIdOf(token);
    const found = DUMMY_USERS.find((u) => u.id === userId);
    if (!found) return fail("INVALID_TOKEN", "Refresh token is invalid or expired", 401);
    return ok(makeSession(found), "Session refreshed");
  }),

  http.post("/api/auth/sign-out", () => ok({ ok: true })),

  http.get("/api/auth/me", ({ request }) => {
    const auth = request.headers.get("authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return fail("UNAUTHENTICATED", "No session", 401);
    const token = auth.slice(7);
    const userId = userIdOf(token);
    const found = DUMMY_USERS.find((u) => u.id === userId);
    if (!found) return fail("UNAUTHENTICATED", "Session not found", 401);
    return ok({
      id: found.id,
      email: found.email,
      name: found.name,
      avatarUrl: found.avatarUrl,
      createdAt: found.createdAt,
      updatedAt: found.createdAt,
    });
  }),

  http.patch("/api/auth/me", async ({ request }) => {
    const auth = request.headers.get("authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return fail("UNAUTHENTICATED", "No session", 401);
    const token = auth.slice(7);
    const userId = userIdOf(token);
    const found = DUMMY_USERS.find((u) => u.id === userId);
    if (!found) return fail("UNAUTHENTICATED", "Session not found", 401);
    const body = (await request.json()) as UpdateProfileRequest;
    if (body.email && body.email.toLowerCase() !== found.email.toLowerCase()) {
      if (DUMMY_USERS.some((u) => u.id !== found.id && u.email.toLowerCase() === body.email!.toLowerCase())) {
        return fail("EMAIL_TAKEN", "An account with that email already exists", 409);
      }
      found.email = body.email;
    }
    if (body.name) found.name = body.name;
    if (body.avatarUrl !== undefined) found.avatarUrl = body.avatarUrl;
    return ok({
      id: found.id,
      email: found.email,
      name: found.name,
      avatarUrl: found.avatarUrl,
      createdAt: found.createdAt,
      updatedAt: found.createdAt,
    });
  }),

  http.post("/api/auth/change-password", async ({ request }) => {
    const auth = request.headers.get("authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return fail("UNAUTHENTICATED", "No session", 401);
    const token = auth.slice(7);
    const userId = userIdOf(token);
    const found = DUMMY_USERS.find((u) => u.id === userId);
    if (!found) return fail("UNAUTHENTICATED", "Session not found", 401);
    const body = (await request.json()) as ChangePasswordRequest;
    if (body.currentPassword !== found.password) {
      return fail("INVALID_CREDENTIALS", "Current password is incorrect", 401);
    }
    if (body.newPassword.length < 8) {
      return fail("VALIDATION_ERROR", "New password must be at least 8 characters", 400);
    }
    found.password = body.newPassword;
    // Like the API: other sessions end, this tab gets a new one
    return ok(makeSession(found));
  }),

  http.post("/api/auth/forgot-password", async ({ request }) => {
    const body = (await request.json()) as ForgotPasswordRequest;
    const found = DUMMY_USERS.find((u) => u.email.toLowerCase() === body.email.toLowerCase());
    // Same answer either way, so the response doesn't reveal which emails
    // are registered. There is no email in mock mode: the link goes to the
    // browser console instead.
    if (found) {
      console.info(`[mock] Reset link for ${body.email}: /reset-password?token=reset_${found.id}_${Date.now()}`);
    }
    return ok({ message: "If an account exists for this email, a reset link has been sent" });
  }),

  http.post("/api/auth/reset-password", async ({ request }) => {
    const body = (await request.json()) as ResetPasswordRequest;
    if (!body.token.startsWith("reset_")) {
      return fail("INVALID_TOKEN", "Reset link is invalid or expired", 400);
    }
    const userId = userIdOf(body.token);
    if (userId === "unknown") {
      return fail("INVALID_TOKEN", "Reset link is invalid or expired", 400);
    }
    const found = DUMMY_USERS.find((u) => u.id === userId);
    if (!found) return fail("INVALID_TOKEN", "Reset link is invalid or expired", 400);
    if (body.newPassword.length < 8) {
      return fail("VALIDATION_ERROR", "Password must be at least 8 characters", 400);
    }
    found.password = body.newPassword;
    return ok({ ok: true } as const);
  }),

  // ── Schemas ────────────────────────────────────────────────
  http.get("/api/schemas", ({ request }) => {
    const url = new URL(request.url);
    const search = url.searchParams.get("search")?.toLowerCase() ?? "";
    const list = getMockDb().schemas
      .filter((s) => !search || s.name.toLowerCase().includes(search))
      .map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        tableCount: s.tables.length,
        relationshipCount: s.relationships.length,
      }));
    return okPaginated(list);
  }),

  http.get("/api/schemas/:id", ({ params }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    return ok(schema);
  }),

  http.post("/api/schemas", async ({ request }) => {
    const body = await parseBody(request, createSchemaSchema);
    if (body instanceof Response) return body;
    const now = new Date().toISOString();
    const schema: Schema = {
      id: crypto.randomUUID(),
      name: body.name,
      description: body.description ?? null,
      version: 1,
      createdAt: now,
      updatedAt: now,
      tables: [],
      relationships: [],
    };
    const design = body.template ? buildTemplate(body.template) : body.design;
    if (design) fill(schema, design);
    getMockDb().schemas.push(schema);
    return ok(schema, "Schema created");
  }),

  http.post("/api/schemas/import", async ({ request }) => {
    const body = await parseBody(request, importSchemaSchema);
    if (body instanceof Response) return body;
    const connection = getMockDb().connections.find((c) => c.id === body.connectionId);
    if (!connection) return fail("NOT_FOUND", "Connection not found", 404);
    const now = new Date().toISOString();
    // The mock has no database to read, so every one holds a shop
    const schema: Schema = { id: crypto.randomUUID(), name: body.name, description: null, version: 2, createdAt: now, updatedAt: now, tables: [], relationships: [] };
    fill(schema, buildTemplate("shop"));
    getMockDb().schemas.push(schema);
    keepVersion(schema, { reason: "imported", label: `Imported from ${connection.name}`, connectionId: connection.id });
    return ok({ schema, notes: ["products: sku (character varying(20)) is shorter than VARCHAR in a design, so generated text may not fit."] });
  }),

  http.get("/api/schemas/:id/versions", ({ params }) => {
    if (!findSchema(params.id as string)) return fail("NOT_FOUND", "Schema not found", 404);
    return ok(getMockDb().versions.filter((v) => v.schemaId === params.id).map(toVersion));
  }),

  http.post("/api/schemas/:id/versions", async ({ params, request }) => {
    const body = await parseBody(request, saveVersionSchema);
    if (body instanceof Response) return body;
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    return ok(toVersion(keepVersion(schema, { reason: "saved", label: body.label })));
  }),

  http.post("/api/schemas/:id/versions/:versionId/restore", ({ params }) => {
    const schema = findSchema(params.id as string);
    const version = getMockDb().versions.find((v) => v.id === params.versionId && v.schemaId === params.id);
    if (!schema || !version) return fail("NOT_FOUND", "Version not found", 404);
    keepVersion(schema, { reason: "restored", label: `Before going back to ${version.label}` });
    const { name, description, tables, relationships } = structuredClone(version.design);
    return ok(persistSchemaPatch(schema.id, { name, description, tables, relationships, version: schema.version + 1 }));
  }),

  http.patch("/api/schemas/:id", async ({ params, request }) => {
    const patch = (await request.json()) as Partial<Schema>;
    try {
      return ok(persistSchemaPatch(params.id as string, patch));
    } catch {
      return fail("NOT_FOUND", "Schema not found", 404);
    }
  }),

  http.put("/api/schemas/:id", async ({ params, request }) => {
    const replacement = (await request.json()) as Schema;
    const db = getMockDb();
    const idx = db.schemas.findIndex((s) => s.id === params.id);
    if (idx === -1) return fail("NOT_FOUND", "Schema not found", 404);
    db.schemas[idx] = {
      ...replacement,
      id: params.id as string,
      updatedAt: new Date().toISOString(),
      version: (db.schemas[idx].version ?? 1) + 1,
    };
    return ok(db.schemas[idx]);
  }),

  http.delete("/api/schemas/:id", ({ params }) => {
    const db = getMockDb();
    const id = params.id as string;
    db.schemas = db.schemas.filter((s) => s.id !== id);
    return ok({ id });
  }),

  http.get("/api/schemas/:id/code", ({ params, request }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const format = new URL(request.url).searchParams.get("format") ?? "code";
    const tables = schema.tables.map((t) => `// ${t.name}: ${t.columns.map((c) => c.name).join(", ")}`);
    return ok([{ name: `sample-${format}.txt`, content: `// Sample data. The API writes the real ${format} files.\n${tables.join("\n")}\n` }]);
  }),

  http.post("/api/schemas/:id/validate", ({ params }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    return ok(validateSchema(schema));
  }),

  // ── Tables ─────────────────────────────────────────────────
  http.post("/api/schemas/:id/tables", async ({ params, request }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const body = await parseBody(request, createTableSchema);
    if (body instanceof Response) return body;
    const tableId = crypto.randomUUID();
    schema.tables.push({
      id: tableId,
      schemaId: schema.id,
      name: body.name,
      displayName: body.displayName ?? body.name,
      color: body.color ?? "#6366f1",
      positionX: body.positionX ?? 200 + Math.random() * 100,
      positionY: body.positionY ?? 200 + Math.random() * 100,
      columns: body.columns.map((c) => ({
        ...c,
        id: crypto.randomUUID(),
        tableId,
        defaultValue: c.defaultValue ?? null,
        fakerProvider: c.fakerProvider ?? null,
      })),
    });
    schema.updatedAt = new Date().toISOString();
    return ok(schema);
  }),

  http.patch("/api/schemas/:id/tables/:tableId", async ({ params, request }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const patch = (await request.json()) as { id: string; [k: string]: unknown };
    schema.tables = schema.tables.map((t) =>
      t.id === params.tableId ? { ...t, ...patch } : t,
    );
    schema.updatedAt = new Date().toISOString();
    return ok(schema);
  }),

  http.delete("/api/schemas/:id/tables/:tableId", ({ params }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    schema.tables = schema.tables.filter((t) => t.id !== params.tableId);
    schema.relationships = schema.relationships.filter(
      (r) => r.sourceTableId !== params.tableId && r.targetTableId !== params.tableId,
    );
    schema.updatedAt = new Date().toISOString();
    return ok(schema);
  }),

  // ── Columns ────────────────────────────────────────────────
  http.post("/api/schemas/:id/columns", async ({ params, request }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const body = await parseBody(request, createColumnSchema);
    if (body instanceof Response) return body;
    const table = schema.tables.find((t) => t.id === body.tableId);
    if (!table) return fail("NOT_FOUND", "Table not found", 404);
    table.columns.push({
      id: crypto.randomUUID(),
      tableId: table.id,
      name: body.name,
      dataType: body.dataType,
      isPrimaryKey: body.isPrimaryKey ?? false,
      isNullable: body.isNullable ?? true,
      isUnique: body.isUnique ?? false,
      isForeignKey: false,
      defaultValue: body.defaultValue ?? null,
      fakerProvider: body.fakerProvider ?? null,
      position: table.columns.length,
    });
    schema.updatedAt = new Date().toISOString();
    return ok(schema);
  }),

  http.patch("/api/schemas/:id/columns/:columnId", async ({ params, request }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const patch = (await request.json()) as Record<string, unknown>;
    schema.tables.forEach((t) => {
      t.columns = t.columns.map((c) =>
        c.id === params.columnId ? { ...c, ...patch } : c,
      );
    });
    schema.updatedAt = new Date().toISOString();
    return ok(schema);
  }),

  http.delete("/api/schemas/:id/columns/:columnId", ({ params }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    schema.tables.forEach((t) => {
      t.columns = t.columns.filter((c) => c.id !== params.columnId);
    });
    schema.relationships = schema.relationships.filter(
      (r) => r.sourceColumnId !== params.columnId && r.targetColumnId !== params.columnId,
    );
    schema.updatedAt = new Date().toISOString();
    return ok(schema);
  }),

  // ── Relationships ─────────────────────────────────────────
  http.post("/api/schemas/:id/relationships", async ({ params, request }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const body = await parseBody(request, createRelationshipSchema);
    if (body instanceof Response) return body;

    if (body.relationshipType === "MANY_TO_MANY") {
      const sourceTable = schema.tables.find((t) => t.id === body.sourceTableId);
      const targetTable = schema.tables.find((t) => t.id === body.targetTableId);
      if (!sourceTable || !targetTable) {
        return fail("NOT_FOUND", "Source or target table missing", 404);
      }
      const joinTableId = crypto.randomUUID();
      const sourceFkId = crypto.randomUUID();
      const targetFkId = crypto.randomUUID();
      const sourcePk = sourceTable.columns.find((c) => c.isPrimaryKey);
      const targetPk = targetTable.columns.find((c) => c.isPrimaryKey);
      const joinTable = {
        id: joinTableId,
        schemaId: schema.id,
        name: `${sourceTable.name}_${targetTable.name}`,
        displayName: `${sourceTable.displayName} ↔ ${targetTable.displayName}`,
        color: "#8b5cf6",
        positionX: (sourceTable.positionX + targetTable.positionX) / 2,
        positionY: (sourceTable.positionY + targetTable.positionY) / 2 + 200,
        columns: [
          {
            id: sourceFkId,
            tableId: joinTableId,
            name: `${sourceTable.name}_id`,
            dataType: sourcePk?.dataType ?? "UUID",
            isPrimaryKey: true,
            isNullable: false,
            isUnique: false,
            isForeignKey: true,
            defaultValue: null,
            fakerProvider: null,
            position: 0,
          },
          {
            id: targetFkId,
            tableId: joinTableId,
            name: `${targetTable.name}_id`,
            dataType: targetPk?.dataType ?? "UUID",
            isPrimaryKey: true,
            isNullable: false,
            isUnique: false,
            isForeignKey: true,
            defaultValue: null,
            fakerProvider: null,
            position: 1,
          },
        ],
      };
      schema.tables.push(joinTable);
      // source = the FK-holding (child) side, so both synthesized edges
      // point FROM the join table's FK columns TO each original table's PK
      // — matching the create handler above and the real backend's DDL.
      schema.relationships.push({
        id: crypto.randomUUID(),
        schemaId: schema.id,
        sourceTableId: joinTableId,
        sourceColumnId: sourceFkId,
        targetTableId: sourceTable.id,
        targetColumnId: sourcePk?.id ?? body.sourceColumnId,
        relationshipType: "ONE_TO_MANY",
        minCardinality: body.minCardinality,
        maxCardinality: body.maxCardinality,
        onDelete: body.onDelete ?? "CASCADE",
      });
      schema.relationships.push({
        id: crypto.randomUUID(),
        schemaId: schema.id,
        sourceTableId: joinTableId,
        sourceColumnId: targetFkId,
        targetTableId: targetTable.id,
        targetColumnId: targetPk?.id ?? body.targetColumnId,
        relationshipType: "ONE_TO_MANY",
        minCardinality: body.minCardinality,
        maxCardinality: body.maxCardinality,
        onDelete: body.onDelete ?? "CASCADE",
      });
      schema.updatedAt = new Date().toISOString();
      return ok(schema);
    }

    schema.relationships.push({
      id: crypto.randomUUID(),
      schemaId: schema.id,
      ...body,
      onDelete: body.onDelete ?? "CASCADE",
    });
    // source = the FK-holding (child) side — matches the real backend's DDL
    // (ALTER TABLE <source> ADD FOREIGN KEY REFERENCES <target>) and this
    // mock's own migration-preview generator below.
    const sourceTable = schema.tables.find((t) => t.id === body.sourceTableId);
    sourceTable?.columns.forEach((c) => {
      if (c.id === body.sourceColumnId) c.isForeignKey = true;
    });
    schema.updatedAt = new Date().toISOString();
    return ok(schema);
  }),

  http.patch("/api/schemas/:id/relationships/:rid", async ({ params, request }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const patch = (await request.json()) as Record<string, unknown>;
    schema.relationships = schema.relationships.map((r) =>
      r.id === params.rid ? { ...r, ...patch } : r,
    );
    schema.updatedAt = new Date().toISOString();
    return ok(schema);
  }),

  http.delete("/api/schemas/:id/relationships/:rid", ({ params }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const removed = schema.relationships.find((r) => r.id === params.rid);
    schema.relationships = schema.relationships.filter((r) => r.id !== params.rid);
    if (removed) {
      // source holds the FK column (see the create handler above).
      const stillUsed = schema.relationships.some(
        (r) => r.sourceColumnId === removed.sourceColumnId,
      );
      if (!stillUsed) {
        schema.tables.forEach((t) =>
          t.columns.forEach((c) => {
            if (c.id === removed.sourceColumnId) c.isForeignKey = false;
          }),
        );
      }
    }
    schema.updatedAt = new Date().toISOString();
    return ok(schema);
  }),

  // ── Generations ───────────────────────────────────────────
  // Paths mirror the real backend's GenerationController: /api/generation/*
  // (singular, /jobs suffix) — not /api/generations, which is what the
  // frontend API client actually calls.
  http.get("/api/generation/jobs", ({ request }) => {
    const url = new URL(request.url);
    const schemaId = url.searchParams.get("schemaId");
    const list = getMockDb().jobs.filter(
      (j) => !schemaId || j.schemaId === schemaId,
    );
    return okPaginated(list);
  }),

  http.get("/api/generation/jobs/:id", ({ params }) => {
    const job = getMockDb().jobs.find((j) => j.id === params.id);
    if (!job) return fail("NOT_FOUND", "Job not found", 404);
    return ok(job);
  }),

  http.post("/api/generation/estimate", async ({ request }) => {
    const cfg = await parseBody(request, startGenerationSchema);
    if (cfg instanceof Response) return cfg;
    const schema = findSchema(cfg.schemaId);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);

    const perTable: Record<string, number> = {};
    let total = 0;
    schema.tables.forEach((t) => {
      const count = cfg.tableRowCounts[t.id] ?? 100;
      perTable[t.id] = count;
      total += count;
    });

    if (total > MAX_ROWS_PER_JOB) return fail("BAD_REQUEST", `One job can make ${MAX_ROWS_PER_JOB} rows for all tables together`, 400);

    const insertOrder = schema.tables.map((t) => t.id);
    const estimate: GenerationEstimate = {
      totalRows: total,
      perTable,
      estimatedDurationMs: Math.ceil(1_000 + total * 0.05),
      estimatedSizeBytes: total * 240,
      insertOrder,
      warnings: [],
    };
    return ok(estimate);
  }),

  http.post("/api/generation/start", async ({ request }) => {
    const cfg = await parseBody(request, startGenerationSchema);
    if (cfg instanceof Response) return cfg;
    const schema = findSchema(cfg.schemaId);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const job: GenerationJob = {
      id: crypto.randomUUID(),
      schemaId: cfg.schemaId,
      schemaName: schema.name,
      status: "pending",
      config: { ...cfg, seed: cfg.seed ?? Math.floor(Math.random() * 2 ** 32) },
      estimate: null,
      exportInfo: null,
      errorInfo: null,
      hasReport: cfg.facts.length > 0 || cfg.difficult > 0,
      createdAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
      rowsGenerated: 0,
      rowsEstimated: 0,
    };
    getMockDb().jobs.unshift(job);
    return ok(job, "Job queued");
  }),

  http.delete("/api/generation/jobs/:id/record", ({ params }) => {
    const { jobs } = getMockDb();
    const at = jobs.findIndex((j) => j.id === params.id);
    if (at === -1) return fail("NOT_FOUND", "Job not found", 404);
    const [job] = jobs.splice(at, 1);
    // The simulated run looks at the job itself
    job.status = "cancelled";
    return ok({ id: job.id });
  }),

  http.delete("/api/generation/jobs/:id", ({ params }) => {
    const job = getMockDb().jobs.find((j) => j.id === params.id);
    if (!job) return fail("NOT_FOUND", "Job not found", 404);
    job.status = "cancelled";
    return ok({ id: job.id, status: job.status });
  }),

  http.get("/api/generation/jobs/:id/report", ({ params }) => {
    const job = getMockDb().jobs.find((j) => j.id === params.id);
    if (!job?.hasReport) return fail("NOT_FOUND", "This job has no report", 404);
    return ok(makeReport(job));
  }),

  ...labHandlers,
  ...integrationHandlers,
  ...accessHandlers,
  ...assistantHandlers,
  ...recipeHandlers,

  http.get("/api/generation/jobs/:id/export", ({ params }) => {
    const job = getMockDb().jobs.find((j) => j.id === params.id);
    if (!job) return fail("NOT_FOUND", "Job not found", 404);
    const schema = job.schemaId ? findSchema(job.schemaId) : undefined;
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const fmt = job.config.exportFormat;
    let body = "";
    let mime = "text/plain";
    if (fmt === "SQL") {
      body = schema.tables
        .map((t) => {
          const cols = t.columns.map((c) => `  ${c.name} ${c.dataType}${c.isPrimaryKey ? " PRIMARY KEY" : ""}`).join(",\n");
          return `-- Table: ${t.name}\nCREATE TABLE ${t.name} (\n${cols}\n);\n\nINSERT INTO ${t.name} VALUES (...);  -- ${job.rowsGenerated.toLocaleString()} rows\n`;
        })
        .join("\n");
      mime = "application/sql";
    } else if (fmt === "JSON") {
      body = JSON.stringify({ schema: schema.name, seed: job.config.seed, tables: schema.tables.map((t) => t.name) }, null, 2);
      mime = "application/json";
    } else if (fmt === "CSV") {
      const t = schema.tables[0];
      body = `${t?.columns.map((c) => c.name).join(",") ?? ""}\n# ${job.rowsGenerated} rows`;
      mime = "text/csv";
    } else {
      body = `Direct seed completed for ${schema.name}`;
    }
    return new HttpResponse(body, { status: 200, headers: { "Content-Type": mime } });
  }),

  http.get("/api/schemas/:id/tables/:tableId/preview", ({ params, request }) => {
    const schema = findSchema(params.id as string);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const table = schema.tables.find((t) => t.id === params.tableId);
    if (!table) return fail("NOT_FOUND", "Table not found", 404);
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get("limit") ?? 10);
    const rows = Array.from({ length: Math.min(limit, 10) }).map((_, i) => {
      const row: Record<string, string | number | boolean> = {};
      table.columns.forEach((c) => {
        switch (c.dataType) {
          case "UUID":
            row[c.name] = `${i.toString(16).padStart(8, "0")}-1234-5678-9abc-def012345678`;
            break;
          case "SERIAL":
          case "INTEGER":
          case "BIGINT":
            row[c.name] = i + 1;
            break;
          case "DECIMAL":
            row[c.name] = (i + 1) * 19.99;
            break;
          case "BOOLEAN":
            row[c.name] = i % 2 === 0;
            break;
          case "TIMESTAMP":
          case "DATE":
            row[c.name] = new Date(Date.now() - i * 86400000).toISOString();
            break;
          default:
            row[c.name] = `sample_${c.name}_${i + 1}`;
        }
      });
      return row;
    });
    return ok(rows);
  }),

  // ── Connections ───────────────────────────────────────────
  http.get("/api/connections", () => okPaginated(getMockDb().connections)),

  http.post("/api/connections", async ({ request }) => {
    const body = await parseBody(request, createConnectionSchema);
    if (body instanceof Response) return body;
    const conn = {
      id: crypto.randomUUID(),
      name: body.name,
      dialect: body.dialect,
      host: body.host,
      port: body.port,
      database: body.database,
      username: body.username,
      ssl: body.ssl,
      sslAllowSelfSigned: body.sslAllowSelfSigned,
      status: "untested" as const,
      lastTestedAt: null,
      lastError: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    getMockDb().connections.push(conn);
    CONNECTION_PASSWORDS.set(conn.id, body.password);
    return ok(conn);
  }),

  http.patch("/api/connections/:id", async ({ params, request }) => {
    const patch = (await request.json()) as Record<string, unknown>;
    const db = getMockDb();
    const idx = db.connections.findIndex((c) => c.id === params.id);
    if (idx === -1) return fail("NOT_FOUND", "Connection not found", 404);
    db.connections[idx] = { ...db.connections[idx], ...patch };
    return ok(db.connections[idx]);
  }),

  http.delete("/api/connections/:id", ({ params }) => {
    const db = getMockDb();
    db.connections = db.connections.filter((c) => c.id !== params.id);
    return ok({ id: params.id as string });
  }),

  http.post("/api/connections/:id/test", ({ params }) => {
    const conn = getMockDb().connections.find((c) => c.id === params.id);
    if (!conn) return fail("NOT_FOUND", "Connection not found", 404);
    const failure = conn.host.includes("staging") || conn.host.includes("prod");
    const result: TestConnectionResult = failure
      ? { ok: false, latencyMs: 30_000, error: "connection timeout after 30s" }
      : { ok: true, latencyMs: 12 + Math.round(Math.random() * 30), serverVersion: "PostgreSQL 16.3" };
    conn.status = result.ok ? "ok" : "failed";
    conn.lastTestedAt = new Date().toISOString();
    conn.lastError = result.error ?? null;
    return ok(result);
  }),

  // Sample rows: there is no database behind the mock
  http.post("/api/connections/:id/execute", () => {
    const rows = USERS_SAMPLE.map((name, i) => ({ id: i + 1, name, created_at: "2026-01-15T09:30:00.000Z", deleted_at: null }));
    const result: QueryResult = {
      rows,
      fields: ["id", "name", "created_at", "deleted_at"].map((name) => ({ name })),
      rowCount: rows.length,
      command: "SELECT",
      executionTimeMs: 8,
    };
    return ok(result);
  }),

  // ── Migrations ────────────────────────────────────────────────────────────
  // Paths mirror the real backend's MigrationController: /api/migration/*
  // (singular, /jobs suffix) — not /api/migrations.

  http.get("/api/migration/jobs", ({ request }) => {
    const url = new URL(request.url);
    const schemaId = url.searchParams.get("schemaId");
    const all = getMockDb().migrations;
    const filtered = schemaId ? all.filter((m) => m.schemaId === schemaId) : all;
    return okPaginated(filtered);
  }),

  http.post("/api/migration/preview", async ({ request }) => {
    const cfg = await parseBody(request, previewMigrationSchema);
    if (cfg instanceof Response) return cfg;
    const schema = findSchema(cfg.schemaId);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);

    const typeMap: Record<string, string> = {
      VARCHAR: "VARCHAR(255)",
      TEXT: "TEXT",
      INTEGER: "INTEGER",
      BIGINT: "BIGINT",
      DECIMAL: "DECIMAL(10,2)",
      BOOLEAN: "BOOLEAN",
      TIMESTAMP: "TIMESTAMP",
      DATE: "DATE",
      UUID: "UUID",
      SERIAL: "SERIAL",
      JSON: "JSONB",
    };

    const tables: MigrationTablePreview[] = schema.tables.map((t) => {
      const cols = t.columns
        .map((c) => {
          const sqlType = typeMap[c.dataType] ?? c.dataType;
          const pk = c.isPrimaryKey ? " PRIMARY KEY" : "";
          const nn = !c.isNullable && !c.isPrimaryKey ? " NOT NULL" : "";
          const uq = c.isUnique && !c.isPrimaryKey ? " UNIQUE" : "";
          return `  ${c.name} ${sqlType}${pk}${nn}${uq}`;
        })
        .join(",\n");

      const drop =
        cfg.mode === "replace" ? `DROP TABLE IF EXISTS ${t.name} CASCADE;\n` : "";
      const create = `CREATE TABLE${cfg.mode === "safe" ? " IF NOT EXISTS" : ""} ${t.name} (\n${cols}\n);`;
      return { tableId: t.id, tableName: t.name, sql: `${drop}${create}` };
    });

    // FK constraints
    const fkStatements = schema.relationships
      .map((r) => {
        const src = schema.tables.find((t) => t.id === r.sourceTableId);
        const tgt = schema.tables.find((t) => t.id === r.targetTableId);
        const srcCol = src?.columns.find((c) => c.id === r.sourceColumnId);
        const tgtCol = tgt?.columns.find((c) => c.id === r.targetColumnId);
        if (!src || !tgt || !srcCol || !tgtCol) return null;
        return `ALTER TABLE ${src.name} ADD CONSTRAINT fk_${src.name}_${tgt.name} FOREIGN KEY (${srcCol.name}) REFERENCES ${tgt.name}(${tgtCol.name});`;
      })
      .filter(Boolean)
      .join("\n");

    const fullSql =
      tables.map((t) => `-- Table: ${t.tableName}\n${t.sql}`).join("\n\n") +
      (fkStatements ? `\n\n-- Foreign Keys\n${fkStatements}` : "");

    const totalStatements = tables.length + schema.relationships.length;

    const preview: MigrationPreview = { tables, totalStatements, fullSql };
    return ok(preview);
  }),

  http.post("/api/migration/compare", async ({ request }) => {
    const body = await parseBody(request, compareSchemaSchema);
    if (body instanceof Response) return body;
    const schema = findSchema(body.schemaId);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    if (body.versionId) {
      const version = getMockDb().versions.find((v) => v.id === body.versionId);
      return version ? ok(compareDesigns(version.design, schema, body.dialect)) : fail("NOT_FOUND", "Version not found", 404);
    }
    return compareWithConnection(schema, body.connectionId!) ?? fail("NOT_FOUND", "Connection not found", 404);
  }),

  http.post("/api/migration/update", async ({ request }) => {
    const body = await parseBody(request, updateDatabaseSchema);
    if (body instanceof Response) return body;
    const schema = findSchema(body.schemaId);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const answer = compareWithConnection(schema, body.connectionId);
    if (!answer) return fail("NOT_FOUND", "Connection not found", 404);
    const comparison = ((await answer.json()) as { data: SchemaComparison }).data;
    if (comparison.fingerprint !== body.fingerprint) return fail("CONFLICT", "The design or the database has changed since you compared them. Compare again.", 409);
    if (!body.allowDataLoss && comparison.changes.some((c) => c.risk === "loses_data")) return fail("BAD_REQUEST", "This update deletes data. Confirm that first.");
    const connection = getMockDb().connections.find((c) => c.id === body.connectionId)!;
    keepVersion(schema, { reason: "applied", label: `Applied to ${connection.name}`, connectionId: connection.id });
    const now = new Date().toISOString();
    const tables = [...new Set(comparison.changes.map((c) => c.table))];
    const id = crypto.randomUUID();
    const job: MigrationJob = {
      id, schemaId: schema.id, schemaName: schema.name, status: "completed", createdAt: now, completedAt: now, tablesApplied: tables.length, errorInfo: null,
      config: { schemaId: schema.id, format: "DIRECT_APPLY", mode: "update", dialect: comparison.dialect, connectionId: connection.id },
      exportInfo: { downloadUrl: `/api/migration/jobs/${id}/download`, fileName: `${schema.name}_update.sql`, fileSizeBytes: comparison.fullSql.length, dialect: comparison.dialect, tablesApplied: tables },
    };
    getMockDb().migrations.unshift(job);
    return ok(job);
  }),

  http.post("/api/migration/jobs", async ({ request }) => {
    const cfg = await parseBody(request, createMigrationJobSchema);
    if (cfg instanceof Response) return cfg;
    const schema = findSchema(cfg.schemaId);
    if (!schema) return fail("NOT_FOUND", "Schema not found", 404);
    const now = new Date().toISOString();
    const jobId = crypto.randomUUID();
    const job: MigrationJob = {
      id: jobId,
      schemaId: cfg.schemaId,
      schemaName: schema.name,
      status: "completed",
      config: {
        schemaId: cfg.schemaId,
        format: cfg.format,
        mode: cfg.mode,
        // the mock has no real connections to read a dialect from
        dialect: cfg.format === "SQL_FILE" ? cfg.dialect : "postgresql",
        connectionId: cfg.format === "DIRECT_APPLY" ? cfg.connectionId : undefined,
      },
      createdAt: now,
      completedAt: now,
      tablesApplied: schema.tables.length,
      errorInfo: null,
      exportInfo: {
        downloadUrl: `/api/migration/jobs/${jobId}/download`,
        fileName: `${schema.name}_migration.sql`,
        fileSizeBytes: schema.tables.length * 512,
        dialect: cfg.format === "SQL_FILE" ? cfg.dialect : "postgresql",
        tablesApplied: schema.tables.map((t) => t.name),
      },
    };
    getMockDb().migrations.unshift(job);
    return ok(job, "Migration completed");
  }),

  http.get("/api/migration/jobs/:id/download", ({ params }) => {
    const job = getMockDb().migrations.find((j) => j.id === params.id);
    if (!job?.exportInfo) return fail("NOT_FOUND", "No SQL file for this job", 404);
    const sql = job.exportInfo.tablesApplied.map((t) => `CREATE TABLE "${t}" ();`).join("\n");
    return new HttpResponse(`-- ${job.schemaName}\n${sql}\n`, {
      headers: {
        "Content-Type": "application/sql",
        "Content-Disposition": `attachment; filename="${job.exportInfo.fileName}"`,
      },
    });
  }),

  // ── Connections: probe & reveal ─────────────────────────────
  http.post("/api/connections/probe", async ({ request }) => {
    const body = await parseBody(request, probeConnectionSchema);
    if (body instanceof Response) return body;
    const failure = body.host.includes("staging") || body.host.includes("prod");
    const result: TestConnectionResult = failure
      ? { ok: false, latencyMs: 30_000, error: "connection timeout after 30s" }
      : { ok: true, latencyMs: 12 + Math.round(Math.random() * 30), serverVersion: "PostgreSQL 16.3" };
    return ok(result);
  }),

  http.get("/api/connections/:id/credentials", ({ params }) => {
    const conn = getMockDb().connections.find((c) => c.id === params.id);
    if (!conn) return fail("NOT_FOUND", "Connection not found", 404);
    return ok({ password: CONNECTION_PASSWORDS.get(conn.id) ?? "correcthorsebatterystaple" });
  }),
];
