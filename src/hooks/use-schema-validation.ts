"use client";

import { useMemo } from "react";
import type { Schema, ValidationIssue, ValidationResult } from "@/types/schema.types";

function detectCycles(schema: Schema): string[][] {
  const adj = new Map<string, string[]>();
  schema.tables.forEach((t) => adj.set(t.id, []));
  schema.relationships.forEach((r) => {
    if (r.relationshipType === "MANY_TO_MANY") return;
    adj.get(r.sourceTableId)?.push(r.targetTableId);
  });

  const cycles: string[][] = [];
  const stack: string[] = [];
  const onStack = new Set<string>();
  const visited = new Set<string>();

  const dfs = (node: string): void => {
    visited.add(node);
    stack.push(node);
    onStack.add(node);
    for (const next of adj.get(node) ?? []) {
      if (!visited.has(next)) dfs(next);
      else if (onStack.has(next)) {
        const idx = stack.indexOf(next);
        if (idx >= 0) cycles.push(stack.slice(idx).concat(next));
      }
    }
    stack.pop();
    onStack.delete(node);
  };

  schema.tables.forEach((t) => {
    if (!visited.has(t.id)) dfs(t.id);
  });

  return cycles;
}

export function useSchemaValidation(schema: Schema | null | undefined): ValidationResult {
  return useMemo(() => {
    if (!schema) return { valid: true, issues: [] };
    const issues: ValidationIssue[] = [];

    schema.tables.forEach((t) => {
      const pks = t.columns.filter((c) => c.isPrimaryKey);
      if (pks.length === 0) {
        issues.push({
          level: "error",
          code: "MISSING_PK",
          message: `Table "${t.name}" has no primary key`,
          tableId: t.id,
        });
      }
      if (pks.length > 1) {
        issues.push({
          level: "warning",
          code: "COMPOSITE_PK",
          message: `Table "${t.name}" has ${pks.length} primary keys (composite PK). Verify this is intentional.`,
          tableId: t.id,
        });
      }
      const seen = new Set<string>();
      t.columns.forEach((c) => {
        if (seen.has(c.name)) {
          issues.push({
            level: "error",
            code: "DUPLICATE_COLUMN",
            message: `Duplicate column "${c.name}" in "${t.name}"`,
            tableId: t.id,
            columnId: c.id,
          });
        }
        seen.add(c.name);
      });
    });

    const allColumns = schema.tables.flatMap((t) => t.columns);
    schema.relationships.forEach((r) => {
      const src = schema.tables.find((t) => t.id === r.sourceTableId);
      const tgt = schema.tables.find((t) => t.id === r.targetTableId);
      if (!src || !tgt) {
        issues.push({
          level: "error",
          code: "ORPHAN_RELATIONSHIP",
          message: "Relationship references a missing table",
          relationshipId: r.id,
        });
        return;
      }
      const srcCol = allColumns.find((c) => c.id === r.sourceColumnId);
      const tgtCol = allColumns.find((c) => c.id === r.targetColumnId);
      if (srcCol && tgtCol && srcCol.dataType !== tgtCol.dataType) {
        issues.push({
          level: "error",
          code: "FK_TYPE_MISMATCH",
          message: `FK type mismatch: ${tgt.name}.${tgtCol.name} (${tgtCol.dataType}) → ${src.name}.${srcCol.name} (${srcCol.dataType})`,
          relationshipId: r.id,
        });
      }
      if (srcCol && !srcCol.isPrimaryKey) {
        issues.push({
          level: "warning",
          code: "FK_NOT_PK",
          message: `${src.name}.${srcCol.name} is referenced as a parent but is not a primary key`,
          relationshipId: r.id,
        });
      }
      if (r.minCardinality > r.maxCardinality) {
        issues.push({
          level: "error",
          code: "INVALID_CARDINALITY",
          message: `min (${r.minCardinality}) > max (${r.maxCardinality})`,
          relationshipId: r.id,
        });
      }
      if (r.minCardinality < 0 || r.maxCardinality < 0) {
        issues.push({
          level: "error",
          code: "NEGATIVE_CARDINALITY",
          message: "Cardinality cannot be negative",
          relationshipId: r.id,
        });
      }
      if (r.relationshipType === "ONE_TO_ONE" && (r.minCardinality !== 1 || r.maxCardinality !== 1)) {
        issues.push({
          level: "warning",
          code: "ONE_TO_ONE_CARDINALITY",
          message: "1:1 relationships should have min=max=1",
          relationshipId: r.id,
        });
      }
    });

    const cycles = detectCycles(schema);
    cycles.forEach((cycle) => {
      const names = cycle
        .map((id) => schema.tables.find((t) => t.id === id)?.name ?? id)
        .join(" → ");
      issues.push({
        level: "warning",
        code: "CIRCULAR_DEPENDENCY",
        message: `Circular dependency: ${names}. Will require deferred FK assignment during generation.`,
      });
    });

    return { valid: issues.filter((i) => i.level === "error").length === 0, issues };
  }, [schema]);
}
