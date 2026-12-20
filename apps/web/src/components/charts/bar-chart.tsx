"use client";

interface Bar {
  label: string;
  value: number;
  color?: string;
}

interface Props {
  data: Bar[];
  format?: (n: number) => string;
}

export function HorizontalBarChart({ data, format }: Props): React.ReactElement {
  const max = Math.max(...data.map((d) => d.value), 1);
  const fmt = format ?? ((n: number) => n.toLocaleString());

  return (
    <div className="space-y-2.5">
      {data.map((d, i) => {
        const pct = (d.value / max) * 100;
        const color = d.color ?? "var(--primary)";
        return (
          <div key={i}>
            <div className="mb-1 flex items-center justify-between">
              <span className="truncate font-mono text-[11px] text-foreground">{d.label}</span>
              <span className="ml-3 shrink-0 font-mono text-[11px] text-muted-foreground">
                {fmt(d.value)}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-panel-2">
              <div
                className="h-full rounded-full transition-all duration-700 ease-out"
                style={{
                  width: `${pct}%`,
                  background: `linear-gradient(90deg, ${color}, ${color}AA)`,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
