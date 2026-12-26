/**
 * Column defaults in the form a design holds them: `abc`, `0`, `now()`, or
 * `'in progress'` where the quotes are needed to tell text from an expression.
 */

/** Something the SQL builders write as it is, instead of quoting it. */
const EXPRESSION = /[()\s]/;
const QUOTED = /^'(?:[^']|'')*'$/;
const NUMBER = /^-?\d+(\.\d+)?$/;
const KEYWORD = /^(true|false|null)$/i;

/** A text literal, quoted only when the builders would misread it bare. */
export function literalDefault(value: string, isText: boolean): string {
  const bare = isText ? /^[\w.@:/-]+$/.test(value) && !NUMBER.test(value) && !KEYWORD.test(value) : value !== '' && !/[()\s']/.test(value);
  return bare ? value : `'${value.replace(/'/g, "''")}'`;
}

/** What PostgreSQL stores (`'abc'::character varying`) as a design writes it. */
export function fromPostgres(stored: string | null, isText: boolean): string | null {
  if (stored === null) return null;
  const cast = /^\(?('(?:[^']|'')*'|-?[\d.]+|NULL)\)?(?:::[\w\s".]+(?:\([\d,\s]+\))?(?:\[\])?)+$/i.exec(stored.trim());
  const value = cast ? cast[1] : stored.trim();
  if (/^null$/i.test(value)) return null;
  return QUOTED.test(value) ? literalDefault(value.slice(1, -1).replace(/''/g, "'"), isText) : value;
}

/** MySQL gives a literal's text as it is, and marks expressions as such. */
export function fromMysql(stored: string | null, isExpression: boolean, isText: boolean): string | null {
  if (stored === null || stored === 'NULL') return null;
  if (/^current_timestamp(\(\d*\))?$/i.test(stored)) return 'now()';
  if (isExpression) {
    // _utf8mb4\'abc\' is how an expression holds a string
    const text = /^\(?_utf8mb\d\\?'(.*?)\\?'\)?$/s.exec(stored);
    return text ? literalDefault(text[1], isText) : stored;
  }
  return literalDefault(QUOTED.test(stored) ? stored.slice(1, -1).replace(/''/g, "'") : stored, isText);
}

/**
 * Whether two defaults are the same. 'unknown' when both are expressions
 * written differently: databases rewrite those, so they may still be equal.
 */
export function sameDefault(a: string | null, b: string | null): boolean | 'unknown' {
  const [x, y] = [canonical(a), canonical(b)];
  if (x === y) return true;
  return isExpression(a) && isExpression(b) && !KNOWN.has(x ?? '') && !KNOWN.has(y ?? '') ? 'unknown' : false;
}

export function isExpression(value: string | null): boolean {
  return value !== null && !QUOTED.test(value) && EXPRESSION.test(value);
}

const KNOWN = new Set(['now', 'uuid']);

function canonical(value: string | null): string | null {
  if (!value) return null;
  if (QUOTED.test(value)) {
    const text = value.slice(1, -1).replace(/''/g, "'");
    return NUMBER.test(text) ? String(Number(text)) : text;
  }
  if (/^null$/i.test(value)) return null;
  // MySQL's booleans are numbers
  if (KEYWORD.test(value)) return value.toLowerCase() === 'true' ? '1' : '0';
  if (NUMBER.test(value)) return String(Number(value));
  if (/^\(?(now|current_timestamp)(\(\d*\))?\)?$/i.test(value)) return 'now';
  if (/^\(?(gen_random_uuid|uuid_generate_v4|uuid)\(\)\)?$/i.test(value)) return 'uuid';
  if (!EXPRESSION.test(value)) return value;
  return value.toLowerCase().replace(/::[a-z][a-z ]*/g, '').replace(/[\s()]/g, '');
}
