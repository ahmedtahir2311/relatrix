/** Progress of one table in the live generation view. */
export interface TableStat {
  tableId: string;
  tableName: string;
  status: "pending" | "running" | "completed" | "failed";
  rowsGenerated: number;
  rowsEstimated: number;
  startedAt?: number;
  completedAt?: number;
}
