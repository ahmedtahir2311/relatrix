import type { DataType } from "@/types/schema.types";

export const APP_NAME = "Relatrix";
export const APP_TAGLINE = "Cross-Referenced Database Generator";
export const AUTH_STORAGE_KEY = "relatrix.auth";

export const DEFAULT_LOCALES: string[] = [
  "en_US",
  "en_GB",
  "de_DE",
  "fr_FR",
  "es_ES",
  "ja_JP",
  "pt_BR",
  "hi_IN",
];

export const TABLE_COLORS: string[] = [
  "#6366f1",
  "#8b5cf6",
  "#22c55e",
  "#f59e0b",
  "#ef4444",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
];

export const DATA_TYPE_HINTS: Record<DataType, string> = {
  VARCHAR: "Variable-length string up to 255 chars",
  TEXT: "Unbounded text",
  INTEGER: "32-bit signed integer",
  BIGINT: "64-bit signed integer",
  DECIMAL: "Fixed-precision number",
  BOOLEAN: "true / false",
  TIMESTAMP: "Date + time with timezone",
  DATE: "Calendar date",
  UUID: "RFC 4122 UUID",
  SERIAL: "Auto-incrementing integer (PK)",
  JSON: "Structured JSON document",
};

export const FAKER_PROVIDERS_BY_TYPE: Partial<Record<DataType, string[]>> = {
  VARCHAR: ["name.full", "name.first", "name.last", "internet.email", "internet.url", "address.street", "address.city", "company.name", "phone.number", "lorem.word"],
  TEXT: ["lorem.paragraph", "lorem.paragraphs", "company.catchPhrase"],
  INTEGER: ["random.int", "datatype.number"],
  BIGINT: ["random.int"],
  DECIMAL: ["finance.amount", "datatype.float"],
  BOOLEAN: ["datatype.boolean"],
  TIMESTAMP: ["date.recent", "date.past", "date.future"],
  DATE: ["date.birthdate", "date.recent"],
  UUID: ["datatype.uuid"],
  SERIAL: [],
  JSON: ["datatype.json"],
};

export const RELATIONSHIP_LABELS: Record<string, string> = {
  ONE_TO_ONE: "1:1",
  ONE_TO_MANY: "1:N",
  MANY_TO_MANY: "M:N",
};

export const MAX_PRIMARY_ROW_COUNT = 1_000_000;
export const DEFAULT_BATCH_SIZE = 5_000;
export const DEFAULT_SEED = 42;
