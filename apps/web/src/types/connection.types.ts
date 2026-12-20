export type DbDialect = "postgresql" | "mysql";

export type ConnectionStatus = "untested" | "ok" | "failed";

export interface DbConnection {
  id: string;
  name: string;
  dialect: DbDialect;
  host: string;
  port: number;
  database: string;
  username: string;
  ssl: boolean;
  status: ConnectionStatus;
  lastTestedAt?: string;
  lastError?: string;
  createdAt: string;
}

export interface CreateConnectionRequest {
  name: string;
  dialect: DbDialect;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl?: boolean;
}

export interface UpdateConnectionRequest extends Partial<CreateConnectionRequest> {
  id: string;
}

export interface TestConnectionResult {
  ok: boolean;
  latencyMs?: number;
  error?: string;
  serverVersion?: string;
}
