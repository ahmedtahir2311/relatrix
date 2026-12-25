/** The longest name the API accepts for a table or column. */
const MAX_LENGTH = 63;

/** `prefix` plus the first number from `start` up that gives a name not taken yet. */
export function freeNumberedName(prefix: string, start: number, taken: { name: string }[]): string {
  const names = new Set(taken.map((t) => t.name));
  let n = start;
  while (names.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

/** `users` → `users_copy`, then `users_copy_2`, and so on. */
export function freeCopyName(name: string, taken: { name: string }[]): string {
  const names = new Set(taken.map((t) => t.name));
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "_copy" : `_copy_${n}`;
    const copy = name.slice(0, MAX_LENGTH - suffix.length) + suffix;
    if (!names.has(copy)) return copy;
  }
}
