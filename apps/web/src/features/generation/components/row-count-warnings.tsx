import { TriangleAlert } from "lucide-react";

/** Where the relationships made the API change the number of rows. */
export function RowCountWarnings({ warnings }: { warnings?: string[] }): React.ReactElement | null {
  if (!warnings?.length) return null;
  return (
    <ul aria-label="Changed row counts" className="mt-3 space-y-1.5">
      {warnings.map((warning) => (
        <li key={warning} className="flex items-start gap-2 text-xs text-pretty text-warn">
          <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          {warning}
        </li>
      ))}
    </ul>
  );
}
