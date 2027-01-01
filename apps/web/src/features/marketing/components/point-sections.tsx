import type { ReactNode } from "react";
import { Line } from "./line";
import { Reveal } from "./reveal";

export interface PointSection {
  title: string;
  points: ReactNode[];
}

/** Headings on the left, and what there is to know about each on the right. */
export function PointSections({ sections }: { sections: PointSection[] }): React.ReactElement {
  return (
    <div className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      {sections.map((s) => (
        <section key={s.title} className="relative grid gap-x-10 gap-y-6 py-12 lg:grid-cols-12 lg:py-16">
          <Line className="absolute inset-x-0 top-0" />
          <Reveal className="lg:col-span-5">
            <h2 className="mk-display max-w-[14ch] text-[clamp(2rem,3.2vw,3rem)]">{s.title}</h2>
          </Reveal>
          <ul className="space-y-5 lg:col-span-6 lg:col-start-7">
            {s.points.map((p, i) => <li key={i} className="max-w-[58ch] text-lg text-pretty text-foreground/85"><Reveal order={i}>{p}</Reveal></li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}
