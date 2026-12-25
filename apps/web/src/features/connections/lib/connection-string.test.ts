import { describe, expect, it } from "vitest";
import { buildConnectionString, parseConnectionString } from "./connection-string";

const target = { dialect: "postgresql" as const, host: "db.test", port: 5433, database: "shop", username: "app", ssl: true };

describe("connection strings", () => {
  it("survives a round trip with reserved characters in the password", () => {
    const password = "p@ss/w:rd%#?";
    expect(parseConnectionString(buildConnectionString(target, password))).toEqual({
      ok: true,
      fields: { ...target, password },
    });
  });

  it("never includes a password that wasn't passed", () => {
    expect(buildConnectionString(target)).toContain(":••••••@");
  });

  it("accepts postgres:// and fills in the port", () => {
    expect(parseConnectionString("postgres://a:b@localhost/x")).toMatchObject({ ok: true, fields: { port: 5432, ssl: false } });
  });

  it.each(["", "nonsense", "mysql://a:b@h/x", "redis://h/0", "postgresql://a:b@h:5432", "postgresql://a:50%@h/x"])(
    "rejects %j",
    (raw) => expect(parseConnectionString(raw).ok).toBe(false),
  );
});
