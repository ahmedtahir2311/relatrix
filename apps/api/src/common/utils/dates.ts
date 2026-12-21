/** Dates leave the API as ISO 8601 strings, as the contracts describe them. */
export function toIso(date: Date): string {
  return date.toISOString();
}

export function toIsoOrNull(date: Date | null): string | null {
  return date ? date.toISOString() : null;
}
