"use client";

import { useRef, useState } from "react";
import { useMotionValueEvent, useReducedMotion, useScroll } from "motion/react";
import * as m from "motion/react-m";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

const STEPS = [
  {
    title: "Draw it",
    text: "Add tables and columns on a canvas. Already have one? Import it from your database, or paste the CREATE TABLE statements.",
  },
  {
    title: "Link it",
    text: "Drag from one column to another to relate two tables. Relatrix checks the schema as you go and tells you what won’t work.",
  },
  {
    title: "Fill it",
    text: "Choose how many rows each table gets, up to 10,000. Orders come after sign-ups, totals add up, and a few customers buy the most.",
  },
  {
    title: "Send it",
    text: "Download SQL, CSV or JSON. Or connect a database, and Relatrix creates the tables and inserts the rows for you.",
  },
];

export function HowItWorks(): React.ReactElement {
  const list = useRef<HTMLOListElement>(null);
  const reduce = useReducedMotion();
  const [lit, setLit] = useState(1);
  const { scrollYProgress } = useScroll({ target: list, offset: ["start 70%", "end 65%"] });
  // Each step lights up as the line reaches its number
  useMotionValueEvent(scrollYProgress, "change", (p) => setLit(1 + Math.min(STEPS.length - 1, Math.floor(p * STEPS.length + 0.02))));
  const shown = reduce ? STEPS.length : lit;

  return (
    <section id="how" className="mx-auto grid max-w-[1440px] gap-x-10 gap-y-14 px-(--gutter) py-(--section) lg:grid-cols-12">
      <div className="lg:col-span-5">
        <Reveal className="lg:sticky lg:top-36">
          <h2 className="mk-display max-w-[11ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">
            From a drawing <em>to a working database</em>
          </h2>
        </Reveal>
      </div>
      <div className="relative lg:col-span-6 lg:col-start-7">
        <div aria-hidden="true" className="absolute top-6 bottom-24 left-[23px] w-0.5 bg-border">
          <m.div className="h-full origin-top bg-primary" style={{ scaleY: reduce ? 1 : scrollYProgress }} />
        </div>
        <ol ref={list} className="relative space-y-14 lg:space-y-20">
          {STEPS.map((s, i) => (
            <li key={s.title} className={cn("flex gap-6 sm:gap-9", i < shown && "is-lit")}>
              <span aria-hidden="true" className="mk-step-node grid size-12 shrink-0 place-items-center rounded-full bg-background text-lg tabular-nums">
                {i + 1}
              </span>
              <Reveal>
                <h3 className="mk-display text-[clamp(1.9rem,2.8vw,2.6rem)]">{s.title}</h3>
                <p className="mt-3 max-w-[48ch] text-lg text-pretty text-muted-foreground">{s.text}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
