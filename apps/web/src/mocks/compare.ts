import type { DbDialect, Schema, SchemaChange, SchemaComparison } from "@relatrix/contracts";

/** A small stand-in for the API's comparison: tables and columns added, renamed, retyped and dropped. */
export function compareDesigns(before: Schema | undefined, now: Schema, dialect: DbDialect): SchemaComparison {
  const changes: SchemaChange[] = [];
  const sql: string[] = [];
  const add = (change: SchemaChange, statement: string): void => {
    changes.push(change);
    sql.push(statement);
  };
  const oldTables = new Map(before?.tables.map((t) => [t.id, t]));

  for (const t of now.tables) {
    const old = oldTables.get(t.id);
    if (!old) {
      add({ table: t.name, summary: `Create table ${t.name} with ${t.columns.length} columns`, risk: "safe" }, `CREATE TABLE ${t.name} (${t.columns.map((c) => `${c.name} ${c.dataType}`).join(", ")});`);
      continue;
    }
    if (old.name !== t.name) add({ table: t.name, summary: `Rename table ${old.name} to ${t.name}`, risk: "safe" }, `ALTER TABLE ${old.name} RENAME TO ${t.name};`);
    for (const c of t.columns) {
      const was = old.columns.find((o) => o.id === c.id);
      const at = { table: t.name, column: c.name };
      if (!was) add({ ...at, summary: `Add ${c.name} (${c.dataType})`, risk: "safe" }, `ALTER TABLE ${t.name} ADD COLUMN ${c.name} ${c.dataType};`);
      else {
        if (was.name !== c.name) add({ ...at, summary: `Rename ${was.name} to ${c.name}`, risk: "safe" }, `ALTER TABLE ${t.name} RENAME COLUMN ${was.name} TO ${c.name};`);
        if (was.dataType !== c.dataType) {
          add({ ...at, summary: `Change ${c.name} from ${was.dataType} to ${c.dataType}`, risk: "may_fail", warning: "Refused if a value does not fit the new type." }, `ALTER TABLE ${t.name} ALTER COLUMN ${c.name} TYPE ${c.dataType};`);
        }
      }
    }
    for (const c of old.columns.filter((o) => !t.columns.some((x) => x.id === o.id))) {
      add({ table: t.name, column: c.name, summary: `Drop ${c.name}`, risk: "loses_data", warning: "Deletes the values this column holds in every row." }, `ALTER TABLE ${t.name} DROP COLUMN ${c.name};`);
    }
  }
  for (const t of before?.tables.filter((o) => !now.tables.some((x) => x.id === o.id)) ?? []) {
    add({ table: t.name, summary: `Drop table ${t.name}`, risk: "loses_data", warning: "Deletes the table and every row in it." }, `DROP TABLE ${t.name};`);
  }
  return { dialect, changes, notes: [], fullSql: sql.join("\n"), fingerprint: sql.join("\n") || "none" };
}
