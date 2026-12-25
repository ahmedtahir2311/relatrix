"use client";

import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";

const STAGGER = 0.07;
const MAX_DELAY = 0.32;

/**
 * Brings its content in the first time any of it scrolls into view, so a block
 * taller than the screen can't stay hidden. `order` staggers neighbours.
 */
export function Reveal({ children, className, order = 0 }: {
  children: React.ReactNode;
  className?: string;
  order?: number;
}): React.ReactElement {
  const reduce = useReducedMotion();
  return (
    <m.div
      data-reveal
      className={className}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some", margin: "0px 0px -60px" }}
      transition={reduce ? { duration: 0.12 } : { duration: 0.56, ease: [0.16, 1, 0.3, 1], delay: Math.min(order * STAGGER, MAX_DELAY) }}
    >
      {children}
    </m.div>
  );
}
