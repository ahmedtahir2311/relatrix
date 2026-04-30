"use client";

import { useMemo } from "react";
import type { Schema, ValidationIssue, ValidationResult } from "@/types/schema.types";

export function useSchemaValidation(schema: Schema | null | undefined): ValidationResult {
  return useMemo(() => {
    if (!schema) return { valid: true, issues: [] };
    const issues: ValidationIssue[] = [];

    schema.tables.forEach((t) => {
      if (!t.columns.some((c) => c.isPrimaryKey)) {
        issues.push({
          level: "error",
          code: "MISSING_PK",
          message: `Table "${t.name}" has no primary key`,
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
      if (r.minCardinality > r.maxCardinality) {
        issues.push({
          level: "error",
          code: "INVALID_CARDINALITY",
          message: `min (${r.minCardinality}) > max (${r.maxCardinality})`,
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

    return { valid: issues.filter((i) => i.level === "error").length === 0, issues };
  }, [schema]);
}
