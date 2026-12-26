import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { MAX_VERSIONS, type ReplaceSchemaDto, type VersionReason } from '@relatrix/contracts';
import { DrizzleService } from '../../../database/drizzle.service';
import { schemaVersions, type SchemaVersion } from '../../../database/schema';
import type { FullSchemaRow } from '../schema.presenter';
import { SchemasService } from '../schemas.service';

export type SchemaVersionRow = Omit<SchemaVersion, 'design' | 'databaseKey' | 'schemaId'> & { tableCount: number };

const SUMMARY = {
  id: schemaVersions.id,
  version: schemaVersions.version,
  reason: schemaVersions.reason,
  label: schemaVersions.label,
  createdAt: schemaVersions.createdAt,
  tableCount: sql<number>`jsonb_array_length(${schemaVersions.design} -> 'tables')`,
} as const;

/** Past states of a design. Every method checks that the schema is the user's. */
@Injectable()
export class SchemaVersionsService {
  constructor(
    private readonly db: DrizzleService,
    private readonly schemas: SchemasService,
  ) {}

  async list(schemaId: string, userId: string): Promise<SchemaVersionRow[]> {
    await this.schemas.assertOwnership(schemaId, userId);
    return this.db.db
      .select(SUMMARY)
      .from(schemaVersions)
      .where(eq(schemaVersions.schemaId, schemaId))
      .orderBy(desc(schemaVersions.createdAt));
  }

  /** Keeps the design as it is now. */
  async keep(
    schemaId: string,
    userId: string,
    version: { reason: VersionReason; label: string; databaseKey?: string },
  ): Promise<SchemaVersionRow> {
    return this.keepDesign(await this.schemas.getFullSchema(schemaId, userId), version);
  }

  /** Keeps a design the caller has loaded for its user, whatever has changed since. */
  async keepDesign(
    schema: FullSchemaRow,
    version: { reason: VersionReason; label: string; databaseKey?: string },
  ): Promise<SchemaVersionRow> {
    const [{ id }] = await this.db.db
      .insert(schemaVersions)
      .values({ schemaId: schema.id, version: schema.version, design: toDesignJson(schema), ...version })
      .returning({ id: schemaVersions.id });
    await this.prune(schema.id);
    const [row] = await this.db.db.select(SUMMARY).from(schemaVersions).where(eq(schemaVersions.id, id));
    return row;
  }

  async getDesign(schemaId: string, versionId: string, userId: string): Promise<{ label: string; design: ReplaceSchemaDto }> {
    await this.schemas.assertOwnership(schemaId, userId);
    const [row] = await this.db.db
      .select({ label: schemaVersions.label, design: schemaVersions.design })
      .from(schemaVersions)
      .where(and(eq(schemaVersions.id, versionId), eq(schemaVersions.schemaId, schemaId)))
      .limit(1);
    if (!row) throw new NotFoundException('Version not found');
    return row;
  }

  /** The design as it was when it last matched this database. */
  async lastApplied(schemaId: string, userId: string, databaseKey: string): Promise<ReplaceSchemaDto | undefined> {
    await this.schemas.assertOwnership(schemaId, userId);
    const [row] = await this.db.db
      .select({ design: schemaVersions.design })
      .from(schemaVersions)
      .where(and(eq(schemaVersions.schemaId, schemaId), eq(schemaVersions.databaseKey, databaseKey)))
      .orderBy(desc(schemaVersions.createdAt))
      .limit(1);
    return row?.design;
  }

  /** Puts the design back, after keeping the one it replaces. */
  async restore(schemaId: string, versionId: string, userId: string): Promise<FullSchemaRow> {
    const { label, design } = await this.getDesign(schemaId, versionId, userId);
    await this.keep(schemaId, userId, { reason: 'restored', label: `Before going back to ${label}` });
    return this.schemas.replace(schemaId, userId, design);
  }

  /** Drops the oldest, but never the last one that matched a database: updating it needs that. */
  private async prune(schemaId: string): Promise<void> {
    await this.db.db.execute(sql`
      DELETE FROM schema_versions WHERE schema_id = ${schemaId}
        AND id NOT IN (SELECT id FROM schema_versions WHERE schema_id = ${schemaId} ORDER BY created_at DESC LIMIT ${MAX_VERSIONS})
        AND id NOT IN (
          SELECT DISTINCT ON (database_key) id FROM schema_versions
          WHERE schema_id = ${schemaId} AND database_key IS NOT NULL ORDER BY database_key, created_at DESC)`);
  }
}

function toDesignJson(schema: FullSchemaRow): ReplaceSchemaDto {
  return {
    name: schema.name,
    description: schema.description,
    tables: schema.tables.map((t) => ({
      id: t.id, name: t.name, displayName: t.displayName, color: t.color, positionX: t.positionX, positionY: t.positionY,
      columns: t.columns.map((c) => ({
        id: c.id, name: c.name, dataType: c.dataType, isPrimaryKey: c.isPrimaryKey, isNullable: c.isNullable, isUnique: c.isUnique,
        isForeignKey: c.isForeignKey, defaultValue: c.defaultValue, fakerProvider: c.fakerProvider, position: c.position,
      })),
    })),
    relationships: schema.relationships.map((r) => ({
      id: r.id, sourceTableId: r.sourceTableId, sourceColumnId: r.sourceColumnId, targetTableId: r.targetTableId, targetColumnId: r.targetColumnId,
      relationshipType: r.relationshipType, minCardinality: r.minCardinality, maxCardinality: r.maxCardinality, onDelete: r.onDelete,
    })),
  };
}
