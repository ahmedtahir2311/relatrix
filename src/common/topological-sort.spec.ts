import { findCircularDependencies, topologicalSortTables } from './topological-sort';

const t = (id: string) => ({ id });

describe('topologicalSortTables', () => {
  it('returns parents before children', () => {
    const tables = [t('orders'), t('users')];
    const rels = [{ sourceTableId: 'orders', targetTableId: 'users' }];
    const sorted = topologicalSortTables(tables, rels).map((x) => x.id);
    expect(sorted.indexOf('users')).toBeLessThan(sorted.indexOf('orders'));
  });

  it('leaves unrelated tables in place and skips self-references', () => {
    const tables = [t('a'), t('b')];
    const rels = [{ sourceTableId: 'a', targetTableId: 'a' }];
    expect(topologicalSortTables(tables, rels).map((x) => x.id)).toHaveLength(2);
  });
});

describe('findCircularDependencies', () => {
  it('finds no cycles in a valid parent → child chain', () => {
    const tables = [t('a'), t('b'), t('c')];
    const rels = [
      { sourceTableId: 'b', targetTableId: 'a' },
      { sourceTableId: 'c', targetTableId: 'b' },
    ];
    expect(findCircularDependencies(tables, rels)).toHaveLength(0);
  });

  it('detects a direct two-table cycle', () => {
    const tables = [t('a'), t('b')];
    const rels = [
      { sourceTableId: 'a', targetTableId: 'b' },
      { sourceTableId: 'b', targetTableId: 'a' },
    ];
    expect(findCircularDependencies(tables, rels).length).toBeGreaterThan(0);
  });

  it('detects a longer cycle across three tables', () => {
    const tables = [t('a'), t('b'), t('c')];
    const rels = [
      { sourceTableId: 'a', targetTableId: 'b' },
      { sourceTableId: 'b', targetTableId: 'c' },
      { sourceTableId: 'c', targetTableId: 'a' },
    ];
    expect(findCircularDependencies(tables, rels).length).toBeGreaterThan(0);
  });

  it('ignores self-references', () => {
    const tables = [t('a')];
    const rels = [{ sourceTableId: 'a', targetTableId: 'a' }];
    expect(findCircularDependencies(tables, rels)).toHaveLength(0);
  });

  it('ignores MANY_TO_MANY edges (already resolved via a join table)', () => {
    const tables = [t('a'), t('b')];
    const rels = [
      { sourceTableId: 'a', targetTableId: 'b', relationshipType: 'MANY_TO_MANY' },
      { sourceTableId: 'b', targetTableId: 'a', relationshipType: 'MANY_TO_MANY' },
    ];
    expect(findCircularDependencies(tables, rels)).toHaveLength(0);
  });
});
