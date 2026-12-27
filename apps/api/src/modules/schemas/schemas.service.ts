import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, ilike, inArray, ne, notInArray, sql } from 'drizzle-orm';
import { DrizzleService, type DbTransaction } from '../../database/drizzle.service';
import {
  schemas,
  tables,
  columns,
  relationships,
} from '../../database/schema';
import { Paginated } from '../../common/paginated';
import { codeFiles, findCircularDependencies } from '@relatrix/engine';
import {
  canReference,
  buildTemplate,
  replaceSchemaSchema,
  type RecipeFile,
  type SchemaCodeDto,
  type CreateColumnDto,
  type CreateRelationshipDto,
  type CreateSchemaDto,
  type CreateTableDto,
  type QuerySchemasDto,
  type ReplaceSchemaDto,
  type UpdateColumnDto,
  type UpdateRelationshipDto,
  type UpdateSchemaDto,
  type UpdateTableDto,
  type ValidationIssue,
  type ValidationResult,
} from '@relatrix/contracts';
import type { FullSchemaRow, SchemaSummaryRow } from './schema.presenter';

/** Makes LIKE's wildcards (% and _) match only themselves. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

@Injectable()
export class SchemasService {
  constructor(private readonly db: DrizzleService) {}

  // ── Schema CRUD ────────────────────────────────────────────────────────────

  /** With `only`, no others are listed or counted. */
  async list(userId: string, query: QuerySchemasDto, only?: string[]): Promise<Paginated<SchemaSummaryRow>> {
    const { offset, limit, search } = query;

    const conditions = [eq(schemas.userId, userId)];
    if (search) conditions.push(ilike(schemas.name, `%${escapeLike(search)}%`));
    if (only) conditions.push(inArray(schemas.id, only));
    const where = and(...conditions);

    const [rows, [{ total }]] = await Promise.all([
      this.db.db
        .select({
          id: schemas.id,
          name: schemas.name,
          description: schemas.description,
          version: schemas.version,
          createdAt: schemas.createdAt,
          updatedAt: schemas.updatedAt,
          // Written out in full: Drizzle renders ${schemas.id} as a bare "id",
          // which inside these subqueries would mean the inner table's id.
          tableCount: sql<number>`(
            SELECT COUNT(*)::int FROM tables t WHERE t.schema_id = "schemas"."id"
          )`,
          relationshipCount: sql<number>`(
            SELECT COUNT(*)::int FROM relationships r WHERE r.schema_id = "schemas"."id"
          )`,
        })
        .from(schemas)
        .where(where)
        .orderBy(asc(schemas.createdAt))
        .limit(limit)
        .offset(offset),

      this.db.db
        .select({ total: sql<number>`COUNT(*)::int` })
        .from(schemas)
        .where(where),
    ]);

    return new Paginated(rows, { total, offset, limit });
  }

  async getFullSchema(id: string, userId: string) {
    await this.assertOwnership(id, userId);
    return this.buildFullSchema(id);
  }

  async create(userId: string, dto: CreateSchemaDto) {
    const design = dto.template ? buildTemplate(dto.template) : dto.design;
    if (design) return this.createWith(userId, replaceSchemaSchema.parse({ name: dto.name, description: dto.description, ...design }));
    const [schema] = await this.db.db
      .insert(schemas)
      .values({ userId, name: dto.name, description: dto.description ?? null })
      .returning();

    return this.buildFullSchema(schema.id);
  }

  /** A new schema that has its tables from the start. */
  async createWith(userId: string, dto: ReplaceSchemaDto): Promise<FullSchemaRow> {
    const { id } = await this.create(userId, { name: dto.name, description: dto.description });
    try {
      return await this.replace(id, userId, dto);
    } catch (err) {
      await this.db.db.delete(schemas).where(eq(schemas.id, id));
      throw err;
    }
  }

  async update(id: string, userId: string, dto: UpdateSchemaDto) {
    await this.assertOwnership(id, userId);

    await this.db.db
      .update(schemas)
      .set({
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        updatedAt: new Date(),
      })
      .where(eq(schemas.id, id));

    return this.buildFullSchema(id);
  }

  async replace(id: string, userId: string, dto: ReplaceSchemaDto) {
    await this.assertOwnership(id, userId);

    await this.db.db.transaction(async (tx) => {
      // 1 — update schema metadata + bump version
      await tx
        .update(schemas)
        .set({
          name: dto.name,
          description: dto.description ?? null,
          version: sql`${schemas.version} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(schemas.id, id));

      const incomingTableIds = dto.tables.map((t) => t.id);
      const allIncomingColumns = dto.tables.flatMap((t) =>
        t.columns.map((c) => ({ ...c, tableId: t.id })),
      );
      const incomingRelIds = dto.relationships.map((r) => r.id);

      // The upserts below match rows by id alone, so an id that already
      // belongs to another schema would overwrite that schema's row. Refuse
      // the whole save if any id is someone else's, and check that every
      // relationship points at tables and columns in this payload.
      await this.assertReplaceIdsBelongTo(tx, id, dto);

      // 2 — upsert tables
      if (dto.tables.length > 0) {
        await tx
          .insert(tables)
          .values(dto.tables.map((t) => ({ id: t.id, schemaId: id, name: t.name, displayName: t.displayName, color: t.color, positionX: t.positionX, positionY: t.positionY })))
          .onConflictDoUpdate({
            target: tables.id,
            set: {
              name: sql`excluded.name`,
              displayName: sql`excluded.display_name`,
              color: sql`excluded.color`,
              positionX: sql`excluded.position_x`,
              positionY: sql`excluded.position_y`,
              updatedAt: new Date(),
            },
          });
      }

      // 3 — delete removed tables (cascades columns & relationships)
      if (incomingTableIds.length > 0) {
        await tx.delete(tables).where(
          and(eq(tables.schemaId, id), notInArray(tables.id, incomingTableIds)),
        );
      } else {
        await tx.delete(tables).where(eq(tables.schemaId, id));
      }

      // 4 — delete removed columns (cascades their relationships)
      if (incomingTableIds.length > 0) {
        const incomingColumnIds = allIncomingColumns.map((c) => c.id);
        await tx.delete(columns).where(
          and(
            inArray(columns.tableId, incomingTableIds),
            incomingColumnIds.length > 0 ? notInArray(columns.id, incomingColumnIds) : undefined,
          ),
        );
      }

      // 5 — upsert columns
      if (allIncomingColumns.length > 0) {
        await tx
          .insert(columns)
          .values(allIncomingColumns.map((c) => ({
            id: c.id,
            tableId: c.tableId,
            name: c.name,
            dataType: c.dataType,
            isPrimaryKey: c.isPrimaryKey,
            isNullable: c.isNullable,
            isUnique: c.isUnique,
            isForeignKey: c.isForeignKey,
            defaultValue: c.defaultValue ?? null,
            fakerProvider: c.fakerProvider ?? null,
            position: c.position,
          })))
          .onConflictDoUpdate({
            target: columns.id,
            set: {
              tableId: sql`excluded.table_id`,
              name: sql`excluded.name`,
              dataType: sql`excluded.data_type`,
              isPrimaryKey: sql`excluded.is_primary_key`,
              isNullable: sql`excluded.is_nullable`,
              isUnique: sql`excluded.is_unique`,
              isForeignKey: sql`excluded.is_foreign_key`,
              defaultValue: sql`excluded.default_value`,
              fakerProvider: sql`excluded.faker_provider`,
              position: sql`excluded.position`,
              updatedAt: new Date(),
            },
          });
      }

      // 6 — upsert relationships
      if (dto.relationships.length > 0) {
        await tx
          .insert(relationships)
          .values(dto.relationships.map((r) => ({ ...r, schemaId: id })))
          .onConflictDoUpdate({
            target: relationships.id,
            set: {
              sourceTableId: sql`excluded.source_table_id`,
              sourceColumnId: sql`excluded.source_column_id`,
              targetTableId: sql`excluded.target_table_id`,
              targetColumnId: sql`excluded.target_column_id`,
              relationshipType: sql`excluded.relationship_type`,
              minCardinality: sql`excluded.min_cardinality`,
              maxCardinality: sql`excluded.max_cardinality`,
              onDelete: sql`excluded.on_delete`,
              updatedAt: new Date(),
            },
          });
      }

      // 7 — delete removed relationships
      if (incomingRelIds.length > 0) {
        await tx.delete(relationships).where(
          and(eq(relationships.schemaId, id), notInArray(relationships.id, incomingRelIds)),
        );
      } else {
        await tx.delete(relationships).where(eq(relationships.schemaId, id));
      }
    });

    return this.buildFullSchema(id);
  }

  async delete(id: string, userId: string): Promise<{ id: string }> {
    await this.assertOwnership(id, userId);
    await this.db.db.delete(schemas).where(eq(schemas.id, id));
    return { id };
  }

  async code(id: string, userId: string, { format, dialect }: SchemaCodeDto): Promise<RecipeFile[]> {
    return codeFiles(format, await this.getFullSchema(id, userId), dialect);
  }

  async validate(id: string, userId: string): Promise<ValidationResult> {
    await this.assertOwnership(id, userId);
    const schema = await this.buildFullSchema(id);
    // Issue codes match the web app's client-side validator
    // (apps/web/src/hooks/use-schema-validation.ts), so the two can't
    // disagree on what the same issue is called.
    const issues: ValidationIssue[] = [];

    const tableNames = new Set<string>();

    for (const table of schema.tables) {
      // Duplicate table names
      if (tableNames.has(table.name)) {
        issues.push({ level: 'error', code: 'DUPLICATE_TABLE_NAME', message: `Duplicate table name: "${table.name}"`, tableId: table.id });
      }
      tableNames.add(table.name);

      // Empty table
      if (table.columns.length === 0) {
        issues.push({ level: 'warning', code: 'EMPTY_TABLE', message: `Table "${table.displayName}" has no columns`, tableId: table.id });
        continue;
      }

      // Primary key check
      const pkCount = table.columns.filter((c) => c.isPrimaryKey).length;
      if (pkCount === 0) {
        issues.push({ level: 'error', code: 'MISSING_PK', message: `Table "${table.displayName}" has no primary key`, tableId: table.id });
      } else if (pkCount > 1) {
        issues.push({ level: 'warning', code: 'COMPOSITE_PK', message: `Table "${table.displayName}" has ${pkCount} primary key columns`, tableId: table.id });
      }

      // Duplicate column names
      const colNames = new Set<string>();
      for (const col of table.columns) {
        if (colNames.has(col.name)) {
          issues.push({ level: 'error', code: 'DUPLICATE_COLUMN', message: `Duplicate column name "${col.name}" in table "${table.displayName}"`, tableId: table.id, columnId: col.id });
        }
        colNames.add(col.name);
      }
    }

    // Relationship validity
    const tableIndex = new Map(schema.tables.map((t) => [t.id, t]));
    for (const rel of schema.relationships) {
      const src = tableIndex.get(rel.sourceTableId);
      const tgt = tableIndex.get(rel.targetTableId);
      if (!src || !tgt) {
        issues.push({ level: 'error', code: 'ORPHAN_RELATIONSHIP', message: 'Relationship references a non-existent table', relationshipId: rel.id });
        continue;
      }
      const srcCol = src.columns.find((c) => c.id === rel.sourceColumnId);
      const tgtCol = tgt.columns.find((c) => c.id === rel.targetColumnId);
      if (!srcCol || !tgtCol) {
        issues.push({ level: 'error', code: 'INVALID_RELATIONSHIP_COLUMN', message: `Relationship between "${src.displayName}" → "${tgt.displayName}" references a missing column`, relationshipId: rel.id });
        continue;
      }

      // Generated DDL always does ALTER TABLE <source> ... FOREIGN KEY (srcCol)
      // REFERENCES <target>(tgtCol) — see sql-builder — so target is the
      // referenced/parent side and must be the one carrying the primary key.
      if (!canReference(srcCol.dataType, tgtCol.dataType)) {
        issues.push({
          level: 'error',
          code: 'FK_TYPE_MISMATCH',
          message: `FK type mismatch: ${src.displayName}.${srcCol.name} (${srcCol.dataType}) → ${tgt.displayName}.${tgtCol.name} (${tgtCol.dataType})`,
          relationshipId: rel.id,
        });
      }
      if (!tgtCol.isPrimaryKey) {
        issues.push({
          level: 'warning',
          code: 'FK_NOT_PK',
          message: `${tgt.displayName}.${tgtCol.name} is referenced as a parent but is not a primary key`,
          relationshipId: rel.id,
        });
      }
      if (rel.minCardinality > rel.maxCardinality) {
        issues.push({ level: 'error', code: 'INVALID_CARDINALITY', message: `min (${rel.minCardinality}) > max (${rel.maxCardinality})`, relationshipId: rel.id });
      }
      if (rel.minCardinality < 0 || rel.maxCardinality < 0) {
        issues.push({ level: 'error', code: 'NEGATIVE_CARDINALITY', message: 'Cardinality cannot be negative', relationshipId: rel.id });
      }
      if (rel.relationshipType === 'ONE_TO_ONE' && (rel.minCardinality !== 1 || rel.maxCardinality !== 1)) {
        issues.push({ level: 'warning', code: 'ONE_TO_ONE_CARDINALITY', message: '1:1 relationships should have min=max=1', relationshipId: rel.id });
      }
    }

    for (const cycle of findCircularDependencies(schema.tables, schema.relationships)) {
      const names = cycle.map((tid) => tableIndex.get(tid)?.displayName ?? tid).join(' → ');
      issues.push({
        level: 'warning',
        code: 'CIRCULAR_DEPENDENCY',
        message: `Circular dependency: ${names}. Will require deferred FK assignment during generation.`,
      });
    }

    return { valid: issues.filter((i) => i.level === 'error').length === 0, issues };
  }

  // ── Tables ─────────────────────────────────────────────────────────────────

  async addTable(schemaId: string, userId: string, dto: CreateTableDto) {
    await this.assertOwnership(schemaId, userId);
    await this.db.db.transaction(async (tx) => {
      const [table] = await tx
        .insert(tables)
        .values({
          schemaId,
          name: dto.name,
          displayName: dto.displayName ?? dto.name,
          color: dto.color,
          positionX: dto.positionX,
          positionY: dto.positionY,
        })
        .returning({ id: tables.id });
      if (dto.columns.length > 0) {
        await tx.insert(columns).values(dto.columns.map((c) => ({ ...c, tableId: table.id })));
      }
    });
    await this.bumpVersion(schemaId);
    return this.buildFullSchema(schemaId);
  }

  async updateTable(schemaId: string, tableId: string, userId: string, dto: UpdateTableDto) {
    await this.assertOwnership(schemaId, userId);
    const updated = await this.db.db
      .update(tables)
      .set({ ...dto, updatedAt: new Date() })
      .where(and(eq(tables.id, tableId), eq(tables.schemaId, schemaId)))
      .returning({ id: tables.id });
    if (updated.length === 0) throw new NotFoundException('Table not found');
    await this.bumpVersion(schemaId);
    return this.buildFullSchema(schemaId);
  }

  async deleteTable(schemaId: string, tableId: string, userId: string) {
    await this.assertOwnership(schemaId, userId);
    const deleted = await this.db.db
      .delete(tables)
      .where(and(eq(tables.id, tableId), eq(tables.schemaId, schemaId)))
      .returning({ id: tables.id });
    if (deleted.length === 0) throw new NotFoundException('Table not found');
    await this.bumpVersion(schemaId);
    return this.buildFullSchema(schemaId);
  }

  // ── Columns ────────────────────────────────────────────────────────────────

  async addColumn(schemaId: string, userId: string, dto: CreateColumnDto) {
    await this.assertOwnership(schemaId, userId);
    await this.assertTableInSchema(schemaId, dto.tableId);
    await this.db.db.insert(columns).values({
      tableId: dto.tableId,
      name: dto.name,
      dataType: dto.dataType,
      isPrimaryKey: dto.isPrimaryKey,
      isNullable: dto.isNullable,
      isUnique: dto.isUnique,
      isForeignKey: dto.isForeignKey,
      defaultValue: dto.defaultValue ?? null,
      fakerProvider: dto.fakerProvider ?? null,
      position: dto.position,
    });
    await this.bumpVersion(schemaId);
    return this.buildFullSchema(schemaId);
  }

  async updateColumn(schemaId: string, columnId: string, userId: string, dto: UpdateColumnDto) {
    await this.assertOwnership(schemaId, userId);
    const updated = await this.db.db
      .update(columns)
      .set({ ...dto, updatedAt: new Date() })
      .where(and(eq(columns.id, columnId), this.columnInSchema(schemaId)))
      .returning({ id: columns.id });
    if (updated.length === 0) throw new NotFoundException('Column not found');
    await this.bumpVersion(schemaId);
    return this.buildFullSchema(schemaId);
  }

  async deleteColumn(schemaId: string, columnId: string, userId: string) {
    await this.assertOwnership(schemaId, userId);
    const deleted = await this.db.db
      .delete(columns)
      .where(and(eq(columns.id, columnId), this.columnInSchema(schemaId)))
      .returning({ id: columns.id });
    if (deleted.length === 0) throw new NotFoundException('Column not found');
    await this.bumpVersion(schemaId);
    return this.buildFullSchema(schemaId);
  }

  // ── Relationships ──────────────────────────────────────────────────────────

  async addRelationship(schemaId: string, userId: string, dto: CreateRelationshipDto) {
    await this.assertOwnership(schemaId, userId);
    await this.assertEndpointsInSchema(schemaId, dto);
    await this.db.db.insert(relationships).values({ ...dto, schemaId });
    await this.bumpVersion(schemaId);
    return this.buildFullSchema(schemaId);
  }

  async updateRelationship(schemaId: string, relId: string, userId: string, dto: UpdateRelationshipDto) {
    await this.assertOwnership(schemaId, userId);
    const [existing] = await this.db.db
      .select()
      .from(relationships)
      .where(and(eq(relationships.id, relId), eq(relationships.schemaId, schemaId)))
      .limit(1);
    if (!existing) throw new NotFoundException('Relationship not found');
    // Check the endpoints as they will be after the patch
    await this.assertEndpointsInSchema(schemaId, {
      sourceTableId: dto.sourceTableId ?? existing.sourceTableId,
      sourceColumnId: dto.sourceColumnId ?? existing.sourceColumnId,
      targetTableId: dto.targetTableId ?? existing.targetTableId,
      targetColumnId: dto.targetColumnId ?? existing.targetColumnId,
    });
    await this.db.db
      .update(relationships)
      .set({ ...dto, updatedAt: new Date() })
      .where(and(eq(relationships.id, relId), eq(relationships.schemaId, schemaId)));
    await this.bumpVersion(schemaId);
    return this.buildFullSchema(schemaId);
  }

  async deleteRelationship(schemaId: string, relId: string, userId: string) {
    await this.assertOwnership(schemaId, userId);
    const deleted = await this.db.db
      .delete(relationships)
      .where(and(eq(relationships.id, relId), eq(relationships.schemaId, schemaId)))
      .returning({ id: relationships.id });
    if (deleted.length === 0) throw new NotFoundException('Relationship not found');
    await this.bumpVersion(schemaId);
    return this.buildFullSchema(schemaId);
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  async assertOwnership(schemaId: string, userId: string) {
    const [schema] = await this.db.db
      .select({ id: schemas.id, userId: schemas.userId })
      .from(schemas)
      .where(eq(schemas.id, schemaId))
      .limit(1);

    if (!schema) throw new NotFoundException('Schema not found');
    if (schema.userId !== userId) throw new ForbiddenException('Access denied');
    return schema;
  }

  /** Matches columns whose table is in the schema. */
  private columnInSchema(schemaId: string) {
    return inArray(
      columns.tableId,
      this.db.db.select({ id: tables.id }).from(tables).where(eq(tables.schemaId, schemaId)),
    );
  }

  private async assertTableInSchema(schemaId: string, tableId: string) {
    const [table] = await this.db.db
      .select({ id: tables.id })
      .from(tables)
      .where(and(eq(tables.id, tableId), eq(tables.schemaId, schemaId)))
      .limit(1);
    if (!table) throw new NotFoundException('Table not found');
  }

  /** Both ends of a relationship must be tables of this schema, and each column must belong to its table. */
  private async assertEndpointsInSchema(
    schemaId: string,
    ends: { sourceTableId: string; sourceColumnId: string; targetTableId: string; targetColumnId: string },
  ) {
    const columnIds = [...new Set([ends.sourceColumnId, ends.targetColumnId])];
    const found = await this.db.db
      .select({ columnId: columns.id, tableId: columns.tableId })
      .from(columns)
      .innerJoin(tables, eq(tables.id, columns.tableId))
      .where(and(inArray(columns.id, columnIds), eq(tables.schemaId, schemaId)));
    const tableOf = new Map(found.map((r) => [r.columnId, r.tableId]));

    if (
      tableOf.get(ends.sourceColumnId) !== ends.sourceTableId ||
      tableOf.get(ends.targetColumnId) !== ends.targetTableId
    ) {
      throw new BadRequestException('Relationship must connect columns of tables in this schema');
    }
  }

  private async assertReplaceIdsBelongTo(tx: DbTransaction, schemaId: string, dto: ReplaceSchemaDto) {
    const refused = new BadRequestException(
      'The save refers to tables, columns or relationships that are not part of this schema',
    );

    const tableIds = dto.tables.map((t) => t.id);
    const columnIds = dto.tables.flatMap((t) => t.columns.map((c) => c.id));
    const relIds = dto.relationships.map((r) => r.id);

    if (tableIds.length > 0) {
      const foreign = await tx
        .select({ id: tables.id })
        .from(tables)
        .where(and(inArray(tables.id, tableIds), ne(tables.schemaId, schemaId)))
        .limit(1);
      if (foreign.length > 0) throw refused;
    }

    if (columnIds.length > 0) {
      const foreign = await tx
        .select({ id: columns.id })
        .from(columns)
        .innerJoin(tables, eq(tables.id, columns.tableId))
        .where(and(inArray(columns.id, columnIds), ne(tables.schemaId, schemaId)))
        .limit(1);
      if (foreign.length > 0) throw refused;
    }

    if (relIds.length > 0) {
      const foreign = await tx
        .select({ id: relationships.id })
        .from(relationships)
        .where(and(inArray(relationships.id, relIds), ne(relationships.schemaId, schemaId)))
        .limit(1);
      if (foreign.length > 0) throw refused;
    }

    // Relationships may only point at tables and columns sent in this save
    const tableOfColumn = new Map(dto.tables.flatMap((t) => t.columns.map((c) => [c.id, t.id] as const)));
    for (const r of dto.relationships) {
      if (
        tableOfColumn.get(r.sourceColumnId) !== r.sourceTableId ||
        tableOfColumn.get(r.targetColumnId) !== r.targetTableId
      ) {
        throw new BadRequestException('Relationship must connect columns of tables in this schema');
      }
    }
  }

  private async bumpVersion(schemaId: string) {
    await this.db.db
      .update(schemas)
      .set({ version: sql`${schemas.version} + 1`, updatedAt: new Date() })
      .where(eq(schemas.id, schemaId));
  }

  private async buildFullSchema(schemaId: string): Promise<FullSchemaRow> {
    const schema = await this.db.db.query.schemas.findFirst({
      where: (s, { eq: e }) => e(s.id, schemaId),
      with: {
        tables: {
          with: {
            columns: { orderBy: (col, { asc: a }) => [a(col.position)] },
          },
        },
        relationships: true,
      },
    });

    if (!schema) throw new NotFoundException('Schema not found');
    return schema;
  }
}
