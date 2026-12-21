"use client";

import { ConnectionForm } from "@/features/connections/components/connection-form";
import { ConnectionList } from "@/features/connections/components/connection-list";

export default function ConnectionsPage(): React.ReactElement {
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-4 p-8">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Connections</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Saved database targets for Direct Seed exports.
            </p>
          </div>
          <ConnectionForm />
        </div>
        <ConnectionList />
      </div>
    </div>
  );
}
