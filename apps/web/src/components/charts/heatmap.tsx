"use client";

import { useState } from "react";

interface Props {
  /** 7 × 24 matrix [day][hour] = count. Day 0 = Monday. */
  matrix: number[][];
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOUR_LABELS = [0, 6, 12, 18];
const COLUMNS = { gridTemplateColumns: "2.25rem repeat(24, minmax(0, 1fr))" };

/** One hue, darker to lighter: more jobs read as brighter. */
function cellColor(share: number): string {
  if (share === 0) return "var(--panel-3)";
  return `color-mix(in oklab, var(--brand) ${Math.round(30 + share * 70)}%, var(--panel-3))`;
}

function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function ActivityHeatmap({ matrix }: Props): React.ReactElement {
  const [hover, setHover] = useState<{ day: number; hour: number } | null>(null);

  const max = Math.max(1, ...matrix.flat());
  let busiest = { day: 0, hour: 0 };
  matrix.forEach((row, day) =>
    row.forEach((count, hour) => {
      if (count > matrix[busiest.day][busiest.hour]) busiest = { day, hour };
    }),
  );
  const shown = hover ?? busiest;
  const count = matrix[shown.day][shown.hour];

  return (
    <div className="text-[11px] text-muted-foreground">
      <div
        role="img"
        aria-label={`Jobs by weekday and hour. Busiest: ${DAYS[busiest.day]} at ${hourLabel(busiest.hour)}, with ${matrix[busiest.day][busiest.hour]}.`}
        className="grid gap-[3px]"
        style={COLUMNS}
        onPointerLeave={() => setHover(null)}
      >
        {HOUR_LABELS.map((h) => (
          <span key={h} className="tabular-nums" style={{ gridColumn: `${h + 2} / span 6`, gridRow: 1 }}>
            {hourLabel(h)}
          </span>
        ))}
        {matrix.map((row, day) => (
          <div key={DAYS[day]} className="contents">
            <span className="flex h-5 items-center" style={{ gridColumn: 1, gridRow: day + 2 }}>{DAYS[day]}</span>
            {row.map((value, hour) => (
              <div
                key={hour}
                onPointerEnter={() => setHover({ day, hour })}
                className="h-5 rounded-[3px] hover:ring-1 hover:ring-foreground"
                style={{ gridColumn: hour + 2, gridRow: day + 2, backgroundColor: cellColor(value / max) }}
              />
            ))}
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs">
          {hover ? "" : "Busiest: "}
          <span className="text-foreground">{DAYS[shown.day]} {hourLabel(shown.hour)}</span>, {count}{" "}
          {count === 1 ? "job" : "jobs"}
        </span>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span>Fewer</span>
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <span key={t} className="size-3 rounded-[3px]" style={{ backgroundColor: cellColor(t) }} />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
