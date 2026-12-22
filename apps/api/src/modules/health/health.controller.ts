import { Controller, Get, Logger } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { DrizzleService } from '../../database/drizzle.service';
import { RedisService } from '../../redis/redis.service';
import { Public } from '../../common/auth/public.decorator';

interface CheckResult {
  status: 'ok' | 'error';
  latencyMs: number;
}

interface HealthResponse {
  status: 'ok' | 'degraded';
  checks: {
    database: CheckResult;
    redis: CheckResult;
  };
  uptimeSeconds: number;
  timestamp: string;
}

@SkipThrottle()
@ApiTags('health')
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(
    private readonly drizzle: DrizzleService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Service health check' })
  async check(): Promise<HealthResponse> {
    const [database, redis] = await Promise.all([this.checkDb(), this.checkRedis()]);

    const status = database.status === 'ok' && redis.status === 'ok' ? 'ok' : 'degraded';

    return {
      status,
      checks: { database, redis },
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  private async checkDb(): Promise<CheckResult> {
    try {
      const latencyMs = await this.drizzle.ping();
      return { status: 'ok', latencyMs };
    } catch (err) {
      // The route is public: error text (hosts, ports, user names) goes to
      // the log, not to the caller
      this.logger.warn(`Database health check failed: ${(err as Error).message}`);
      return { status: 'error', latencyMs: -1 };
    }
  }

  private async checkRedis(): Promise<CheckResult> {
    try {
      const latencyMs = await this.redis.ping();
      return { status: 'ok', latencyMs };
    } catch (err) {
      this.logger.warn(`Redis health check failed: ${(err as Error).message}`);
      return { status: 'error', latencyMs: -1 };
    }
  }
}
