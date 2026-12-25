"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion, type AnimationPlaybackControls } from "motion/react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { LANES, TOTAL_ROWS, jobAt, laneSpan } from "../lib/job";

/** A 200-row job you can drag back and forth. */
export function JobTimeline(): React.ReactElement {
  const [percent, setPercent] = useState(62);
  const [playing, setPlaying] = useState(false);
  const run = useRef<AnimationPlaybackControls | null>(null);
  const reduce = useReducedMotion();
  const moment = jobAt(percent);

  useEffect(() => () => run.current?.stop(), []);

  const stop = (): void => {
    run.current?.stop();
    setPlaying(false);
  };

  const play = (): void => {
    if (reduce) return setPercent(100);
    const from = percent >= 100 ? 0 : percent;
    setPlaying(true);
    run.current = animate(from, 100, {
      duration: (4 * (100 - from)) / 100,
      ease: "linear",
      onUpdate: setPercent,
      onComplete: () => setPlaying(false),
    });
  };

  return (
    <div className="mk-card p-6 sm:p-9">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
        <div>
          <h3 className="mk-display text-[clamp(1.6rem,2.3vw,2.1rem)]">Parents first, then the rows that need them</h3>
          <p className="mt-2 max-w-[56ch] text-muted-foreground">Drag through a job of {TOTAL_ROWS} rows to see the order tables are filled in.</p>
        </div>
        <button
          type="button"
          onClick={playing ? stop : play}
          className="mk-press inline-flex h-11 items-center gap-2.5 rounded-full bg-panel-3 px-5 text-[15px] font-medium"
        >
          {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          {playing ? "Pause" : percent >= 100 ? "Play again" : "Play"}
        </button>
      </div>

      <div className="mk-scrub mt-8">
        {LANES.map((lane, i) => {
          const { start, width } = laneSpan(i);
          return (
            <div key={lane.table} className="border-t border-border/70 py-3 last:border-b">
              <div className="flex items-baseline justify-between gap-4 text-sm">
                <span translate="no" className="font-mono">{lane.table}</span>
                <span className="text-muted-foreground tabular-nums">{moment.rows[i]} of {lane.rows}</span>
              </div>
              <div className="mt-2 h-3 sm:h-4">
                <div className="h-full overflow-hidden rounded-full bg-panel-3" style={{ marginLeft: `${start * 100}%`, width: `${width * 100}%` }}>
                  <div
                    className="h-full origin-left rounded-full"
                    style={{ backgroundColor: lane.color, transform: `translateX(${(moment.rows[i] / lane.rows - 1) * 100}%)` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ transform: `translateX(${percent}%)` }}>
          <div className="relative -ml-px h-full w-0.5 bg-foreground">
            <span className="absolute -top-1.5 -left-[7px] size-4 rounded-full bg-foreground" />
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(percent)}
          onChange={(e) => {
            stop();
            setPercent(Number(e.target.value));
          }}
          aria-label="Position in the job"
          aria-valuetext={`${Math.round(percent)}%. ${moment.status}`}
        />
      </div>

      <p className="mt-6 flex flex-wrap justify-between gap-x-6 text-lg">
        <span className="flex items-center gap-3">
          <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", percent >= 100 ? "bg-success" : "bg-info", playing && "mk-pulse")} />
          {moment.status}
        </span>
        <span className="text-muted-foreground tabular-nums">{moment.total} of {TOTAL_ROWS} rows</span>
      </p>
    </div>
  );
}
