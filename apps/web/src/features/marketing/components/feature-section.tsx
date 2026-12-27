import { Reveal } from "./reveal";

/** A heading with a few words beside it, and the thing itself below at full width. */
export function FeatureSection({ title, text, children }: { title: React.ReactNode; text: string; children: React.ReactNode }): React.ReactElement {
  return (
    <section className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      <Reveal className="grid gap-x-10 gap-y-5 lg:grid-cols-12 lg:items-end">
        <h2 className="mk-display max-w-[15ch] text-[clamp(2.4rem,4.6vw,4.25rem)] lg:col-span-7">{title}</h2>
        <p className="max-w-[48ch] text-lg text-pretty text-muted-foreground lg:col-span-5">{text}</p>
      </Reveal>
      <Reveal className="mt-10 lg:mt-12">{children}</Reveal>
    </section>
  );
}

/** Short facts, one to a line, for what needs no picture. */
export function FactList({ facts }: { facts: Array<{ title: string; text: string }> }): React.ReactElement {
  return (
    <dl className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      {facts.map((f) => (
        <div key={f.title} className="grid gap-x-10 gap-y-1 border-t border-border py-7 lg:grid-cols-12 lg:items-baseline">
          <dt className="mk-display text-[clamp(1.7rem,2.6vw,2.4rem)] lg:col-span-5">{f.title}</dt>
          <dd className="max-w-[56ch] text-lg text-pretty text-muted-foreground lg:col-span-6 lg:col-start-7">{f.text}</dd>
        </div>
      ))}
    </dl>
  );
}
