import { PageHeader } from "@/components/layout/page-header";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { AccessKeysSection } from "@/features/access-keys";
import { IntegrationsView } from "@/features/integrations";

export default function IntegrationsPage(): React.ReactElement {
  return (
    <ErrorBoundary>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl space-y-8 p-4 sm:p-6 lg:p-8">
          <PageHeader title="Integrations" info="integrations" description="Assistants and services that work with Relatrix. All of them are optional." />
          <AccessKeysSection />
          <IntegrationsView />
        </div>
      </div>
    </ErrorBoundary>
  );
}
