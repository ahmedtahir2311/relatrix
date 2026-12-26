import { BadRequestException, Injectable } from '@nestjs/common';
import type { ImportSchemaDto } from '@relatrix/contracts';
import { ConnectionsService } from '../../connections';
import type { FullSchemaRow } from '../schema.presenter';
import { SchemasService } from '../schemas.service';
import { SchemaVersionsService } from '../versions/schema-versions.service';
import { designFromDatabase } from './design-from-database';

@Injectable()
export class SchemaImportService {
  constructor(
    private readonly connections: ConnectionsService,
    private readonly schemas: SchemasService,
    private readonly versions: SchemaVersionsService,
  ) {}

  async import(userId: string, dto: ImportSchemaDto): Promise<{ schema: FullSchemaRow; notes: string[] }> {
    const connection = await this.connections.find(dto.connectionId, userId);
    const { notes, ...design } = designFromDatabase(await this.connections.readTables(connection));
    if (design.tables.length === 0) {
      throw new BadRequestException(['This database has no tables to import.', ...notes].join(' '));
    }
    const schema = await this.schemas.createWith(userId, { name: dto.name, ...design });
    await this.versions.keepDesign(schema, {
      reason: 'imported',
      label: `Imported from ${connection.row.name}`,
      databaseKey: connection.databaseKey,
    });
    return { schema, notes };
  }
}
