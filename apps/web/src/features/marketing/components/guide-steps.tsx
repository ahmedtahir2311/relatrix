import { Line } from "./line";
import { Reveal } from "./reveal";

export interface GuideStep {
  title: string;
  text: React.ReactNode;
  code?: string;
}

/** What to do, in order: the words on one side, what to type on the other. */
export function GuideSteps({ title, steps }: { title: React.ReactNode; steps: GuideStep[] }): React.ReactElement {
  return (
    <section className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      <Reveal className="mb-10 lg:mb-14"><h2 className="mk-display max-w-[17ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">{title}</h2></Reveal>
      <ol>
        {steps.map((s) => (
          <li key={s.title} className="relative grid grid-cols-1 gap-x-10 gap-y-6 py-9 lg:grid-cols-12 lg:py-12">
            <Line className="absolute inset-x-0 top-0" />
            <Reveal className="lg:col-span-5">
              <h3 className="mk-display text-[clamp(1.7rem,2.6vw,2.4rem)]">{s.title}</h3>
              <p className="mt-3 max-w-[44ch] text-lg text-pretty text-muted-foreground">{s.text}</p>
            </Reveal>
            {s.code && (
              <Reveal className="min-w-0 lg:col-span-7" order={1}>
                <pre translate="no" tabIndex={0} aria-label={`${s.title}: what to type`} className="mk-card overflow-x-auto p-6 font-mono text-[13px] leading-7 text-foreground/85">{s.code}</pre>
              </Reveal>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
