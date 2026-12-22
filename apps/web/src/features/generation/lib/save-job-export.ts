import { saveBlob } from "@/lib/save-blob";
import { downloadExport } from "../api/generations.api";

/** Fetches a job's export with the session token and saves it as a file. */
export async function saveJobExport(jobId: string, fileName: string): Promise<void> {
  saveBlob(await downloadExport(jobId), fileName);
}
