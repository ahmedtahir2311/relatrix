import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { recordCalls, startServer } from "@/test/server";
import * as auth from "./auth/api/auth.api";
import * as connections from "./connections/api/connections.api";
import * as generations from "./generation/api/generations.api";
import * as migrations from "./migration/api/migrations.api";
import * as schemas from "./schemas/api/schemas.api";

const server = startServer();
const any = {} as never;

// [function, request it must send, body it must send]. The paths match the
// routes listed in apps/api/test/integration/access.int-spec.ts.
const CASES: Array<[() => Promise<unknown>, string, unknown?]> = [
  [() => auth.signIn({ email: "e", password: "p" }), "POST /auth/sign-in", { email: "e", password: "p" }],
  [() => auth.signUp(any), "POST /auth/sign-up", {}],
  [() => auth.signOut(), "POST /auth/sign-out"],
  [() => auth.getCurrentUser(), "GET /auth/me"],
  [() => auth.forgotPassword({ email: "e" }), "POST /auth/forgot-password", { email: "e" }],
  [() => auth.resetPassword({ token: "t", newPassword: "p" }), "POST /auth/reset-password", { token: "t", newPassword: "p" }],
  [() => auth.updateProfile({ name: "n" }), "PATCH /auth/me", { name: "n" }],
  [() => auth.changePassword(any), "POST /auth/change-password", {}],
  [() => auth.refreshTokens({ refreshToken: "r" }), "POST /auth/refresh", { refreshToken: "r" }],

  [() => schemas.listSchemas({ offset: 5, limit: 10, search: "a b" }), "GET /schemas?offset=5&limit=10&search=a+b"],
  [() => schemas.listSchemas(), "GET /schemas"],
  [() => schemas.getSchema("s"), "GET /schemas/s"],
  [() => schemas.createSchema({ name: "n" }), "POST /schemas", { name: "n" }],
  [() => schemas.updateSchema("s", { name: "n" }), "PATCH /schemas/s", { name: "n" }],
  [() => schemas.replaceSchema("s", any), "PUT /schemas/s", {}],
  [() => schemas.deleteSchema("s"), "DELETE /schemas/s"],
  [() => schemas.validateSchema("s"), "POST /schemas/s/validate"],
  [() => schemas.createTable("s", { name: "t" }), "POST /schemas/s/tables", { name: "t" }],
  [() => schemas.updateTable("s", { id: "t", name: "x" }), "PATCH /schemas/s/tables/t", { name: "x" }],
  [() => schemas.deleteTable("s", "t"), "DELETE /schemas/s/tables/t"],
  [() => schemas.createColumn("s", { tableId: "t", name: "c" }), "POST /schemas/s/columns", { tableId: "t", name: "c" }],
  [() => schemas.updateColumn("s", { id: "c", name: "x" }), "PATCH /schemas/s/columns/c", { name: "x" }],
  [() => schemas.deleteColumn("s", "c"), "DELETE /schemas/s/columns/c"],
  [() => schemas.createRelationship("s", any), "POST /schemas/s/relationships", {}],
  [() => schemas.updateRelationship("s", "r", { onDelete: "RESTRICT" }), "PATCH /schemas/s/relationships/r", { onDelete: "RESTRICT" }],
  [() => schemas.deleteRelationship("s", "r"), "DELETE /schemas/s/relationships/r"],

  [() => connections.listConnections(), "GET /connections"],
  [() => connections.createConnection(any), "POST /connections", {}],
  [() => connections.updateConnection({ id: "c", name: "x" }), "PATCH /connections/c", { name: "x" }],
  [() => connections.deleteConnection("c"), "DELETE /connections/c"],
  [() => connections.testConnection("c"), "POST /connections/c/test"],
  [() => connections.probeConnection(any), "POST /connections/probe", {}],
  [() => connections.revealCredentials("c"), "GET /connections/c/credentials"],
  [() => connections.executeQuery("c", "SELECT 1"), "POST /connections/c/execute", { sql: "SELECT 1" }],

  [() => generations.listGenerations({ limit: 5 }), "GET /generation/jobs?limit=5"],
  [() => generations.getGeneration("j"), "GET /generation/jobs/j"],
  [() => generations.estimateGeneration({ schemaId: "s" }), "POST /generation/estimate", { schemaId: "s" }],
  [() => generations.startGeneration({ schemaId: "s" }), "POST /generation/start", { schemaId: "s" }],
  [() => generations.cancelGeneration("j"), "DELETE /generation/jobs/j"],

  [() => migrations.previewMigration({ schemaId: "s" }), "POST /migration/preview", { schemaId: "s" }],
  [() => migrations.startMigration(any), "POST /migration/jobs", {}],
  [() => migrations.listMigrations(), "GET /migration/jobs"],
];

describe("API calls", () => {
  it.each(CASES.map(([run, request, body]) => ({ request, run, body })))("$request", async ({ request, run, body }) => {
    const { calls, handler } = recordCalls();
    server.use(handler);
    await expect(run()).resolves.toMatchObject({ success: true });
    const [method, path] = request.split(" ");
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe(method);
    // The order of query parameters doesn't matter
    const [sent, expected] = [calls[0].path, path].map((x) => new URL(x, "http://api"));
    expect(sent.pathname).toBe(expected.pathname);
    expect(Object.fromEntries(sent.searchParams)).toMatchObject(Object.fromEntries(expected.searchParams));
    expect(calls[0].body).toEqual(body);
  });

  it.each([
    ["generation/jobs/j/export", () => generations.downloadExport("j")],
    ["migration/jobs/j/download", () => migrations.downloadMigrationSql("j")],
  ])("downloads %s as a file", async (path, download) => {
    server.use(http.get(`/api/${path}`, () => new HttpResponse("SELECT 1;", { headers: { "Content-Type": "application/sql" } })));
    const blob = await download();
    expect(blob.size).toBe(9);
    expect(blob.type).toBe("application/sql");
  });
});
