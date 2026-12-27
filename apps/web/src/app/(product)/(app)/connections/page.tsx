"use client";

import { PageHeader } from "@/components/layout/page-header";
import { ConnectionForm, ConnectionList } from "@/features/connections";

export default function ConnectionsPage(): React.ReactElement {
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
        <PageHeader
          title="Connections"
            info="connection"
          description="Saved databases for direct seeding, migrations, and the SQL editor."
          action={<ConnectionForm />}
        />
        <ConnectionList />
      </div>
    </div>
  );
}
