export interface Lane {
  table: string;
  color: string;
  rows: number;
  /** The table's foreign keys, already filled by an earlier lane */
  needs?: string;
}

/** Tables in the order a job fills them: parents before the tables that point at them. */
export const LANES: Lane[] = [
  { table: "customers", color: "#6366f1", rows: 12 },
  { table: "products", color: "#f59e0b", rows: 20 },
  { table: "orders", color: "#22c55e", rows: 48, needs: "customers" },
  { table: "order_items", color: "#8b5cf6", rows: 120, needs: "orders and products" },
];

export const TOTAL_ROWS = LANES.reduce((sum, l) => sum + l.rows, 0);

/** A real job reports 90% once every row exists; the rest is writing the file. */
const GENERATED_AT = 90;

export interface JobMoment {
  /** Rows made so far, per lane */
  rows: number[];
  total: number;
  status: string;
}

export function jobAt(percent: number): JobMoment {
  const total = Math.min(TOTAL_ROWS, Math.floor((percent / GENERATED_AT) * TOTAL_ROWS));
  let left = total;
  const rows = LANES.map((lane) => {
    const made = Math.min(lane.rows, left);
    left -= made;
    return made;
  });
  if (percent >= 100) return { rows, total, status: `Done. ${TOTAL_ROWS} rows, ready to download` };
  if (total >= TOTAL_ROWS) return { rows, total, status: "Writing the SQL file" };
  const current = LANES[rows.findIndex((made, i) => made < LANES[i].rows)];
  return {
    rows,
    total,
    status: current.needs ? `Filling ${current.table} from the rows in ${current.needs}` : `Filling ${current.table}`,
  };
}

/** Where a lane starts and how wide it is, as fractions of the whole job. */
export function laneSpan(index: number): { start: number; width: number } {
  const before = LANES.slice(0, index).reduce((sum, l) => sum + l.rows, 0);
  const scale = GENERATED_AT / 100 / TOTAL_ROWS;
  return { start: before * scale, width: LANES[index].rows * scale };
}
