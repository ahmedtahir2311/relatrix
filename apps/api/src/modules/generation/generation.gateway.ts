import {
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { and, eq } from 'drizzle-orm';
import type { Namespace, Server, Socket } from 'socket.io';
import { env } from '../../config/env';
import { AccessTokenVerifier } from '../auth';
import { DrizzleService } from '../../database/drizzle.service';
import { generationJobs } from '../../database/schema';
import {
  GENERATION_EVENTS,
  GENERATION_NAMESPACE,
  jobSubscriptionSchema,
  type GenerationClientEvents,
  type GenerationCompletedPayload,
  type GenerationErrorPayload,
  type GenerationFailedPayload,
  type GenerationProgressPayload,
  type GenerationServerEvents,
  type GenerationSubscribedPayload,
} from '@relatrix/contracts';

type WsReply =
  | { event: typeof GENERATION_EVENTS.subscribed; data: GenerationSubscribedPayload }
  | { event: typeof GENERATION_EVENTS.error; data: GenerationErrorPayload };

/** Making the rows is the first 90% of a job; writing them somewhere is the rest. */
export function generatingPercent(rows: number, total: number): number {
  return Math.min(90, Math.round((rows / Math.max(total, 1)) * 90));
}

@WebSocketGateway({
  namespace: GENERATION_NAMESPACE,
  cors: {
    origin: env.CORS_ORIGINS.split(',').map((o) => o.trim()),
    credentials: true,
  },
})
export class GenerationGateway implements OnGatewayInit {
  @WebSocketServer() server!: Namespace<GenerationClientEvents, GenerationServerEvents>;

  constructor(
    private readonly tokens: AccessTokenVerifier,
    private readonly db: DrizzleService,
  ) {}

  afterInit(_server: Server) {
    this.server.use(async (socket: Socket, next) => {
      // Only from the auth payload: a token in the query string would land in
      // proxy and access logs
      const token: unknown = socket.handshake.auth?.token;

      if (typeof token !== 'string' || !token) return next(new Error('No authentication token provided'));

      try {
        // Same checks as HTTP requests: type, blacklist, user, token version
        const user = await this.tokens.verify(token);
        socket.data.userId = user.id;
        next();
      } catch {
        next(new Error('Invalid or expired token'));
      }
    });
  }

  @SubscribeMessage(GENERATION_EVENTS.subscribe)
  async handleSubscribe(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ): Promise<WsReply> {
    // The body comes straight from the client: check it before it reaches SQL
    const parsed = jobSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
      return { event: GENERATION_EVENTS.error, data: { message: 'Invalid job ID' } };
    }
    const jobId = parsed.data;
    const userId = socket.data.userId as string;

    const read = () =>
      this.db.db
        .select({
          status: generationJobs.status,
          rowsGenerated: generationJobs.rowsGenerated,
          rowsEstimated: generationJobs.rowsEstimated,
          errorInfo: generationJobs.errorInfo,
        })
        .from(generationJobs)
        .where(and(eq(generationJobs.id, jobId), eq(generationJobs.userId, userId)))
        .limit(1);

    if ((await read()).length === 0) {
      return { event: GENERATION_EVENTS.error, data: { message: 'Job not found' } };
    }

    await socket.join(`job:${jobId}`);
    // Read again now that nothing more can be missed, for what came before
    const [job] = await read();
    if (job?.status === 'completed') {
      socket.emit(GENERATION_EVENTS.completed, { jobId, rowsGenerated: job.rowsGenerated } satisfies GenerationCompletedPayload);
    } else if (job?.status === 'failed') {
      socket.emit(GENERATION_EVENTS.failed, { jobId, error: job.errorInfo?.message ?? 'Generation failed' } satisfies GenerationFailedPayload);
    } else if (job?.status === 'running') {
      socket.emit(GENERATION_EVENTS.progress, {
        jobId,
        stage: 'generating',
        totalRowsGenerated: job.rowsGenerated,
        totalRowsEstimated: job.rowsEstimated,
        percentComplete: generatingPercent(job.rowsGenerated, job.rowsEstimated),
      } satisfies GenerationProgressPayload);
    }
    return { event: GENERATION_EVENTS.subscribed, data: { jobId } };
  }

  @SubscribeMessage(GENERATION_EVENTS.unsubscribe)
  handleUnsubscribe(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: unknown,
  ) {
    const parsed = jobSubscriptionSchema.safeParse(body);
    if (parsed.success) void socket.leave(`job:${parsed.data}`);
  }

  emitProgress(jobId: string, payload: Omit<GenerationProgressPayload, 'jobId'>) {
    this.server.to(`job:${jobId}`).emit(GENERATION_EVENTS.progress, { jobId, ...payload });
  }

  emitCompleted(jobId: string, data: Omit<GenerationCompletedPayload, 'jobId'>) {
    this.server.to(`job:${jobId}`).emit(GENERATION_EVENTS.completed, { jobId, ...data });
  }

  emitFailed(jobId: string, error: string) {
    this.server.to(`job:${jobId}`).emit(GENERATION_EVENTS.failed, { jobId, error });
  }
}
