"use client";

import { useId, useMemo, useState } from "react";

interface Point {
  label: string;
  value: number;
}

interface Props {
  data: Point[];
  height?: number;
  color?: string; // accepts CSS color
  showAxis?: boolean;
}

export function AreaChart({
  data,
  height = 180,
  color = "var(--primary)",
  showAxis = true,
}: Props): React.ReactElement {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);

  const { paths, points, max, ticks } = useMemo(() => {
    const w = 100;
    const h = 100;
    const max = Math.max(...data.map((d) => d.value), 1);
    const step = data.length > 1 ? w / (data.length - 1) : 0;
    const points = data.map((d, i) => ({
      x: i * step,
      y: h - (d.value / max) * h,
      label: d.label,
      value: d.value,
    }));
    const line = points.map((p) => `${p.x},${p.y}`).join(" L ");
    const linePath = `M ${line}`;
    const areaPath = `M 0,${h} L ${line} L ${w},${h} Z`;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((p) => ({
      y: h - p * h,
      value: Math.round(max * p),
    }));
    return { paths: { linePath, areaPath }, points, max, ticks };
  }, [data]);

  return (
    <div className="flex w-full gap-2">
      {showAxis && (
        <div className="flex w-12 flex-col justify-between py-1 text-right font-mono text-[9px] text-muted-foreground">
          {ticks
            .slice()
            .reverse()
            .map((t) => (
              <span key={t.value}>{formatTickValue(t.value)}</span>
            ))}
        </div>
      )}
      <div className="relative flex-1" style={{ height }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
          <defs>
            <linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          {/* Grid lines */}
          {ticks.map((t) => (
            <line
              key={t.y}
              x1={0}
              y1={t.y}
              x2={100}
              y2={t.y}
              stroke="var(--border)"
              strokeWidth={0.2}
              strokeDasharray="0.6 0.6"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={paths.areaPath} fill={`url(#area-${id})`} />
          <path
            d={paths.linePath}
            fill="none"
            stroke={color}
            strokeWidth={0.6}
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Hover hit areas */}
          {points.map((p, i) => (
            <rect
              key={i}
              x={i === 0 ? 0 : p.x - 100 / (points.length * 2)}
              y={0}
              width={100 / points.length}
              height={100}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          ))}
          {/* Hover indicator */}
          {hover !== null && (
            <>
              <line
                x1={points[hover].x}
                y1={0}
                x2={points[hover].x}
                y2={100}
                stroke={color}
                strokeWidth={0.4}
                strokeDasharray="0.8 0.8"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={points[hover].x}
                cy={points[hover].y}
                r={1.5}
                fill="var(--panel)"
                stroke={color}
                strokeWidth={0.8}
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
        </svg>

        {/* Tooltip */}
        {hover !== null && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-md border border-border bg-panel-3 px-2 py-1 shadow-lg"
            style={{
              left: `${points[hover].x}%`,
              top: `${points[hover].y}%`,
            }}
          >
            <div className="text-[9px] uppercase tracking-wider text-muted-foreground">
              {points[hover].label}
            </div>
            <div className="font-mono text-xs font-semibold">
              {points[hover].value.toLocaleString()}
            </div>
          </div>
        )}

        {/* X-axis labels (sample to avoid overlap) */}
        {showAxis && (
          <div className="absolute inset-x-0 bottom-[-18px] flex justify-between font-mono text-[9px] text-muted-foreground">
            {sampleEvenly(data, 5).map((d, i) => (
              <span key={i}>{d.label}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function formatTickValue(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return String(n);
}

function sampleEvenly<T>(arr: T[], count: number): T[] {
  if (arr.length <= count) return arr;
  const step = (arr.length - 1) / (count - 1);
  return Array.from({ length: count }, (_, i) => arr[Math.round(i * step)]);
}
