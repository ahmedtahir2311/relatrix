import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { BullModule } from '@nestjs/bullmq';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { DrizzleModule } from './database/drizzle.module';
import { RedisModule } from './redis/redis.module';
import { RedisService } from './redis/redis.service';
import { parseRedisConnection } from './redis/redis-connection';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { AccountModule } from './modules/account/account.module';
import { SchemasModule } from './modules/schemas/schemas.module';
import { ConnectionsModule } from './modules/connections/connections.module';
import { GenerationModule } from './modules/generation';
import { RecipesModule } from './modules/recipes/recipes.module';
import { IntegrationsModule } from './modules/integrations';
import { AssistantModule } from './modules/assistant/assistant.module';
import { AccessKeysModule } from './modules/access-keys';
import { ProposalsModule } from './modules/proposals';
import { McpModule } from './modules/mcp/mcp.module';
import { LabModule } from './modules/lab/lab.module';
import { MigrationModule } from './modules/migration/migration.module';
import { JwtAuthGuard } from './common/auth/jwt-auth.guard';
import { throttlers } from './common/security/throttler.config';
import { RedisThrottlerStorage } from './common/security/redis-throttler.storage';
import { env, isDev } from './config/env';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: env.LOG_LEVEL,
        transport: isDev ? { target: 'pino-pretty', options: { colorize: true } } : undefined,
        redact: ['req.headers.authorization', 'req.body.password', 'req.body.currentPassword', 'req.body.token'],
        serializers: {
          req: (req) => ({ method: req.method, url: req.url, id: req.id }),
          res: (res) => ({ statusCode: res.statusCode }),
        },
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redis: RedisService) => ({ throttlers, storage: new RedisThrottlerStorage(redis) }),
    }),
    BullModule.forRoot({ connection: parseRedisConnection(env.REDIS_URL) }),
    DrizzleModule,
    RedisModule,
    HealthModule,
    AuthModule,
    AccountModule,
    SchemasModule,
    ConnectionsModule,
    GenerationModule,
    MigrationModule,
    RecipesModule,
    IntegrationsModule,
    LabModule,
    AssistantModule,
    AccessKeysModule,
    ProposalsModule,
    McpModule,
  ],
  providers: [
    // Rate limiter runs first — fail fast before auth processing
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
