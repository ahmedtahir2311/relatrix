import { strToU8, zipSync } from 'fflate';

/** One CSV file for each table, in a zip. */
export function zipCsv(tables: Record<string, string>): Buffer {
  const files = Object.entries(tables).map(([table, csv]) => [`${table}.csv`, strToU8(csv)]);
  // The rows are the same whenever they are packed, so the file is too
  return Buffer.from(zipSync(Object.fromEntries(files), { mtime: '2020-01-01' }));
}

/** Jobs from before the zip were saved under the name of a single CSV. */
export function exportFileName(name: string): string {
  return name.replace(/\.csv$/, '.zip');
}
