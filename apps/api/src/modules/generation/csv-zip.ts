import { Zip, ZipDeflate, strToU8, zipSync } from 'fflate';

// The rows are the same whenever they are packed, so the file is too
const MTIME = '2020-01-01';

/** One CSV file for each table in a zip, a piece at a time. */
export function* csvZipPieces(tables: Iterable<{ name: string; pieces: Iterable<string> }>): Generator<Uint8Array> {
  let ready: Uint8Array[] = [];
  const zip = new Zip((err, bytes) => {
    if (err) throw err;
    ready.push(bytes);
  });
  function* flush(): Generator<Uint8Array> {
    const out = ready;
    ready = [];
    yield* out;
  }
  for (const { name, pieces } of tables) {
    const file = new ZipDeflate(`${name}.csv`);
    file.mtime = MTIME;
    zip.add(file);
    for (const piece of pieces) {
      file.push(strToU8(piece));
      yield* flush();
    }
    file.push(new Uint8Array(0), true);
    yield* flush();
  }
  zip.end();
  yield* flush();
}

/** For jobs from before exports were files: their CSV is in the database. */
export function zipCsv(tables: Record<string, string>): Buffer {
  const files = Object.entries(tables).map(([table, csv]) => [`${table}.csv`, strToU8(csv)]);
  return Buffer.from(zipSync(Object.fromEntries(files), { mtime: MTIME }));
}

/** Jobs from before the zip were saved under the name of a single CSV. */
export function exportFileName(name: string): string {
  return name.replace(/\.csv$/, '.zip');
}
