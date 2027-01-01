import { Lift } from "./lift";
import { Line } from "./line";
import { Reveal } from "./reveal";

/** A heading with a few words beside it, and the thing itself below at full width. */
export function FeatureSection({ title, text, children }: { title: React.ReactNode; text: string; children: React.ReactNode }): React.ReactElement {
  return (
    <section className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      <FeatureHeading title={title} text={text} />
      <Lift className="mt-10 lg:mt-12">{children}</Lift>
    </section>
  );
}

export function FeatureHeading({ title, text }: { title: React.ReactNode; text: string }): React.ReactElement {
  return (
    <div className="grid gap-x-10 gap-y-5 lg:grid-cols-12 lg:items-end">
      <Reveal className="lg:col-span-7"><h2 className="mk-display max-w-[15ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">{title}</h2></Reveal>
      <Reveal className="lg:col-span-5" order={1}><p className="max-w-[48ch] text-lg text-pretty text-muted-foreground">{text}</p></Reveal>
    </div>
  );
}

/** Short facts, one to a line, for what needs no picture. */
export function FactList({ title, facts }: { title?: React.ReactNode; facts: Array<{ title: string; text: React.ReactNode }> }): React.ReactElement {
  return (
    <section className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      {title && <Reveal className="mb-10 lg:mb-14"><h2 className="mk-display max-w-[17ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">{title}</h2></Reveal>}
      <dl>
        {facts.map((f) => (
          <div key={f.title} className="relative grid gap-x-10 gap-y-1 py-7 lg:grid-cols-12 lg:items-baseline">
            <dt className="mk-display text-[clamp(1.7rem,2.6vw,2.4rem)] lg:col-span-5"><Line className="absolute inset-x-0 top-0" /><Reveal>{f.title}</Reveal></dt>
            <dd className="max-w-[56ch] text-lg text-pretty text-muted-foreground lg:col-span-6 lg:col-start-7"><Reveal order={1}>{f.text}</Reveal></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
