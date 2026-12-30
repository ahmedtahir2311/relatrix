"use client";

import * as m from "motion/react-m";
import { AccountLink } from "./account-link";
import { Reveal } from "./reveal";

export function Closing(): React.ReactElement {
  return (
    <section className="px-(--gutter) py-(--section) text-center">
      <Reveal className="mx-auto flex max-w-[900px] flex-col items-center">
        {/* The two tables the page began with */}
        <div aria-hidden="true" translate="no" className="mb-10 flex w-full max-w-[420px] items-center font-mono text-sm">
          <span className="rounded-xl border border-border bg-[#6366f126] px-4 py-2.5">customers</span>
          <span className="h-10 min-w-0 flex-1">
            <m.svg
              data-thread
              viewBox="0 0 100 40"
              preserveAspectRatio="none"
              className="size-full overflow-visible"
              fill="none"
              initial={{ clipPath: "inset(0% 100% 0% 0%)" }}
              whileInView={{ clipPath: "inset(0% 0% 0% 0%)" }}
              viewport={{ once: true }}
              transition={{ duration: 0.9, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <path d="M0 20 C 35 -10, 65 50, 100 20" stroke="var(--primary)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </m.svg>
          </span>
          <span className="rounded-xl border border-border bg-[#22c55e26] px-4 py-2.5">orders</span>
        </div>
        <h2 className="mk-display text-[clamp(2.7rem,7vw,6.5rem)]">
          Start with <em>two tables</em>
        </h2>
        <p className="mt-6 max-w-[44ch] text-lg text-pretty text-muted-foreground">
          Draw them, link them, and ask for a hundred rows. You’ll know quickly whether it helps.
        </p>
        <AccountLink className="mt-9" />
      </Reveal>
    </section>
  );
}
