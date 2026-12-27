export interface TopoSortTable {
  id: string;
}

export interface TopoSortRelationship {
  sourceTableId: string;
  targetTableId: string;
  relationshipType?: string;
}

/**
 * Kahn's algorithm — parent tables (referenced by FK) come first. Shared by
 * the generation engine (row insert order) and the migration SQL builders
 * (CREATE TABLE order), since both need the same "referenced before
 * referencing" ordering.
 */
export function topologicalSortTables<T extends TopoSortTable>(
  tables: T[],
  relationships: TopoSortRelationship[],
): T[] {
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const t of tables) {
    inDegree.set(t.id, 0);
    adj.set(t.id, []);
  }

  for (const rel of relationships) {
    if (rel.sourceTableId === rel.targetTableId) continue; // skip self-refs
    if (!inDegree.has(rel.sourceTableId) || !inDegree.has(rel.targetTableId)) continue; // broken link
    // targetTable provides a value that sourceTable references → target must come first
    adj.get(rel.targetTableId)?.push(rel.sourceTableId);
    inDegree.set(rel.sourceTableId, (inDegree.get(rel.sourceTableId) ?? 0) + 1);
  }

  const queue = [...inDegree.entries()].filter(([, d]) => d === 0).map(([id]) => id);
  const sorted: string[] = [];

  while (queue.length > 0) {
    const id = queue.shift()!;
    sorted.push(id);
    for (const dep of adj.get(id) ?? []) {
      const newDeg = (inDegree.get(dep) ?? 1) - 1;
      inDegree.set(dep, newDeg);
      if (newDeg === 0) queue.push(dep);
    }
  }

  const tableMap = new Map(tables.map((t) => [t.id, t]));
  // Tables not in sorted (cycle participants) go at the end — shouldn't
  // happen with valid FK schemas, but keeps the output total either way.
  const remaining = tables.filter((t) => !sorted.includes(t.id));
  return [...sorted.map((id) => tableMap.get(id)!), ...remaining];
}

/**
 * Finds FK dependency cycles (parent → child edges, same direction as
 * topologicalSortTables) — a schema with one of these can't be fully
 * topologically sorted, so generation/migration will fall back to deferred
 * FK assignment for the tables involved. Used by SchemasService.validate()
 * to surface a CIRCULAR_DEPENDENCY warning up front instead of only finding
 * out during generation.
 */
export function findCircularDependencies<T extends TopoSortTable>(
  tables: T[],
  relationships: TopoSortRelationship[],
): string[][] {
  const adj = new Map<string, string[]>();
  tables.forEach((t) => adj.set(t.id, []));

  relationships.forEach((rel) => {
    if (rel.relationshipType === 'MANY_TO_MANY') return;
    if (rel.sourceTableId === rel.targetTableId) return;
    adj.get(rel.targetTableId)?.push(rel.sourceTableId);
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

  tables.forEach((t) => {
    if (!visited.has(t.id)) dfs(t.id);
  });

  return cycles;
}
