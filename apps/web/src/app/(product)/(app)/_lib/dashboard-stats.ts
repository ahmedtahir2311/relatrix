import type { ExportFormat, GenerationJob, SchemaSummary } from "@relatrix/contracts";

const DAYS_SHOWN = 30;
const TOP_SCHEMAS = 5;

/** "2026-12-25" in the viewer's time zone. toISOString() would use UTC and move late-evening jobs to another day. */
export function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Jobs per day for the last 30 days, oldest first, days without jobs included. */
export function jobsPerDay(jobs: GenerationJob[], now: Date): Array<{ label: string; value: number }> {
  const counts = new Map<string, number>();
  for (const job of jobs) {
    const key = localDayKey(new Date(job.createdAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const format = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
  return Array.from({ length: DAYS_SHOWN }, (_, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (DAYS_SHOWN - 1 - i));
    return { label: format.format(day), value: counts.get(localDayKey(day)) ?? 0 };
  });
}

/** [weekday][hour] job counts in the viewer's time zone. Weekday 0 is Monday. */
export function jobsByWeekdayAndHour(jobs: GenerationJob[]): number[][] {
  const matrix = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const job of jobs) {
    const date = new Date(job.createdAt);
    matrix[(date.getDay() + 6) % 7][date.getHours()] += 1; // getDay() starts on Sunday
  }
  return matrix;
}

export function countByFormat(jobs: GenerationJob[]): Record<ExportFormat, number> {
  const counts: Record<ExportFormat, number> = { SQL: 0, CSV: 0, JSON: 0, DIRECT_SEED: 0 };
  for (const job of jobs) counts[job.config.exportFormat] += 1;
  return counts;
}

/** The schemas with the most generated rows, largest first. */
export function topSchemasByRows(
  schemas: SchemaSummary[],
  jobs: GenerationJob[],
): Array<{ id: string; label: string; value: number }> {
  const rows = new Map<string, number>();
  for (const { schemaId, rowsGenerated } of jobs) {
    if (schemaId) rows.set(schemaId, (rows.get(schemaId) ?? 0) + (rowsGenerated ?? 0)); // null: the schema was deleted
  }
  return schemas
    .map((s) => ({ id: s.id, label: s.name, value: rows.get(s.id) ?? 0 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, TOP_SCHEMAS);
}

/** Share of finished jobs that completed. Null until one has finished; running jobs aren't failures. */
export function successRate(jobs: GenerationJob[]): number | null {
  const completed = jobs.filter((j) => j.status === "completed").length;
  const failed = jobs.filter((j) => j.status === "failed").length;
  return completed + failed === 0 ? null : (completed / (completed + failed)) * 100;
}
