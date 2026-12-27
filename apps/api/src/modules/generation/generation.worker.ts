import { parentPort, workerData } from 'worker_threads';
import { FactError } from '@relatrix/engine';
import { work, type Work, type WorkResult, type WorkStep } from './generation.work';

export type WorkerMessage =
  | { type: 'step'; step: WorkStep }
  | { type: 'done'; result: WorkResult }
  | { type: 'error'; message: string; stack?: string; isFact: boolean };

// The thread that GenerationRunner starts. It takes a step each time it is
// asked, so that a cancelled job stops and SQL doesn't pile up
const steps = work(workerData as Work);
const port = parentPort!;

function next(): void {
  let message: WorkerMessage;
  try {
    const { done, value } = steps.next();
    message = done ? { type: 'done', result: value } : { type: 'step', step: value };
  } catch (err) {
    // An error loses its class on the way to another thread
    const { message: text, stack } = err as Error;
    message = { type: 'error', message: text, stack, isFact: err instanceof FactError };
  }
  port.postMessage(message);
}

port.on('message', next);
next();
