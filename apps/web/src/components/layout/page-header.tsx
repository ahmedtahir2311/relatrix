import { InfoTip } from "@/components/ui/info-tip";
import type { Term } from "@/lib/glossary";

interface Props {
  title: string;
  /** Explains the title to someone who does not know the word. */
  info?: Term;
  description: string;
  action?: React.ReactNode;
}

export function PageHeader({ title, info, description, action }: Props): React.ReactElement {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
          {info && <InfoTip term={info} />}
        </div>
        <p className="mt-1 max-w-prose text-sm text-pretty text-muted-foreground">{description}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
