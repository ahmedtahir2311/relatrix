import { makeJob, type DemoWork } from "./generation.work";

export type WorkerAnswer = { result: ReturnType<typeof makeJob> } | { error: string };

self.onmessage = ({ data }: MessageEvent<DemoWork>) => {
  let answer: WorkerAnswer;
  try {
    answer = { result: makeJob(data) };
  } catch (err) {
    answer = { error: (err as Error).message };
  }
  self.postMessage(answer);
};
