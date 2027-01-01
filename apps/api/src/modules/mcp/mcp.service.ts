import { BadRequestException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/server';
import {
  DB_DIALECTS,
  GENERATION_LOCALES,
  MAX_ROWS_PER_TABLE,
  proposedChangeSchema,
  startGenerationSchema,
  type GenerationJob,
  type GenerationLocale,
  type Schema,
} from '@relatrix/contracts';
import { z } from 'zod';
import { text } from 'stream/consumers';
import { reportError, reportToUser } from '../../common/error-tracking';
import { env } from '../../config/env';
import type { AccessKeyRow } from '../../database/schema';
import { AccessKeysService } from '../access-keys';
import { ConnectionsService } from '../connections';
import { GenerationService, toGenerationJob } from '../generation';
import { ProposalsService } from '../proposals';
import { SchemasService, toSchema } from '../schemas';
import { describeDesign } from './describe-design';

const INSTRUCTIONS = `Relatrix holds the user's database designs ("schemas") and fills them with realistic test data.
Start with list_schemas, then get_schema before you propose a change to one.
You can't change a design yourself. A proposal waits in the schema's editor until the user accepts or refuses it, so tell them it is there.
Tables that a proposal adds can only be filled with data after the user has accepted it.`;

/** One assistant that keeps starting jobs would hold up everyone else's. */
const MAX_ACTIVE_JOBS = 3;
/** How long generate_data waits, so that small jobs need no second call. */
const WAIT_MS = 8_000;
const MAX_FILE_CHARS = 60_000;

const schemaId = z.uuid().describe('From list_schemas');

/** What a tool did: the answer, and a line for the user's log. */
interface Outcome {
  answer: unknown;
  detail: string;
}

@Injectable()
export class McpService {
  private readonly logger = new Logger(McpService.name);

  constructor(
    private readonly keys: AccessKeysService,
    private readonly schemas: SchemasService,
    private readonly proposals: ProposalsService,
    private readonly generation: GenerationService,
    private readonly connections: ConnectionsService,
  ) {}

  /** A server for one request, with only the tools this key may use. */
  build(key: AccessKeyRow): McpServer {
    const server = new McpServer({ name: 'relatrix', title: 'Relatrix', version: '1.1.0' }, { instructions: INSTRUCTIONS, maxToolInputElements: 5_000 });
    const reads = { readOnlyHint: true, openWorldHint: false };
    const adds = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

    server.registerTool(
      'list_schemas',
      { title: 'List schemas', description: 'The database designs you can work with.', inputSchema: z.object({ search: z.string().max(100).optional().describe('Part of a name') }), annotations: reads },
      ({ search }) => this.run(key, 'list_schemas', search ?? '', () => this.listSchemas(key, search)),
    );
    server.registerTool(
      'get_schema',
      { title: 'Read a schema', description: 'The tables, columns and relationships of one design, and what became of your latest proposals for it.', inputSchema: z.object({ schemaId }), annotations: reads },
      (args) => this.run(key, 'get_schema', args.schemaId, () => this.getSchema(key, args.schemaId)),
    );
    if (key.canPropose) {
      server.registerTool(
        'propose_change',
        {
          title: 'Propose a change',
          description: 'Asks the user to accept a change to a design. Nothing changes until they do. One proposal for each thing they would decide on separately.',
          inputSchema: proposedChangeSchema.safeExtend({ schemaId }),
          annotations: adds,
        },
        ({ schemaId: id, ...change }) => this.run(key, 'propose_change', change.summary, async () => {
          this.assertAllowed(key, id);
          const { proposal, lines } = await this.proposals.propose(key, id, change);
          return {
            detail: change.summary,
            answer: {
              proposalId: proposal.id,
              status: proposal.status,
              does: lines.filter((l) => l.type === 'ok' || l.type === 'info').map((l) => l.message.trim()),
              notPossible: lines.filter((l) => l.type === 'left_out' || l.type === 'error').map((l) => l.message),
              next: `The user decides at ${new URL(`/schemas/${id}?panel=proposals`, env.WEB_APP_URL).href}`,
            },
          };
        }),
      );
    }
    if (key.canGenerate) this.addGenerationTools(server, key, reads, adds);
    return server;
  }

  private addGenerationTools(server: McpServer, key: AccessKeyRow, reads: object, adds: object): void {
    const hasDatabases = key.connectionIds.length > 0;
    if (hasDatabases) {
      server.registerTool(
        'list_databases',
        { title: 'List databases', description: 'The databases you may add generated rows to.', annotations: reads },
        () => this.run(key, 'list_databases', '', () => this.listDatabases(key)),
      );
    }
    server.registerTool(
      'generate_data',
      {
        title: 'Generate data',
        description: hasDatabases
          ? 'Makes realistic rows for a design, as a file, or added to a database that already has its tables. Existing rows stay.'
          : 'Makes realistic rows for a design, as a file.',
        inputSchema: z.object({
          schemaId,
          rows: z.record(z.string(), z.number().int().min(1).max(MAX_ROWS_PER_TABLE)).default({}).describe('Table name → number of rows'),
          defaultRows: z.number().int().min(1).max(MAX_ROWS_PER_TABLE).default(100).describe('For tables that rows does not name'),
          format: z.enum(['SQL', 'JSON']).default('SQL').describe('For a file'),
          dialect: z.enum(DB_DIALECTS).default('postgresql').describe('For an SQL file'),
          locale: z.enum(Object.keys(GENERATION_LOCALES) as GenerationLocale[]).default('en').describe('The language of names and addresses'),
          seed: z.number().int().optional().describe('The same seed gives the same rows'),
          ...(hasDatabases && { databaseId: z.uuid().optional().describe('From list_databases. Leave it out for a file') }),
        }),
        annotations: adds,
      },
      (args) => this.run(key, 'generate_data', args.schemaId, () => this.generate(key, { ...args, databaseId: args.databaseId as string | undefined })),
    );
    server.registerTool(
      'get_generation',
      {
        title: 'Read a generation',
        description: 'Whether generate_data has finished, and its file when it is small.',
        inputSchema: z.object({ generationId: z.uuid(), includeFile: z.boolean().default(false) }),
        annotations: reads,
      },
      ({ generationId, includeFile }) => this.run(key, 'get_generation', generationId, () => this.getGeneration(key, generationId, includeFile)),
    );
  }

  // ── Tools ──────────────────────────────────────────────────────────────────

  private async listSchemas(key: AccessKeyRow, search?: string): Promise<Outcome> {
    const page = await this.schemas.list(key.userId, { offset: 0, limit: 100, search }, key.schemaIds ?? undefined);
    return {
      detail: search ? `Searched for “${search}”` : 'All it may use',
      answer: {
        schemas: page.data.map(({ id, name, description, tableCount }) => ({ id, name, description, tables: tableCount })),
        ...(page.meta.total > page.data.length && { note: `${page.meta.total - page.data.length} more. Use search to find them.` }),
      },
    };
  }

  private async getSchema(key: AccessKeyRow, id: string): Promise<Outcome> {
    const schema = await this.open(key, id);
    const recent = key.canPropose ? await this.proposals.recentOf(key, id) : [];
    return {
      detail: schema.name,
      answer: {
        ...describeDesign(schema),
        ...(recent.length > 0 && { yourProposals: recent.map((p) => ({ id: p.id, summary: p.change.summary, status: p.status })) }),
      },
    };
  }

  private async listDatabases(key: AccessKeyRow): Promise<Outcome> {
    const { data: all } = await this.connections.list(key.userId);
    // Where a database is stays with the user
    const databases = all.filter((c) => key.connectionIds.includes(c.id)).map(({ id, name, dialect }) => ({ id, name, dialect }));
    return { detail: 'All it may use', answer: { databases } };
  }

  private async generate(key: AccessKeyRow, args: {
    schemaId: string; rows: Record<string, number>; defaultRows: number; format: 'SQL' | 'JSON';
    dialect: (typeof DB_DIALECTS)[number]; locale: GenerationLocale; seed?: number; databaseId?: string;
  }): Promise<Outcome> {
    const schema = await this.open(key, args.schemaId);
    if (schema.tables.length === 0) throw new BadRequestException('This schema has no tables yet.');
    if (args.databaseId && !key.connectionIds.includes(args.databaseId)) throw new NotFoundException('You can’t use that database. list_databases names those you can.');
    const byName = new Map(schema.tables.map((t) => [t.name, t.id]));
    const unknown = Object.keys(args.rows).filter((name) => !byName.has(name));
    if (unknown.length > 0) throw new BadRequestException(`There is no table called ${unknown.join(', ')}. The tables are ${[...byName.keys()].join(', ')}.`);
    if ((await this.generation.countActive(key.userId)) >= MAX_ACTIVE_JOBS) throw new BadRequestException(`${MAX_ACTIVE_JOBS} generations are still going. Try again when one has finished.`);

    const tableRowCounts = Object.fromEntries(schema.tables.map((t) => [t.id, args.rows[t.name] ?? args.defaultRows]));
    const { id } = await this.generation.start(key.userId, startGenerationSchema.parse({
      schemaId: schema.id,
      tableRowCounts,
      exportFormat: args.databaseId ? 'DIRECT_SEED' : args.format,
      connectionId: args.databaseId,
      dialect: args.dialect,
      locale: args.locale,
      seed: args.seed,
    }));

    const until = Date.now() + WAIT_MS;
    let job = toGenerationJob(await this.generation.getOne(id, key.userId));
    while (['pending', 'running'].includes(job.status) && Date.now() < until) {
      await new Promise((r) => setTimeout(r, 200));
      job = toGenerationJob(await this.generation.getOne(id, key.userId));
    }
    return { detail: `${schema.name}, ${job.rowsEstimated} rows${args.databaseId ? ', into a database' : ', as a file'}`, answer: describeJob(job) };
  }

  private async getGeneration(key: AccessKeyRow, id: string, includeFile: boolean): Promise<Outcome> {
    const job = toGenerationJob(await this.generation.getOne(id, key.userId));
    // Once its schema is deleted, nobody can say which key it was within reach of
    if (key.schemaIds && (!job.schemaId || !key.schemaIds.includes(job.schemaId))) throw new NotFoundException('Generation job not found');
    const answer = describeJob(job);
    if (!includeFile || job.status !== 'completed' || job.config.exportFormat === 'DIRECT_SEED') return { detail: job.schemaName, answer };
    const { format, fileSizeBytes } = job.exportInfo!;
    const stored = format !== 'CSV' && fileSizeBytes <= MAX_FILE_CHARS ? await this.generation.openExport(id, key.userId) : null;
    const file = stored?.file && (await text(stored.file));
    return {
      detail: `${job.schemaName}, with its file`,
      answer: { ...answer, ...(file ? { file } : { note: 'The file is too large to show here. The user can download it in Relatrix, under Generations.' }) },
    };
  }

  // ── Limits and the log ─────────────────────────────────────────────────────

  private assertAllowed(key: AccessKeyRow, id: string): void {
    // The same words whether or not it exists
    if (key.schemaIds && !key.schemaIds.includes(id)) throw new NotFoundException('You can’t use that schema. list_schemas names those you can.');
  }

  private async open(key: AccessKeyRow, id: string): Promise<Schema> {
    this.assertAllowed(key, id);
    return toSchema(await this.schemas.getFullSchema(id, key.userId));
  }

  private async run(key: AccessKeyRow, tool: string, asked: string, work: () => Promise<Outcome>) {
    try {
      const { answer, detail } = await work();
      await this.keys.record(key, { tool, detail, ok: true });
      return { content: [{ type: 'text' as const, text: JSON.stringify(answer) }] };
    } catch (err) {
      const expected = err instanceof HttpException && err.getStatus() < 500;
      if (!expected) {
        this.logger.error(`${tool} failed`, err instanceof Error ? err.stack : String(err));
        reportError(err);
      }
      const text = expected ? err.message : 'Something went wrong in Relatrix. Try again.';
      if (!expected) reportToUser(key.userId, { type: 'Assistant call failed', message: text, where: `mcp ${tool}` });
      await this.keys.record(key, { tool, detail: asked ? `${asked}: ${text}` : text, ok: false });
      return { content: [{ type: 'text' as const, text }], isError: true };
    }
  }
}

function describeJob(job: GenerationJob) {
  const intoDatabase = job.config.exportFormat === 'DIRECT_SEED';
  return {
    generationId: job.id,
    status: job.status,
    rows: job.status === 'completed' ? job.rowsGenerated : undefined,
    into: intoDatabase ? 'database' : 'file',
    warnings: job.estimate?.warnings?.length ? job.estimate.warnings : undefined,
    // What a database says can quote rows that were in it before
    error: job.status !== 'failed' ? undefined : intoDatabase ? 'The database refused the rows. The user can read why in Relatrix, under Generations.' : job.errorInfo?.message,
  };
}
