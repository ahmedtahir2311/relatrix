import type { QueryResult, TestConnectionResult } from '@relatrix/contracts';

// The drivers return these shapes straight to API clients, so they are the
// contract types.
export type { QueryField, QueryResult, TestConnectionResult } from '@relatrix/contracts';

export interface IDbDriver {
  testConnection(): Promise<TestConnectionResult>;
  executeQuery(sql: string): Promise<QueryResult>;
  // Execute a multi-statement SQL script (used for DIRECT_SEED)
  executeSql(sql: string): Promise<void>;
  disconnect(): Promise<void>;
}

export interface DriverConfig {
  /** The name the user gave. Used for TLS (SNI), not for dialing. */
  host: string;
  /** The address the SSRF guard approved. Drivers dial this, never `host`. */
  address: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl: boolean;
  /** Skip the certificate check. Only the owner of the connection can choose this. */
  sslAllowSelfSigned: boolean;
}
