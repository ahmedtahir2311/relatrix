import { CODE_FORMATS, buildTemplate } from "@relatrix/contracts";
import { codeFiles } from "@relatrix/engine";
import { describe, expect, it } from "vitest";
import { EXPORTS } from "./code-data";

const COLUMNS = ["id", "full_name", "email", "customer_id", "status", "total", "placed_at"];

/** Two tables of the ready-made shop, with the columns the page shows. */
function design() {
  const shop = buildTemplate("shop");
  const tables = shop.tables
    .filter((t) => ["customers", "orders"].includes(t.name))
    .map((t) => ({ ...t, columns: t.columns.filter((c) => COLUMNS.includes(c.name)) }));
  const ids = new Set(tables.map((t) => t.id));
  return { tables, relationships: shop.relationships.filter((r) => ids.has(r.sourceTableId) && ids.has(r.targetTableId)) };
}

describe("code on the public pages", () => {
  it("shows every format there is", () => expect(EXPORTS.map((e) => e.format)).toEqual([...CODE_FORMATS]));

  it.each(EXPORTS)("$name is what the engine writes", ({ format, file, text }) => {
    const written = codeFiles(format, design() as never, "postgresql").find((f) => f.name === file);
    expect(written?.content.trimEnd()).toBe(text);
  });
});
