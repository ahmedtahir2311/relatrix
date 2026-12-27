import { PageHeader } from "@/components/layout/page-header";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { IntegrationsView } from "@/features/integrations";

export default function IntegrationsPage(): React.ReactElement {
  return (
    <ErrorBoundary>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl space-y-8 p-4 sm:p-6 lg:p-8">
          <PageHeader title="Integrations" info="integrations" description="Services that Relatrix can work with. All of them are optional." />
          <IntegrationsView />
        </div>
      </div>
    </ErrorBoundary>
  );
}
