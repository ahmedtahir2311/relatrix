"use client";

interface Bar {
  id: string;
  label: string;
  value: number;
}

interface Props {
  data: Bar[];
  format?: (n: number) => string;
}

export function HorizontalBarChart({ data, format = (n) => n.toLocaleString() }: Props): React.ReactElement {
  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <ul className="space-y-4">
      {data.map((d) => (
        <li key={d.id}>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
            <span translate="no" title={d.label} className="truncate font-mono">{d.label}</span>
            <span className="shrink-0 text-muted-foreground tabular-nums">{format(d.value)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-panel-3" aria-hidden="true">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(d.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
