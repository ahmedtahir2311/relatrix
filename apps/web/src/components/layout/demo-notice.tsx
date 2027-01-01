"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DEMO_STORAGE_KEY } from "@/lib/demo";

/** Says that nothing here is real, and puts the sample data back. */
export function DemoNotice(): React.ReactElement {
  const [asking, setAsking] = useState(false);
  const startOver = (): void => {
    localStorage.removeItem(DEMO_STORAGE_KEY);
    // The page holds the old data too
    window.location.assign("/dashboard");
  };
  return (
    <aside aria-label="Demo" className="flex shrink-0 items-center justify-center gap-x-3 border-b border-border bg-panel-3 px-4 py-2 text-xs">
      <p className="text-pretty">
        <strong className="font-semibold">Demo.</strong> Databases, AI, email and the Lab are simulated.
        <span className="max-md:hidden"> Your changes stay in this browser. Don’t enter real passwords.</span>
      </p>
      <button type="button" onClick={() => setAsking(true)} className="shrink-0 font-medium text-brand underline-offset-4 hover:underline">
        Start over
      </button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Start the demo over?"
        description="The sample data comes back, and everything you changed or added is deleted."
        confirmLabel="Start over"
        pendingLabel="Starting over…"
        onConfirm={startOver}
      />
    </aside>
  );
}
