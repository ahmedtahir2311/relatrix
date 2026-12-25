"use client";

import { useId, useState } from "react";

interface Point {
  label: string;
  value: number;
}

interface Props {
  data: Point[];
  /** Describes the chart to screen readers. */
  label: string;
  height?: number;
}

/** Whole-number ticks from 0 to at least `max`: 1, 2 or 5 times a power of ten apart. */
export function niceTicks(max: number, target = 4): number[] {
  const rough = Math.max(max, 1) / target;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 1);
  const count = Math.ceil(Math.max(max, 1) / step);
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

export function AreaChart({ data, label, height = 180 }: Props): React.ReactElement {
  const gradientId = useId();
  const [hover, setHover] = useState<number | null>(null);

  const ticks = niceTicks(Math.max(...data.map((d) => d.value), 0));
  const top = ticks[ticks.length - 1];
  const step = data.length > 1 ? 100 / (data.length - 1) : 0;
  const points = data.map((d, i) => ({ ...d, x: i * step, y: 100 - (d.value / top) * 100 }));
  const line = points.map((p) => `${p.x},${p.y}`).join(" L ");
  const active = hover === null ? null : points[hover];
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const peak = data.reduce((a, b) => (b.value > a.value ? b : a), data[0]);

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>): void => {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - box.left) / box.width;
    setHover(Math.min(data.length - 1, Math.max(0, Math.round(ratio * (data.length - 1)))));
  };

  return (
    <div className="flex w-full gap-3 pb-6 text-[11px] text-muted-foreground tabular-nums">
      <div className="relative w-6 shrink-0 text-right" style={{ height }} aria-hidden="true">
        {ticks.map((t) => (
          <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(t / top) * 100}%` }}>
            {t.toLocaleString()}
          </span>
        ))}
      </div>

      <div
        role="img"
        aria-label={`${label}. ${total} in total; the most in a day was ${peak?.value ?? 0}, on ${peak?.label ?? "no day"}.`}
        className="relative min-w-0 flex-1 touch-pan-y"
        style={{ height }}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(null)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.28} />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
            </linearGradient>
          </defs>
          {ticks.map((t) => (
            <line
              key={t}
              x1={0}
              x2={100}
              y1={100 - (t / top) * 100}
              y2={100 - (t / top) * 100}
              stroke="var(--border)"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <path d={`M 0,100 L ${line} L 100,100 Z`} fill={`url(#${gradientId})`} />
          <path
            d={`M ${line}`}
            fill="none"
            stroke="var(--brand)"
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {active && (
          // HTML, not SVG: the SVG is stretched, which would turn the dot into an ellipse
          <div className="pointer-events-none absolute inset-y-0" style={{ left: `${active.x}%` }}>
            <div className="absolute inset-y-0 w-px -translate-x-1/2 bg-brand/50" />
            <div
              className="absolute size-2.5 -translate-1/2 rounded-full border-2 border-brand bg-panel"
              style={{ top: `${active.y}%` }}
            />
            <div
              className="absolute top-0 rounded-md border border-border bg-panel-3 px-2.5 py-1.5 whitespace-nowrap shadow-lg"
              style={{ transform: `translateX(${active.x > 80 ? "calc(-100% - 8px)" : "8px"})` }}
            >
              <span className="font-semibold text-foreground">{active.value.toLocaleString()}</span> {active.label}
            </div>
          </div>
        )}

        <div className="absolute inset-x-0 top-full flex justify-between pt-2 whitespace-nowrap" aria-hidden="true">
          {sampleEvenly(data, 4).map((d) => (
            <span key={d.label}>{d.label}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function sampleEvenly<T>(items: T[], count: number): T[] {
  if (items.length <= count) return items;
  const step = (items.length - 1) / (count - 1);
  return Array.from({ length: count }, (_, i) => items[Math.round(i * step)]);
}
