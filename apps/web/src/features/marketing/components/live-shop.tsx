"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useInView } from "motion/react";
import { useLessMotion } from "../lib/use-less-motion";
import { LIVE } from "../lib/examples-data";

const SHOWN = 7;
const TICK_MS = 1_100;

const time = (minute: number): string => `${String(7 + Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** A Friday of a live run, event by event. It waits while nobody looks, and can be paused. */
export function LiveShop(): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useLessMotion();
  const inView = useInView(ref, { amount: 0.3 });
  const [at, setAt] = useState(SHOWN);
  // Null until someone decides: then it plays, unless they ask for less motion
  const [choice, setChoice] = useState<boolean | null>(null);
  const playing = choice ?? !reduce;

  useEffect(() => {
    if (!playing || !inView) return;
    const timer = setInterval(() => setAt((n) => (n >= LIVE.length ? SHOWN : n + 1)), TICK_MS);
    return () => clearInterval(timer);
  }, [playing, inView]);

  const events = LIVE.slice(Math.max(0, at - SHOWN), at).map((e, i) => ({ minute: e[0], text: e[1], key: Math.max(0, at - SHOWN) + i })).reverse();
  return (
    <div ref={ref} className="mk-card p-6 sm:p-9">
      <div className="flex items-center justify-between gap-6">
        <p><span className="font-serif text-[2.4rem] leading-none tabular-nums">{time(events[0].minute)}</span><span className="text-muted-foreground max-sm:mt-1 max-sm:block sm:ml-3">on a Friday in December</span></p>
        <button type="button" onClick={() => setChoice(!playing)} className="mk-press inline-flex h-11 shrink-0 items-center gap-2.5 rounded-full bg-panel-3 px-5 text-[15px] font-medium">
          {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          {playing ? "Pause" : "Play"}
        </button>
      </div>
      <ul className="mt-7 font-mono text-sm" aria-label="Latest changes in the database">
        {events.map((e, i) => (
          <li key={e.key} className="mk-value flex gap-6 border-t border-border py-3" style={{ opacity: 1 - i * 0.08 }}>
            <span className="w-12 shrink-0 text-muted-foreground tabular-nums">{time(e.minute)}</span>
            <span className={e.text.startsWith("New") ? "" : "text-brand"}>{e.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
