"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

interface Props {
  /** 7 × 24 matrix [day][hour] = count. day 0 = Mon */
  matrix: number[][];
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOUR_LABELS = [0, 6, 12, 18];

export function ActivityHeatmap({ matrix }: Props): React.ReactElement {
  const [hover, setHover] = useState<{ day: number; hour: number } | null>(null);

  const max = Math.max(1, ...matrix.flat());

  const cellColor = (v: number): string => {
    if (v === 0) return "var(--panel-2)";
    const intensity = Math.min(1, v / max);
    const stops = [
      { t: 0.0, hex: "#1e293b" },
      { t: 0.25, hex: "#3730a3" },
      { t: 0.5, hex: "#6366f1" },
      { t: 0.75, hex: "#a78bfa" },
      { t: 1.0, hex: "#f0abfc" },
    ];
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1];
      const b = stops[i];
      if (intensity <= b.t) {
        const t = (intensity - a.t) / (b.t - a.t || 1);
        return mix(a.hex, b.hex, t);
      }
    }
    return stops[stops.length - 1].hex;
  };

  return (
    <div>
      <div className="flex gap-1">
        {/* Day labels */}
        <div className="flex w-8 flex-col gap-[3px] pt-4">
          {DAYS.map((d) => (
            <div
              key={d}
              className="flex h-3.5 items-center text-[9px] font-mono text-muted-foreground"
            >
              {d}
            </div>
          ))}
        </div>

        {/* Heatmap grid */}
        <div className="flex-1">
          <div className="mb-1 flex justify-between font-mono text-[9px] text-muted-foreground">
            {HOUR_LABELS.map((h) => (
              <span key={h}>{String(h).padStart(2, "0")}:00</span>
            ))}
          </div>
          <div className="grid grid-cols-24 gap-[2px]" style={{ gridTemplateColumns: "repeat(24, minmax(0,1fr))" }}>
            {matrix.map((row, day) =>
              row.map((v, hour) => (
                <div
                  key={`${day}-${hour}`}
                  onMouseEnter={() => setHover({ day, hour })}
                  onMouseLeave={() => setHover(null)}
                  className={cn(
                    "h-3.5 cursor-pointer rounded-[2px] transition-transform hover:scale-110",
                    hover?.day === day && hover?.hour === hour && "ring-1 ring-primary",
                  )}
                  style={{ backgroundColor: cellColor(v) }}
                  aria-label={`${DAYS[day]} ${String(hour).padStart(2, "0")}:00 — ${v} jobs`}
                />
              )),
            )}
          </div>
        </div>
      </div>

      {/* Footer: tooltip + legend */}
      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="text-[10px] text-muted-foreground">
          {hover ? (
            <span>
              <span className="font-mono text-foreground">{DAYS[hover.day]}</span> ·{" "}
              <span className="font-mono text-foreground">
                {String(hover.hour).padStart(2, "0")}:00
              </span>{" "}
              · {matrix[hover.day][hover.hour]} jobs
            </span>
          ) : (
            <span>Hover a cell for details</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 text-[9px] text-muted-foreground">
          <span>Less</span>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <span
              key={t}
              className="h-2.5 w-2.5 rounded-[2px]"
              style={{ backgroundColor: cellColor(t * max) }}
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}

function mix(a: string, b: string, t: number): string {
  const pa = parseHex(a);
  const pb = parseHex(b);
  const r = Math.round(pa.r + (pb.r - pa.r) * t);
  const g = Math.round(pa.g + (pb.g - pa.g) * t);
  const bl = Math.round(pa.b + (pb.b - pa.b) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

function parseHex(hex: string): { r: number; g: number; b: number } {
  const v = hex.replace("#", "");
  return {
    r: parseInt(v.slice(0, 2), 16),
    g: parseInt(v.slice(2, 4), 16),
    b: parseInt(v.slice(4, 6), 16),
  };
}
