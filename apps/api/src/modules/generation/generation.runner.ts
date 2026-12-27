import { extname, join } from 'path';
import { Worker } from 'worker_threads';
import { Injectable } from '@nestjs/common';
import { FactError } from '@relatrix/engine';
import { ExpectedError } from '../../common/error-tracking';
import { env } from '../../config/env';
import type { Work, WorkResult, WorkStep } from './generation.work';
import type { WorkerMessage } from './generation.worker';

/** Runs a job's work in a thread of its own, so that the API keeps answering meanwhile. */
@Injectable()
export class GenerationRunner {
  /** Stops the thread when the caller stops asking for steps. */
  async *run(work: Work): AsyncGenerator<WorkStep, WorkResult> {
    // The tests run the TypeScript source; everything else the build
    const extension = extname(__filename);
    const worker = new Worker(join(__dirname, `generation.worker${extension}`), {
      workerData: work,
      // More than this ends the thread and not the whole API
      resourceLimits: { maxOldGenerationSizeMb: env.GENERATION_MEMORY_MB },
      ...(extension === '.ts' && { execArgv: ['-r', 'ts-node/register/transpile-only'] }),
    });
    const next = inboxOf(worker);
    try {
      for (;;) {
        const message = await next();
        if (message.type === 'done') return message.result;
        if (message.type === 'error') {
          throw message.isFact ? new FactError(message.message) : Object.assign(new Error(message.message), { stack: message.stack });
        }
        yield message.step;
        worker.postMessage('next');
      }
    } finally {
      await worker.terminate();
    }
  }
}

/** Waits for one message at a time: the thread sends the next only when asked. */
function inboxOf(worker: Worker): () => Promise<WorkerMessage> {
  const messages: WorkerMessage[] = [];
  let failure: Error | undefined;
  let wake = (): void => undefined;
  worker.on('message', (message: WorkerMessage) => {
    messages.push(message);
    wake();
  });
  worker.on('error', (err: NodeJS.ErrnoException) => {
    failure ??= err.code === 'ERR_WORKER_OUT_OF_MEMORY'
      ? new ExpectedError('These rows need more memory than the server has for one job. Ask for fewer rows, or generate the tables in several jobs.')
      : err;
    wake();
  });
  worker.on('exit', () => {
    failure ??= new Error('The generation thread stopped unexpectedly');
    wake();
  });
  return async () => {
    while (messages.length === 0 && !failure) await new Promise<void>((resolve) => (wake = resolve));
    const message = messages.shift();
    if (message) return message;
    throw failure;
  };
}
