import { describe, expect, it } from "vitest";
import { buildConnectionString, parseConnectionString } from "./connection-string";

const target = { dialect: "postgresql" as const, host: "db.test", port: 5433, database: "shop", username: "app", ssl: true, sslAllowSelfSigned: true };

describe("connection strings", () => {
  it("survives a round trip with reserved characters in the password", () => {
    const password = "p@ss/w:rd%#?";
    expect(parseConnectionString(buildConnectionString(target, password))).toEqual({
      ok: true,
      fields: { ...target, password },
    });
  });

  it("reads and writes MySQL's", () => {
    const mysql = { ...target, dialect: "mysql" as const };
    expect(parseConnectionString(buildConnectionString(mysql, "p"))).toEqual({ ok: true, fields: { ...mysql, password: "p" } });
    expect(parseConnectionString("mysql://a:b@h/x")).toMatchObject({ ok: true, fields: { dialect: "mysql", port: 3306, ssl: false } });
  });

  it.each([
    ["postgresql", "sslmode=verify-full"],
    ["mysql", "ssl-mode=VERIFY_IDENTITY"],
  ] as const)("keeps the certificate check for %s", (dialect, query) => {
    const checked = { ...target, dialect, sslAllowSelfSigned: false };
    const url = buildConnectionString(checked, "p");
    expect(url).toContain(query);
    expect(parseConnectionString(url)).toEqual({ ok: true, fields: { ...checked, password: "p" } });
  });

  it("checks the certificate unless the URL says not to", () => {
    const fields = (query: string) => parseConnectionString(`postgresql://a:b@h/x?${query}`);
    expect(fields("ssl=true")).toMatchObject({ fields: { ssl: true, sslAllowSelfSigned: false } });
    expect(fields("sslmode=verify-ca")).toMatchObject({ fields: { ssl: true, sslAllowSelfSigned: false } });
    expect(fields("sslmode=no-verify")).toMatchObject({ fields: { ssl: true, sslAllowSelfSigned: true } });
    expect(fields("sslmode=disable")).toMatchObject({ fields: { ssl: false, sslAllowSelfSigned: false } });
  });

  it("never includes a password that wasn't passed", () => {
    expect(buildConnectionString(target)).toContain(":••••••@");
  });

  it("accepts postgres:// and fills in the port", () => {
    expect(parseConnectionString("postgres://a:b@localhost/x")).toMatchObject({ ok: true, fields: { port: 5432, ssl: false } });
  });

  it.each(["", "nonsense", "mysql://a:b@h:3306", "redis://h/0", "postgresql://a:b@h:5432", "postgresql://a:50%@h/x"])(
    "rejects %j",
    (raw) => expect(parseConnectionString(raw).ok).toBe(false),
  );
});
