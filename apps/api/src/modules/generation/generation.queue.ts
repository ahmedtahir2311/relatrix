import type { GenerationJobConfig } from '@relatrix/contracts';

/** BullMQ queue that GenerationService enqueues to and GenerationProcessor consumes. */
export const GENERATION_QUEUE = 'generation';

/** Where the file of a job is in the FileStore. */
export const exportKey = (jobId: string): string => `exports/${jobId}`;

/** Payload of one job on GENERATION_QUEUE. */
export interface GenerationJobData {
  jobId: string;
  userId: string;
  config: GenerationJobConfig;
  schemaName: string;
}
