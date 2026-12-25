import type { DataType } from '@relatrix/contracts';

/** PostgreSQL's INTEGER; MySQL's INT is the same. */
const MAX_INTEGER = 2_147_483_647;
/** DECIMAL(10,2), as the migration engine writes it. */
const MAX_DECIMAL = 99_999_999.99;
/** VARCHAR(255), likewise. */
const MAX_VARCHAR = 255;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d\d-\d\d(T|$)/;

/**
 * Returns the value in the form a column of this type stores, or undefined
 * when it cannot store it. Values are picked by column name or by a provider
 * the user chose, and neither knows the type: a `state` INTEGER column would
 * get "Ohio".
 */
export function fitToType(value: unknown, dataType: DataType): unknown {
  if (value === null || value === undefined) return undefined;

  switch (dataType) {
    case 'SERIAL':
    case 'INTEGER':
    case 'BIGINT': {
      const n = Math.round(toNumber(value));
      const max = dataType === 'BIGINT' ? Number.MAX_SAFE_INTEGER : MAX_INTEGER;
      return Math.abs(n) <= max ? n : undefined;
    }
    case 'DECIMAL': {
      const n = Math.round(toNumber(value) * 100) / 100;
      return Math.abs(n) <= MAX_DECIMAL ? n : undefined;
    }
    case 'BOOLEAN':
      return typeof value === 'boolean' ? value : undefined;
    case 'TIMESTAMP':
    case 'DATE': {
      const iso = value instanceof Date ? value.toISOString() : String(value);
      if (!ISO_DATE.test(iso)) return undefined;
      return dataType === 'DATE' ? iso.slice(0, 10) : iso;
    }
    case 'UUID':
      return UUID.test(String(value)) ? value : undefined;
    case 'JSON':
      return typeof value === 'object' && !(value instanceof Date) ? value : undefined;
    case 'VARCHAR':
      return toText(value).slice(0, MAX_VARCHAR);
    case 'TEXT':
      return toText(value);
  }
}

/** NaN, which fits no range, for anything but a number. */
function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  // Faker gives amounts and prices as text
  return typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : NaN;
}

function toText(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}
