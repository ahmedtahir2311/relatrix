import { Module } from '@nestjs/common';
import { ConnectionsModule } from '../connections';
import { SchemaImportController } from './import/schema-import.controller';
import { SchemaImportService } from './import/schema-import.service';
import { SchemasController } from './schemas.controller';
import { SchemasService } from './schemas.service';
import { SchemaVersionsController } from './versions/schema-versions.controller';
import { SchemaVersionsService } from './versions/schema-versions.service';

@Module({
  imports: [ConnectionsModule],
  providers: [SchemasService, SchemaVersionsService, SchemaImportService],
  controllers: [SchemaImportController, SchemaVersionsController, SchemasController],
  exports: [SchemasService, SchemaVersionsService],
})
export class SchemasModule {}
