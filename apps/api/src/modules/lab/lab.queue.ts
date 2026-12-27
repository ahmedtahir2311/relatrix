/** Runs that measure: one at a time, so that they don't slow each other down. */
export const LAB_QUEUE = 'lab';
/** Live runs mostly wait, so many can go on at once. */
export const LIVE_QUEUE = 'lab-live';

export interface LabJobData {
  runId: string;
}
