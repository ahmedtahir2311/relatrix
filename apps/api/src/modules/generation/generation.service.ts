import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { DrizzleService } from '../../database/drizzle.service';
import { EXPORT_CONTENT_KEYS, generationJobs, type StoredExportInfo } from '../../database/schema';
import { Paginated } from '../../common/paginated';
import { FactError, planGeneration } from '@relatrix/engine';
import { GENERATION_QUEUE, type GenerationJobData } from './generation.queue';
import {
  type CancelGenerationResponse,
  type DeletedResponse,
  type GenerationEstimate,
  type GenerationExportInfo,
  type GenerationReport,
  type StartGenerationDto,
} from '@relatrix/contracts';
import type { GenerationJobSummaryRow } from './generation.presenter';

// Never select the owner or the export's file content for job responses:
// the content can be megabytes and job status is polled.
const exportInfoWithoutContent = sql<GenerationExportInfo | null>`(${generationJobs.exportInfo} ${sql.raw(
  EXPORT_CONTENT_KEYS.map((k) => `- '${k}'`).join(' '),
)})`;

const SAFE_JOB_COLS = {
  id: generationJobs.id,
  schemaId: generationJobs.schemaId,
  schemaName: generationJobs.schemaName,
  status: generationJobs.status,
  config: generationJobs.config,
  estimate: generationJobs.estimate,
  rowsGenerated: generationJobs.rowsGenerated,
  rowsEstimated: generationJobs.rowsEstimated,
  exportInfo: exportInfoWithoutContent,
  errorInfo: generationJobs.errorInfo,
  hasReport: sql<boolean>`${generationJobs.report} IS NOT NULL`,
  createdAt: generationJobs.createdAt,
  startedAt: generationJobs.startedAt,
  completedAt: generationJobs.completedAt,
} as const;

@Injectable()
export class GenerationService {
  constructor(
    private readonly db: DrizzleService,
    @InjectQueue(GENERATION_QUEUE) private readonly queue: Queue<GenerationJobData>,
  ) {}

  async estimate(userId: string, dto: StartGenerationDto): Promise<GenerationEstimate> {
    const schema = await this.loadSchema(dto.schemaId, userId);

    let plan: ReturnType<typeof planGeneration>;
    try {
      plan = planGeneration(schema, {
        rows: Object.fromEntries(schema.tables.map((t) => [t.id, dto.tableRowCounts[t.id] ?? dto.batchSize])),
        realistic: dto.realistic,
        facts: dto.facts,
        today: dto.today ? new Date(dto.today) : undefined,
      });
    } catch (err) {
      if (err instanceof FactError) throw new BadRequestException(err.message);
      throw err;
    }
    const { tables: sorted, counts: perTable, warnings } = plan;
    const totalRows = Object.values(perTable).reduce((sum, count) => sum + count, 0);

    return {
      totalRows,
      perTable,
      estimatedDurationMs: Math.ceil(totalRows * 0.8),
      estimatedSizeBytes: totalRows * 220,
      insertOrder: sorted.map((t) => t.id),
      warnings,
    };
  }

  async start(userId: string, dto: StartGenerationDto): Promise<GenerationJobSummaryRow> {
    const schema = await this.loadSchema(dto.schemaId, userId);
    const estimate = await this.estimate(userId, dto);

    const config = {
      schemaId: dto.schemaId,
      tableRowCounts: estimate.perTable,
      seed: dto.seed ?? Math.floor(Math.random() * 2 ** 32),
      batchSize: dto.batchSize,
      locale: dto.locale,
      realistic: dto.realistic,
      difficult: dto.difficult,
      facts: dto.facts,
      today: dto.today ?? new Date().toISOString().slice(0, 10),
      exportFormat: dto.exportFormat,
      dialect: dto.dialect,
      connectionId: dto.connectionId,
    };

    const [job] = await this.db.db
      .insert(generationJobs)
      .values({
        userId,
        schemaId: dto.schemaId,
        schemaName: schema.name,
        config,
        estimate,
        rowsEstimated: estimate.totalRows,
      })
      .returning(SAFE_JOB_COLS);

    await this.queue.add(
      'generate',
      { jobId: job.id, userId, config, schemaName: schema.name } satisfies GenerationJobData,
      { jobId: job.id, attempts: 1, removeOnComplete: 50, removeOnFail: 50 },
    );

    return job;
  }

