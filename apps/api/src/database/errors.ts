/** PostgreSQL's code for a row that breaks a unique index. */
const UNIQUE_VIOLATION = '23505';

/** Whether a query failed because another row already has the same unique value. */
export function isUniqueViolation(err: unknown): boolean {
  const { code, cause } = (err ?? {}) as { code?: unknown; cause?: { code?: unknown } };
  // Newer Drizzle versions wrap the driver's error and keep it as the cause
  return code === UNIQUE_VIOLATION || cause?.code === UNIQUE_VIOLATION;
}
