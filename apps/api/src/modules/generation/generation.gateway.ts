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
  type GenerationProgressPayload,
  type GenerationServerEvents,
  type GenerationSubscribedPayload,
} from '@relatrix/contracts';

type WsReply =
  | { event: typeof GENERATION_EVENTS.subscribed; data: GenerationSubscribedPayload }
  | { event: typeof GENERATION_EVENTS.error; data: GenerationErrorPayload };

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

    const [job] = await this.db.db
      .select({ id: generationJobs.id })
      .from(generationJobs)
      .where(and(eq(generationJobs.id, jobId), eq(generationJobs.userId, userId)))
      .limit(1);

    if (!job) {
      return { event: GENERATION_EVENTS.error, data: { message: 'Job not found' } };
    }

    void socket.join(`job:${jobId}`);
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
