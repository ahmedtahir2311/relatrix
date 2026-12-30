"use client";

import * as m from "motion/react-m";

/** A rule that is drawn from the left the first time it is seen. */
export function Line({ className = "" }: { className?: string }): React.ReactElement {
  return (
    <m.span
      data-reveal
      aria-hidden="true"
      className={`block h-px origin-left bg-border ${className}`}
      initial={{ scaleX: 0 }}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true, margin: "0px 0px -60px" }}
      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
    />
  );
}
