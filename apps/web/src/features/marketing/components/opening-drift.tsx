"use client";

import { useRef } from "react";
import { useScroll, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";

const COUNT = 7;
const across = (i: number): number => 30 + i * 57;
/** Where thread `i` starts and ends. */
const SHAPES = {
  /** Many come together in one. */
  gather: (i: number) => [across(i), 200],
  /** One leads to many. */
  spread: (i: number) => [200, across(i)],
  /** Each finds the one it belongs to. */
  cross: (i: number) => [across(i), across((i * 3 + 2) % COUNT)],
  /** Side by side, and never touching. */
  apart: (i: number) => [across(i), i < 4 ? across(i) - 20 * i : across(i) + 20 * (COUNT - 1 - i)],
} satisfies Record<string, (i: number) => number[]>;
export type OpeningShape = keyof typeof SHAPES;

/** The opening stays behind a little as the page leaves it. The threads beside it say what the page is about. */
export function OpeningDrift({ shape, children }: { shape: OpeningShape; children: React.ReactNode }): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const p = useSpring(scrollYProgress, { stiffness: 200, damping: 30, restDelta: 0.001 });
  const y = useTransform(p, [0, 1], [0, 90]);
  const opacity = useTransform(p, [0.25, 1], [1, 0]);
  return (
    <div ref={ref} className="mx-auto max-w-[1440px] px-(--gutter) pt-40 pb-4 sm:pt-52">
      <svg aria-hidden="true" viewBox="0 0 400 600" preserveAspectRatio="none" fill="none" className="mk-opening-threads">
        {Array.from({ length: COUNT }, (_, i) => {
          const [from, to] = SHAPES[shape](i);
          return <path key={i} d={`M${from} 0 C ${from} 330, ${to} 250, ${to} 600`} vectorEffect="non-scaling-stroke" />;
        })}
      </svg>
      <m.div data-parallax className="relative" style={{ y, opacity }}>{children}</m.div>
    </div>
  );
}
