import { describe, expect, it } from "vitest";
import { DATA_TYPES, type Schema } from "@relatrix/contracts";
import { column, relationship, shop, table } from "@/test/fixtures";
import { DATA_TYPE_HINTS } from "./constants";
import { validateSchema } from "./schema-validation";

const codes = (s: Schema) => validateSchema(s).issues.map((i) => i.code);
const pk = (id: string, name = "id") => column(id, { name, isPrimaryKey: true });

describe("validateSchema", () => {
  it("passes a sound schema and an empty one", () => {
    expect(validateSchema(shop())).toEqual({ valid: true, issues: [] });
    expect(validateSchema(shop({ tables: [], relationships: [] })).valid).toBe(true);
  });

  it("allows a composite key, with a warning", () => {
    const result = validateSchema(shop({ tables: [table("a", [pk("1", "x"), pk("2", "y")])], relationships: [] }));
    expect(result).toMatchObject({ valid: true, issues: [{ level: "warning", code: "COMPOSITE_PK", tableId: "a" }] });
  });

  it("points at the second of two columns with one name", () => {
    const result = validateSchema(shop({ tables: [table("a", [pk("1"), column("2", { name: "id" })])], relationships: [] }));
    expect(result).toMatchObject({ valid: false, issues: [{ code: "DUPLICATE_COLUMN", tableId: "a", columnId: "2" }] });
  });

  it("reports a relationship to a missing table once", () => {
    expect(codes(shop({ relationships: [relationship("orders.user_id", "gone.id")] }))).toEqual(["ORPHAN_RELATIONSHIP"]);
  });

  it.each([
    [{ minCardinality: 6 }, ["INVALID_CARDINALITY"]],
    [{ minCardinality: -1 }, ["NEGATIVE_CARDINALITY"]],
    [{ relationshipType: "ONE_TO_ONE" as const }, ["ONE_TO_ONE_CARDINALITY"]],
    [{ relationshipType: "ONE_TO_ONE" as const, minCardinality: 1, maxCardinality: 1 }, []],
  ])("%j → %j", (overrides, expected) => {
    expect(codes(shop({ relationships: [relationship("orders.user_id", "users.id", overrides)] }))).toEqual(expected);
  });

  it("names the tables of a cycle, and ignores many-to-many", () => {
    const there = relationship("orders.user_id", "users.id");
    const back = relationship("users.id", "orders.id");
    const issue = validateSchema(shop({ relationships: [there, back] })).issues.find((i) => i.code === "CIRCULAR_DEPENDENCY");
    expect(issue).toMatchObject({ level: "warning", message: expect.stringMatching(/users → orders → users|orders → users → orders/) });
    expect(codes(shop({ relationships: [there, { ...back, relationshipType: "MANY_TO_MANY" }] }))).toEqual([]);
  });

  // The API's validator skips self-references (findCircularDependencies), so
  // the editor warns about a schema the API calls clean
  it.fails("BUG: agrees with the API that a self-reference is not a cycle", () => {
    const parent = column("orders.parent_id", { name: "parent_id", isNullable: true });
    const s = shop();
    s.tables[1].columns.push(parent);
    s.relationships = [relationship("orders.parent_id", "orders.id")];
    expect(codes(s)).toEqual([]);
  });

  it("every data type has a hint", () => {
    expect(Object.keys(DATA_TYPE_HINTS).sort()).toEqual([...DATA_TYPES].sort());
  });
});
