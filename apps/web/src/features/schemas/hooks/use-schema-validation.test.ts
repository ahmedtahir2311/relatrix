import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useSchemaValidation } from "./use-schema-validation";
import type { Schema } from "@relatrix/contracts";

const baseSchema = (): Schema => ({
  id: "s",
  name: "test",
  description: null,
  version: 1,
  createdAt: "2026-04-30T00:00:00Z",
  updatedAt: "2026-04-30T00:00:00Z",
  tables: [
    {
      id: "t1",
      schemaId: "s",
      name: "users",
      displayName: "Users",
      color: "#fff",
      positionX: 0,
      positionY: 0,
      columns: [
        { id: "c1", tableId: "t1", name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0 },
      ],
    },
    {
      id: "t2",
      schemaId: "s",
      name: "orders",
      displayName: "Orders",
      color: "#fff",
      positionX: 200,
      positionY: 0,
      columns: [
        { id: "c2", tableId: "t2", name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false, isUnique: true, isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0 },
        { id: "c3", tableId: "t2", name: "user_id", dataType: "UUID", isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: true, defaultValue: null, fakerProvider: null, position: 1 },
      ],
    },
  ],
  relationships: [],
});

describe("useSchemaValidation", () => {
  it("flags missing PK", () => {
    const schema = baseSchema();
    schema.tables[0].columns[0].isPrimaryKey = false;
    const { result } = renderHook(() => useSchemaValidation(schema));
    expect(result.current.valid).toBe(false);
    expect(result.current.issues.some((i) => i.code === "MISSING_PK")).toBe(true);
  });

  it("flags an empty table without also flagging missing PK", () => {
    const schema = baseSchema();
    schema.tables[0].columns = [];
    const { result } = renderHook(() => useSchemaValidation(schema));
    expect(result.current.issues.some((i) => i.code === "EMPTY_TABLE")).toBe(true);
    expect(result.current.issues.some((i) => i.code === "MISSING_PK")).toBe(false);
  });

  it("flags a duplicate table name", () => {
    const schema = baseSchema();
    schema.tables[1].name = schema.tables[0].name;
    const { result } = renderHook(() => useSchemaValidation(schema));
    expect(result.current.valid).toBe(false);
    expect(result.current.issues.some((i) => i.code === "DUPLICATE_TABLE_NAME")).toBe(true);
  });

  it("flags a relationship that references a missing column", () => {
    const schema = baseSchema();
    schema.relationships = [
      {
        id: "r1",
        schemaId: "s",
        sourceTableId: "t1",
        sourceColumnId: "c1",
        targetTableId: "t2",
        targetColumnId: "does-not-exist",
        relationshipType: "ONE_TO_MANY",
        minCardinality: 1,
        maxCardinality: 5,
        onDelete: "CASCADE",
      },
    ];
    const { result } = renderHook(() => useSchemaValidation(schema));
    expect(result.current.valid).toBe(false);
    expect(result.current.issues.some((i) => i.code === "INVALID_RELATIONSHIP_COLUMN")).toBe(true);
  });

  it("flags FK type mismatch", () => {
    const schema = baseSchema();
    schema.relationships = [
      {
        id: "r1",
        schemaId: "s",
        sourceTableId: "t1",
        sourceColumnId: "c1",
        targetTableId: "t2",
        targetColumnId: "c3",
        relationshipType: "ONE_TO_MANY",
        minCardinality: 1,
        maxCardinality: 5,
        onDelete: "CASCADE",
      },
    ];
    schema.tables[1].columns[1].dataType = "INTEGER";
    const { result } = renderHook(() => useSchemaValidation(schema));
    expect(result.current.issues.some((i) => i.code === "FK_TYPE_MISMATCH")).toBe(true);
  });

  it("accepts an INTEGER foreign key to a SERIAL primary key", () => {
    const schema = baseSchema();
    schema.tables[0].columns[0].dataType = "SERIAL";
    schema.tables[1].columns[1].dataType = "INTEGER";
    schema.relationships = [
      {
        id: "r1",
        schemaId: "s",
        sourceTableId: "t2",
        sourceColumnId: "c3",
        targetTableId: "t1",
        targetColumnId: "c1",
        relationshipType: "ONE_TO_MANY",
        minCardinality: 1,
        maxCardinality: 5,
        onDelete: "CASCADE",
      },
    ];
    const { result } = renderHook(() => useSchemaValidation(schema));
    expect(result.current.issues).toEqual([]);
  });

  it("flags FK_NOT_PK when the referenced (target) column isn't a primary key, not the source", () => {
    // source = orders.user_id (the FK-holding child column), target =
    // users.id (the referenced parent column, and it IS a PK) — should be
    // clean.
    const clean = baseSchema();
    clean.relationships = [
      {
        id: "r1",
        schemaId: "s",
        sourceTableId: "t2",
        sourceColumnId: "c3",
        targetTableId: "t1",
        targetColumnId: "c1",
        relationshipType: "ONE_TO_MANY",
        minCardinality: 1,
        maxCardinality: 5,
        onDelete: "CASCADE",
      },
    ];
    const cleanResult = renderHook(() => useSchemaValidation(clean)).result;
    expect(cleanResult.current.issues.some((i) => i.code === "FK_NOT_PK")).toBe(false);

    // Now point the same relationship at a target column that is NOT a
    // primary key — should flag FK_NOT_PK against the target, not the
    // source (which is a perfectly valid FK column).
    const dirty = baseSchema();
    dirty.relationships = [
      {
        id: "r1",
        schemaId: "s",
        sourceTableId: "t2",
        sourceColumnId: "c3",
        targetTableId: "t2",
        targetColumnId: "c2",
        relationshipType: "ONE_TO_MANY",
        minCardinality: 1,
        maxCardinality: 5,
        onDelete: "CASCADE",
      },
    ];
    dirty.tables[1].columns[0].isPrimaryKey = false; // c2 is no longer a PK
    const { result } = renderHook(() => useSchemaValidation(dirty));
    expect(result.current.issues.some((i) => i.code === "FK_NOT_PK")).toBe(true);
  });

  it("detects circular dependency", () => {
    const schema = baseSchema();
    schema.relationships = [
      { id: "r1", schemaId: "s", sourceTableId: "t1", sourceColumnId: "c1", targetTableId: "t2", targetColumnId: "c3", relationshipType: "ONE_TO_MANY", minCardinality: 1, maxCardinality: 5, onDelete: "CASCADE" },
      { id: "r2", schemaId: "s", sourceTableId: "t2", sourceColumnId: "c2", targetTableId: "t1", targetColumnId: "c1", relationshipType: "ONE_TO_MANY", minCardinality: 1, maxCardinality: 5, onDelete: "CASCADE" },
    ];
    const { result } = renderHook(() => useSchemaValidation(schema));
    expect(result.current.issues.some((i) => i.code === "CIRCULAR_DEPENDENCY")).toBe(true);
  });
});
