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

/** Room between the modules of a design. */
const MODULE_GAP = 200;

/** Places each group of tables on its own, then the groups in rows, in the order they come. */
export function layoutModules<T extends Box>(tables: T[], links: Link[], moduleOf: number[]): Array<T & { positionX: number; positionY: number }> {
  const groups = [...new Set(moduleOf)].map((module) => {
    const placed = layoutTables(tables.filter((_, i) => moduleOf[i] === module), links);
    return {
      placed,
      width: Math.max(...placed.map((t) => t.positionX)) + COLUMN_WIDTH,
      height: Math.max(...placed.map((t) => t.positionY + HEADER + t.columns.length * ROW_HEIGHT)),
    };
  });
  // About one and a half times as wide as it is high, like a screen
  const area = groups.reduce((sum, g) => sum + (g.width + MODULE_GAP) * (g.height + MODULE_GAP), 0);
  const widest = Math.max(Math.sqrt(area * 1.5), ...groups.map((g) => g.width));
  const spots = new Map<string, T & { positionX: number; positionY: number }>();
  let [x, y, high] = [0, 0, 0];
  for (const { placed, width, height } of groups) {
    if (x > 0 && x + width > widest) [x, y, high] = [0, y + high + MODULE_GAP, 0];
    for (const t of placed) spots.set(t.id, { ...t, positionX: t.positionX + x, positionY: t.positionY + y });
    x += width + MODULE_GAP;
    high = Math.max(high, height);
  }
  return tables.map((t) => spots.get(t.id)!);
}

/** Tables beside each other when they are added one by one. */
const PER_ROW = 4;

interface Placed {
  positionX: number;
  positionY: number;
  columns: unknown[];
}

/** A place on the canvas where a new table covers no other: beside the last ones, or below them. */
export function freeSpot(tables: Placed[], columns = 0): { positionX: number; positionY: number } {
  if (tables.length === 0) return { positionX: 0, positionY: 0 };
  const height = (count: number): number => HEADER + count * ROW_HEIGHT;
  const left = Math.min(...tables.map((t) => t.positionX));
  const top = Math.min(...tables.map((t) => t.positionY));
  const free = (x: number, y: number): boolean =>
    tables.every((t) => Math.abs(t.positionX - x) >= COLUMN_WIDTH || t.positionY + height(t.columns.length) <= y || y + height(columns) <= t.positionY);
  // Tries the top row, then just below each table in turn
  const rows = [top, ...tables.map((t) => t.positionY + height(t.columns.length))].sort((a, b) => a - b);
  for (const y of rows) {
    for (let i = 0; i < PER_ROW; i++) if (free(left + i * COLUMN_WIDTH, y)) return { positionX: left + i * COLUMN_WIDTH, positionY: y };
  }
  return { positionX: left, positionY: rows[rows.length - 1] };
}
