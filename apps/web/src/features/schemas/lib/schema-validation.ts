import { canReference } from "@relatrix/contracts";
import type {
  Schema,
  ValidationIssue,
  ValidationResult,
} from "@relatrix/contracts";

function detectCycles(schema: Schema): string[][] {
  const adj = new Map<string, string[]>();
  schema.tables.forEach((t) => adj.set(t.id, []));
  schema.relationships.forEach((r) => {
    if (r.relationshipType === "MANY_TO_MANY") return;
    // A row can point at another row of its own table; that orders nothing
    if (r.sourceTableId === r.targetTableId) return;
    // target = parent (referenced side), source = child (FK-holding side) —
    // edges point parent → child, the same direction generation/migration
    // ordering depends on, so a cycle here means those can't be sorted.
    adj.get(r.targetTableId)?.push(r.sourceTableId);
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

/**
 * The single source of truth for schema validation rules on the frontend.
 * Used by both useSchemaValidation (real-time, in the editor) and the MSW
 * mock's POST /schemas/:id/validate handler, so the two can never disagree
 * about what counts as an issue — they're the same code path.
 */
export function validateSchema(schema: Schema): ValidationResult {
  const issues: ValidationIssue[] = [];

  const tableNames = new Set<string>();
  schema.tables.forEach((t) => {
    if (tableNames.has(t.name)) {
      issues.push({
        level: "error",
        code: "DUPLICATE_TABLE_NAME",
        message: `Duplicate table name: "${t.name}"`,
        tableId: t.id,
      });
    }
    tableNames.add(t.name);

    if (t.columns.length === 0) {
      issues.push({
        level: "warning",
        code: "EMPTY_TABLE",
        message: `Table "${t.displayName}" has no columns`,
        tableId: t.id,
      });
      return;
    }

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
    if (!srcCol || !tgtCol) {
      issues.push({
        level: "error",
        code: "INVALID_RELATIONSHIP_COLUMN",
        message: `Relationship between "${src.name}" → "${tgt.name}" references a missing column`,
        relationshipId: r.id,
      });
      return;
    }
    if (!canReference(srcCol.dataType, tgtCol.dataType)) {
      issues.push({
        level: "error",
        code: "FK_TYPE_MISMATCH",
        message: `FK type mismatch: ${tgt.name}.${tgtCol.name} (${tgtCol.dataType}) → ${src.name}.${srcCol.name} (${srcCol.dataType})`,
        relationshipId: r.id,
      });
    }
    if (!tgtCol.isPrimaryKey) {
      issues.push({
        level: "warning",
        code: "FK_NOT_PK",
        message: `${tgt.name}.${tgtCol.name} is referenced as a parent but is not a primary key`,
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
}
