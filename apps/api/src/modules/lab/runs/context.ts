import type { LabRun } from '../../../database/schema';
import type { FullSchemaRow } from '../../schemas';

/** What a run gets to work with. */
export interface RunContext<C> {
  run: LabRun;
  config: C;
  schema: FullSchemaRow;
  /** Tells the user where it is. Throws RunCancelled once they have stopped it. */
  progress: (percent: number, message: string) => Promise<void>;
}

export class RunCancelled extends Error {}

/** Milliseconds a piece of work takes, to a tenth. */
export async function timed(work: () => Promise<unknown>): Promise<number> {
  const start = process.hrtime.bigint();
  await work();
  return Math.round(Number(process.hrtime.bigint() - start) / 100_000) / 10;
}
