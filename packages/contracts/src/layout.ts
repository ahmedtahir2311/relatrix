interface Box {
  id: string;
  columns: unknown[];
}
interface Link {
  sourceTableId: string;
  targetTableId: string;
}

const COLUMN_WIDTH = 340;
const ROW_HEIGHT = 34;
const HEADER = 110;
/** Tables in one stack before a new one starts beside it. */
const STACK = 5;

/** Places tables left to right, each to the right of the tables it references. */
export function layoutTables<T extends Box>(tables: T[], links: Link[]): Array<T & { positionX: number; positionY: number }> {
  const parents = new Map(tables.map((t) => [t.id, [] as string[]]));
  for (const l of links) if (l.sourceTableId !== l.targetTableId) parents.get(l.sourceTableId)?.push(l.targetTableId);

  const levels = new Map<string, number>();
  const levelOf = (id: string, path: Set<string>): number => {
    const known = levels.get(id);
    if (known !== undefined) return known;
    // Two tables that reference each other: stop here
    if (path.has(id)) return 0;
    path.add(id);
    const level = Math.max(-1, ...(parents.get(id) ?? []).filter((p) => parents.has(p)).map((p) => levelOf(p, path))) + 1;
    path.delete(id);
    levels.set(id, level);
    return level;
  };
  const byLevel: T[][] = [];
  for (const t of tables) (byLevel[levelOf(t.id, new Set())] ??= []).push(t);

  const placed = new Map<string, { positionX: number; positionY: number }>();
  let x = 0;
  for (const level of byLevel) {
    for (let start = 0; start < (level?.length ?? 0); start += STACK) {
      let y = 0;
      for (const t of level.slice(start, start + STACK)) {
        placed.set(t.id, { positionX: x, positionY: y });
        y += HEADER + t.columns.length * ROW_HEIGHT;
      }
      x += COLUMN_WIDTH;
    }
  }
  return tables.map((t) => ({ ...t, ...placed.get(t.id)! }));
}