  async list(userId: string, offset: number, limit: number): Promise<Paginated<GenerationJobSummaryRow>> {
    const where = eq(generationJobs.userId, userId);

    const [rows, [{ total }]] = await Promise.all([
      this.db.db
        .select(SAFE_JOB_COLS)
        .from(generationJobs)
        .where(where)
        .orderBy(desc(generationJobs.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.db
        .select({ total: sql<number>`COUNT(*)::int` })
        .from(generationJobs)
        .where(where),
    ]);

    return new Paginated(rows, { total, offset, limit });
  }

  /** Jobs that wait or run. */
  async countActive(userId: string): Promise<number> {
    const [{ active }] = await this.db.db
      .select({ active: sql<number>`COUNT(*)::int` })
      .from(generationJobs)
      .where(and(eq(generationJobs.userId, userId), inArray(generationJobs.status, ['pending', 'running'])));
    return active;
  }

  async getOne(id: string, userId: string): Promise<GenerationJobSummaryRow> {
    const [job] = await this.db.db
      .select(SAFE_JOB_COLS)
      .from(generationJobs)
      .where(and(eq(generationJobs.id, id), eq(generationJobs.userId, userId)))
      .limit(1);

    if (!job) throw new NotFoundException('Generation job not found');
    return job;
  }

  /** The export including its file content, for the download endpoint. */
  async getExport(id: string, userId: string): Promise<StoredExportInfo | null> {
    const [job] = await this.db.db
      .select({ exportInfo: generationJobs.exportInfo })
      .from(generationJobs)
      .where(and(eq(generationJobs.id, id), eq(generationJobs.userId, userId)))
      .limit(1);

    if (!job) throw new NotFoundException('Generation job not found');
    return job.exportInfo;
  }

  async getReport(id: string, userId: string): Promise<GenerationReport> {
    const [job] = await this.db.db
      .select({ report: generationJobs.report })
      .from(generationJobs)
      .where(and(eq(generationJobs.id, id), eq(generationJobs.userId, userId)))
      .limit(1);
    if (!job?.report) throw new NotFoundException('This job has no report');
    return job.report;
  }

  async cancel(id: string, userId: string): Promise<CancelGenerationResponse> {
    const job = await this.getOne(id, userId);

    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
      return { id, status: job.status };
    }

    // Remove from queue if still pending
    const bullJob = await this.queue.getJob(id);
    if (bullJob) {
      const state = await bullJob.getState();
      if (state === 'waiting' || state === 'delayed') {
        await bullJob.remove();
      }
    }

    // The worker may have finished it in the meantime; then it stays as it is
    const [cancelled] = await this.db.db
      .update(generationJobs)
      .set({ status: 'cancelled', completedAt: new Date() })
      .where(and(eq(generationJobs.id, id), inArray(generationJobs.status, ['pending', 'running'])))
      .returning({ id: generationJobs.id });

    return { id, status: cancelled ? 'cancelled' : (await this.getOne(id, userId)).status };
  }

  /** The worker stops at its next write, as for a cancelled job. */
  async remove(id: string, userId: string): Promise<DeletedResponse> {
    await this.cancel(id, userId);
    await this.db.db.delete(generationJobs).where(and(eq(generationJobs.id, id), eq(generationJobs.userId, userId)));
    return { id };
  }

  private async loadSchema(schemaId: string, userId: string) {
    const schema = await this.db.db.query.schemas.findFirst({
      where: (s, { eq: e }) => e(s.id, schemaId),
      with: {
        tables: { with: { columns: { orderBy: (c, { asc: a }) => [a(c.position)] } } },
        relationships: true,
      },
    });

    if (!schema) throw new NotFoundException('Schema not found');
    if (schema.userId !== userId) throw new ForbiddenException('Access denied');
    return schema;
  }
}
