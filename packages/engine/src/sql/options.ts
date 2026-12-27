export interface BuildOptions {
  /** safe = CREATE IF NOT EXISTS; replace = DROP … CASCADE then CREATE */
  mode: 'safe' | 'replace';
  schemaName: string;
  dialect: 'postgresql' | 'mysql';
}

/** Text for a `--` comment. A line break would end it and turn the rest into SQL. */
export function commentText(text: string): string {
  return text.replace(/[\r\n\u2028\u2029]+/g, ' ');
}

/** A default that means the present moment. CURRENT_TIMESTAMP is SQL also without parentheses. */
export const isNow = (sql: string): boolean => /^(now\(\)|current_timestamp(\(\d*\))?)$/i.test(sql);
