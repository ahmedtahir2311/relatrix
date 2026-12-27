"use client";

import { useRef, type CSSProperties } from "react";
import { useScroll, useSpring } from "motion/react";
import * as m from "motion/react-m";
import { cn } from "@/lib/utils";

/** Settles in about 0.4 seconds, without a bounce. */
const FOLLOW = { stiffness: 200, damping: 30, restDelta: 0.0005 };

/**
 * A screen that stands still while the page scrolls past it. The stage gets
 * --p, from 0 to 1, and its CSS turns that into movement (marketing.css,
 * "Pinned scenes"). With reduced motion, without scripts and on very low
 * screens nothing is pinned: the stage shows its finished picture instead.
 */
export function Pin({ screens, id, className, children }: {
  /** How far to scroll through it, in screens. */
  screens: number;
  id?: string;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const p = useSpring(scrollYProgress, FOLLOW);
  return (
    <section ref={ref} id={id} className="mk-pin" style={{ "--screens": screens } as CSSProperties}>
      <m.div className={cn("mk-stage", className)} style={{ "--p": p } as never}>{children}</m.div>
    </section>
  );
}
