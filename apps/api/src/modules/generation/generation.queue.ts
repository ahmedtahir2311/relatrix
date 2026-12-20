import type { GenerationJobConfig } from '../../database/schema/generation-jobs';

/** BullMQ queue that GenerationService enqueues to and GenerationProcessor consumes. */
export const GENERATION_QUEUE = 'generation';

/** Payload of one job on GENERATION_QUEUE. */
export interface GenerationJobData {
  jobId: string;
  userId: string;
  config: GenerationJobConfig;
  schemaName: string;
}
