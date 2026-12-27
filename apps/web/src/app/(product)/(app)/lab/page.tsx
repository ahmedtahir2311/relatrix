"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { LabView } from "@/features/lab";
import { LAB_KINDS } from "@relatrix/contracts";

function Lab(): React.ReactElement {
  const params = useSearchParams();
  return <LabView startKind={LAB_KINDS.find((k) => k === params.get("kind"))} startSchemaId={params.get("schemaId") ?? undefined} />;
}

export default function LabPage(): React.ReactElement {
  return (
    <ErrorBoundary>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
          <PageHeader title="Lab" info="lab" description="Try a design against realistic data before your users do." />
          <Suspense><Lab /></Suspense>
        </div>
      </div>
    </ErrorBoundary>
  );
}
