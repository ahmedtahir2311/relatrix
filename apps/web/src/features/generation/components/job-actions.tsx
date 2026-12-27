"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import type { GenerationJob } from "@relatrix/contracts";
import { useDeleteGeneration, useStartGeneration } from "../hooks/use-generations";
import { regenerateRequest } from "../lib/regenerate";
import { saveJobExport } from "../lib/save-job-export";

/** What can be done with one job in the list: download it, make it again, delete it. */
export function JobActions({ job }: { job: GenerationJob }): React.ReactElement {
  const router = useRouter();
  const start = useStartGeneration();
  const remove = useDeleteGeneration();
  const [downloading, setDownloading] = useState(false);
  const [asking, setAsking] = useState<"seed" | "delete" | null>(null);

  const request = regenerateRequest(job);
  // Rows that went into a database have no file
  const fileName = job.exportInfo?.fileName;
  const active = job.status === "pending" || job.status === "running";

  const onDownload = async (fileName: string): Promise<void> => {
    setDownloading(true);
    try {
      // Fetched with the session token: a plain link to the API would send
      // none and get 401
      await saveJobExport(job.id, fileName);
    } catch (err) {
      toast.error("Download failed", { description: (err as Error).message });
    } finally {
      setDownloading(false);
    }
  };

  const onRegenerate = async (): Promise<void> => {
    if (!request) return;
    try {
      const next = await start.mutateAsync(request);
      toast.success(`Generating ${job.schemaName} again`, { description: "The same settings, with new rows." });
      router.push(`/generations/progress?schemaId=${request.schemaId}&jobId=${next.id}`);
    } catch (err) {
      toast.error(`Couldn’t generate ${job.schemaName} again`, { description: (err as Error).message });
    }
    setAsking(null);
  };

  const onDelete = async (): Promise<void> => {
    try {
      await remove.mutateAsync(job.id);
      toast.success("Deleted the generation");
      setAsking(null);
    } catch (err) {
      toast.error("Couldn’t delete the generation", { description: (err as Error).message });
    }
  };

  return (
    <div className="relative z-10 flex justify-end text-muted-foreground">
      {fileName && (
        <TooltipIconButton
          icon={downloading ? <Loader2 className="animate-spin" /> : <Download />}
          label={`Download ${fileName}`}
          disabled={downloading}
          onClick={() => void onDownload(fileName)}
        />
      )}
      <TooltipIconButton
        icon={<RefreshCw className={start.isPending ? "animate-spin" : undefined} />}
        label={request ? `Regenerate ${job.schemaName}` : "Can’t regenerate: the schema was deleted"}
        aria-disabled={!request || start.isPending}
        className="aria-disabled:opacity-50"
        onClick={() => {
          if (!request || start.isPending) return;
          // This one changes the user's own database
          if (request.exportFormat === "DIRECT_SEED") setAsking("seed");
          else void onRegenerate();
        }}
      />
      <TooltipIconButton icon={<Trash2 />} label={`Delete ${job.schemaName}`} className="hover:text-danger" onClick={() => setAsking("delete")} />

      <ConfirmDialog
        open={asking === "delete"}
        onOpenChange={(open) => !open && setAsking(null)}
        title="Delete this generation?"
        description={
          active
            ? "It is still running. It stops, and leaves the list."
            : job.config.exportFormat === "DIRECT_SEED"
              ? "It leaves the list. The rows it added to your database stay there."
              : "Its file and report are deleted too. Your schema isn’t touched."
        }
        confirmLabel="Delete generation"
        pendingLabel="Deleting…"
        pending={remove.isPending}
        onConfirm={() => void onDelete()}
      />
      <ConfirmDialog
        open={asking === "seed"}
        onOpenChange={(open) => !open && setAsking(null)}
        title="Add rows to your database again?"
        description="This inserts new rows with the same settings, beside the ones that are there."
        confirmLabel="Add rows"
        pendingLabel="Starting…"
        pending={start.isPending}
        onConfirm={() => void onRegenerate()}
      />
    </div>
  );
}
