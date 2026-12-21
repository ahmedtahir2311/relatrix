import { z } from 'zod';

// Live progress of generation jobs over Socket.IO.
//
// Connect to `${origin}/${GENERATION_NAMESPACE}` with `auth: { token }`, where
// token is the access token. After connecting, emit `subscribe` with a job ID;
// the server answers `subscribed`, or `error` if the job is not yours. Events
// are sent only while they happen: a job that finished before you subscribed
// sends nothing, so read the job over HTTP as well.

export const GENERATION_NAMESPACE = 'generation';

export const GENERATION_EVENTS = {
  // client → server
  subscribe: 'subscribe',
  unsubscribe: 'unsubscribe',
  // server → client
  subscribed: 'subscribed',
  progress: 'progress',
  completed: 'completed',
  failed: 'failed',
  error: 'error',
} as const;

/** The body of `subscribe` and `unsubscribe`: the job ID as a plain string. */
export const jobSubscriptionSchema = z.uuid('Invalid job ID');

export type GenerationStage = 'generating' | 'formatting' | 'seeding';

export interface GenerationProgressPayload {
  jobId: string;
  stage: GenerationStage;
  tableId?: string;
  tableName?: string;
  totalRowsGenerated: number;
  totalRowsEstimated: number;
  percentComplete: number;
}

export interface GenerationCompletedPayload {
  jobId: string;
  rowsGenerated: number;
}

export interface GenerationFailedPayload {
  jobId: string;
  error: string;
}

export interface GenerationSubscribedPayload {
  jobId: string;
}

export interface GenerationErrorPayload {
  message: string;
}

/** Use as Socket<GenerationServerEvents, GenerationClientEvents> on the client. */
export interface GenerationServerEvents {
  subscribed: (payload: GenerationSubscribedPayload) => void;
  progress: (payload: GenerationProgressPayload) => void;
  completed: (payload: GenerationCompletedPayload) => void;
  failed: (payload: GenerationFailedPayload) => void;
  error: (payload: GenerationErrorPayload) => void;
}

export interface GenerationClientEvents {
  subscribe: (jobId: string) => void;
  unsubscribe: (jobId: string) => void;
}
