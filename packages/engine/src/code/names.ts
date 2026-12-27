import { isNow } from '../sql/options';

/** order_items → OrderItems */
export function pascal(name: string): string {
  const joined = name.split(/_+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  // Neither tool takes a name that starts with something else
  return /^[A-Za-z]/.test(joined) ? joined : `T${joined}`;
}

export function camel(name: string): string {
  const p = pascal(name);
  return p[0].toLowerCase() + p.slice(1);
}

/** Gives each name a form that no other has, by the item's ID. */
export function uniqueNames<T extends { id: string }>(items: T[], name: (item: T) => string, taken: Iterable<string> = []): Map<string, string> {
  const used = new Set(taken);
  const names = new Map<string, string>();
  for (const item of items) {
    let free = name(item);
    for (let n = 2; used.has(free); n++) free = `${name(item)}${n}`;
    used.add(free);
    names.set(item.id, free);
  }
  return names;
}

/** What a default in a design is: SQL, or a plain value. */
export function parseDefault(value: string | null): { sql: string } | { value: string | number | boolean } | null {
  if (!value || /^null$/i.test(value)) return null;
  if (isNow(value)) return { sql: value };
  if (/^'([^']|'')*'$/.test(value)) return { value: value.slice(1, -1).replace(/''/g, "'") };
  if (/^-?\d+(\.\d+)?$/.test(value)) return { value: Number(value) };
  if (/^(true|false)$/i.test(value)) return { value: value.toLowerCase() === 'true' };
  return /[()\s]/.test(value) ? { sql: value } : { value };
}

/** A name that is not taken yet, and is from now on. */
export function claim(taken: Set<string>, wanted: string, next = (n: number): string => `${wanted}${n}`): string {
  let free = wanted;
  for (let n = 2; taken.has(free); n++) free = next(n);
  taken.add(free);
  return free;
}
