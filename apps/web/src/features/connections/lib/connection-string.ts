import type { DbConnection, DbDialect } from "@relatrix/contracts";

export interface ParsedFields {
  dialect: DbDialect;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl: boolean;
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
  if (proto === "mysql") return { ok: false, error: "MySQL connections aren’t available yet. Use a postgresql:// URL." };
  if (proto !== "postgresql" && proto !== "postgres") {
    return { ok: false, error: `“${proto}://” isn’t supported. Use a postgresql:// URL.` };
  }

  try {
    const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
    if (!database) return { ok: false, error: "The database name is missing. Add it after the port, like :5432/my_database." };
    const ssl = url.searchParams.get("ssl");
    return {
      ok: true,
      fields: {
        dialect: "postgresql",
        host: url.hostname || "localhost",
        port: url.port ? Number(url.port) : 5432,
        database,
        username: decodeURIComponent(url.username),
        password: decodeURIComponent(url.password),
        ssl: url.searchParams.get("sslmode") === "require" || ssl === "true" || ssl === "1",
      },
    };
  } catch {
    // decodeURIComponent throws on a stray "%", common in pasted passwords
    return { ok: false, error: "A “%” in this URL isn’t encoded. Write it as %25." };
  }
}

type Target = Pick<DbConnection, "dialect" | "host" | "port" | "database" | "username" | "ssl">;

/** Without a password, the string shows dots in its place and is for display only. */
export function buildConnectionString(c: Target, password?: string): string {
  const secret = password === undefined ? "••••••" : encodeURIComponent(password);
  const query = c.ssl ? "?sslmode=require" : "";
  return `${c.dialect}://${encodeURIComponent(c.username)}:${secret}@${c.host}:${c.port}/${encodeURIComponent(c.database)}${query}`;
}
