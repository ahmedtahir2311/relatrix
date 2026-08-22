"use client";

import { cn } from "@/lib/utils";

interface Slice {
  label: string;
  value: number;
  color: string; // CSS color (hex or var)
}

interface Props {
  slices: Slice[];
  centerLabel?: string;
  centerValue?: string;
  size?: number;
  thickness?: number;
}

export function DonutChart({
  slices,
  centerLabel,
  centerValue,
  size = 160,
  thickness = 24,
}: Props): React.ReactElement {
  const total = slices.reduce((a, b) => a + b.value, 0) || 1;
  const radius = size / 2 - thickness / 2;
  const circumference = 2 * Math.PI * radius;
  const cx = size / 2;
  const cy = size / 2;

  // Precompute each slice's dash length and cumulative offset up front,
  // rather than mutating a running `offset` variable while mapping to JSX.
  const segments = slices.reduce<{ slice: Slice; dash: number; offset: number }[]>(
    (acc, s) => {
      const dash = (s.value / total) * circumference;
      const prev = acc[acc.length - 1];
      const offset = prev ? prev.offset + prev.dash : 0;
      acc.push({ slice: s, dash, offset });
      return acc;
    },
    [],
  );

  return (
    <div className="flex items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          {/* Background ring */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            strokeWidth={thickness}
            className="stroke-border/40"
          />
          {segments.map(({ slice: s, dash, offset }, i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke={s.color}
              strokeWidth={thickness}
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
              className="transition-all duration-500"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {centerValue && (
            <span className="font-mono text-xl font-semibold">{centerValue}</span>
          )}
          {centerLabel && (
            <span className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
              {centerLabel}
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-1.5">
        {slices.map((s) => {
          const pct = ((s.value / total) * 100).toFixed(1);
          return (
            <div key={s.label} className="flex items-center gap-2 text-[11px]">
              <span
                className="h-2 w-2 shrink-0 rounded-sm"
                style={{ backgroundColor: s.color }}
              />
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{s.label}</span>
              <span className={cn("font-mono", s.value > 0 ? "text-foreground" : "text-muted-foreground")}>
                {s.value.toLocaleString()}
              </span>
              <span className="w-10 text-right font-mono text-[10px] text-muted-foreground">
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
