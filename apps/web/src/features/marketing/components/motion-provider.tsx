"use client";

import { LazyMotion, MotionConfig, domAnimation } from "motion/react";

/** Loads only the animation features the public pages use, and drops movement for people who ask for less. */
export function MotionProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
