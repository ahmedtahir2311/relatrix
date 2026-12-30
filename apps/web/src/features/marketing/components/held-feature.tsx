"use client";

import { createContext, useContext, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useMotionValueEvent, useScroll } from "motion/react";
import { FeatureHeading } from "./feature-section";

/** Where the page stands still for it. The same words as in scenes.css, "Held features". */
const HOLDS = "(min-width: 1024px) and (min-height: 820px) and (prefers-reduced-motion: no-preference)";
const subscribe = (tell: () => void): (() => void) => {
  const query = window.matchMedia(HOLDS);
  query.addEventListener("change", tell);
  return () => query.removeEventListener("change", tell);
};

export const Step = createContext<number | null>(null);
/** Which step the scroll has reached, or null where nothing is held and the reader does it all. */
export const useStep = (): number | null => useContext(Step);

/** A feature section that stands still while scrolling works its controls. They can still be used by hand. */
export function HeldFeature({ title, text, steps, children }: { title: React.ReactNode; text: string; steps: number; children: React.ReactNode }): React.ReactElement {
  const ref = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  const holds = useSyncExternalStore(subscribe, () => window.matchMedia(HOLDS).matches, () => false);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (p) => setStep(Math.min(steps - 1, Math.floor(p * steps))));
  return (
    <section ref={ref} className="mk-hold" style={{ "--steps": steps } as CSSProperties}>
      <div className="mk-hold-stage mx-auto max-w-[1440px] px-(--gutter)">
        <FeatureHeading title={title} text={text} />
        <div className="mt-10"><Step value={holds ? step : null}>{children}</Step></div>
      </div>
    </section>
  );
}
