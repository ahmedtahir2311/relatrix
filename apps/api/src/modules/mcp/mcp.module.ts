import { Module } from '@nestjs/common';
import { AccessKeysModule } from '../access-keys';
import { ConnectionsModule } from '../connections';
import { GenerationModule } from '../generation';
import { ProposalsModule } from '../proposals';
import { SchemasModule } from '../schemas';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';

@Module({
  imports: [AccessKeysModule, SchemasModule, ProposalsModule, GenerationModule, ConnectionsModule],
  providers: [McpService],
  controllers: [McpController],
})
export class McpModule {}
