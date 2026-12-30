"use client";

import { useRef } from "react";
import { useScroll, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";

/** Comes up to full size while it scrolls into view, and back when it leaves again. */
export function Lift({ children, className }: { children: React.ReactNode; className?: string }): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 45%"] });
  const p = useSpring(scrollYProgress, { stiffness: 200, damping: 30, restDelta: 0.001 });
  const scale = useTransform(p, [0, 1], [0.93, 1]);
  const y = useTransform(p, [0, 1], [56, 0]);
  return (
    <div ref={ref} className={className}>
      <m.div data-parallax style={{ scale, y }}>{children}</m.div>
    </div>
  );
}
