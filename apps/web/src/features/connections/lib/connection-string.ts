import type { DbConnection, DbDialect } from "@relatrix/contracts";
import { DIALECTS } from "./dialects";

export interface ParsedFields {
  dialect: DbDialect;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl: boolean;
  sslAllowSelfSigned: boolean;
}

export type ParseResult = { ok: true; fields: ParsedFields } | { ok: false; error: string };

export function parseConnectionString(raw: string): ParseResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: "Paste a connection string." };

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: "That isn’t a valid URL. Use the form postgresql://user:password@host:5432/database." };
  }

  const proto = url.protocol.replace(":", "");
  const known = DIALECTS.find((d) => d.value === (proto === "postgres" ? "postgresql" : proto));
  if (!known) return { ok: false, error: `“${proto}://” isn’t supported. Use a postgresql:// or mysql:// URL.` };

  try {
    const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
    if (!database) return { ok: false, error: `The database name is missing. Add it after the port, like :${known.defaultPort}/my_database.` };
    const ssl = url.searchParams.get("ssl");
    // PostgreSQL's name for it, then MySQL's
    const mode = (url.searchParams.get("sslmode") ?? url.searchParams.get("ssl-mode"))?.toLowerCase().replace("_", "-");
    // Both databases define require(d) as encrypted but unchecked; the verify modes check the certificate
    const unchecked = mode === "require" || mode === "required" || mode === "no-verify";
    return {
      ok: true,
      fields: {
        dialect: known.value,
        host: url.hostname || "localhost",
        port: url.port ? Number(url.port) : known.defaultPort,
        database,
        username: decodeURIComponent(url.username),
        password: decodeURIComponent(url.password),
        ssl: unchecked || mode?.startsWith("verify-") === true || ssl === "true" || ssl === "1",
        sslAllowSelfSigned: unchecked,
      },
    };
  } catch {
    // decodeURIComponent throws on a stray "%", common in pasted passwords
    return { ok: false, error: "A “%” in this URL isn’t encoded. Write it as %25." };
  }
}

type Target = Pick<DbConnection, "dialect" | "host" | "port" | "database" | "username" | "ssl" | "sslAllowSelfSigned">;

/** Without a password, the string shows dots in its place and is for display only. */
export function buildConnectionString(c: Target, password?: string): string {
  const secret = password === undefined ? "••••••" : encodeURIComponent(password);
  const mode =
    c.dialect === "mysql"
      ? `ssl-mode=${c.sslAllowSelfSigned ? "REQUIRED" : "VERIFY_IDENTITY"}`
      : `sslmode=${c.sslAllowSelfSigned ? "require" : "verify-full"}`;
  const query = c.ssl ? `?${mode}` : "";
  return `${c.dialect}://${encodeURIComponent(c.username)}:${secret}@${c.host}:${c.port}/${encodeURIComponent(c.database)}${query}`;
}
