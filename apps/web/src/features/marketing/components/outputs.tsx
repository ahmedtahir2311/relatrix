import { Reveal } from "./reveal";

const OUTPUTS = [
  { name: "SQL", text: "INSERT statements for PostgreSQL or MySQL, in an order the database accepts." },
  { name: "CSV", text: "One file for each table, ready for a spreadsheet or a COPY." },
  { name: "JSON", text: "Every table in one file, for fixtures and mock APIs." },
  { name: "A recipe", text: "One small file for your repository. It gives every teammate, and every CI run, the same rows." },
  { name: "Your database", text: "Rows go straight into a connected database while you watch the progress." },
  { name: "A migration", text: "New tables as a file, or created for you. Tables you already have are changed in place, and keep their rows." },
];

export function Outputs(): React.ReactElement {
  return (
    <section className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      <Reveal>
        <h2 className="mk-display max-w-[13ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">
          Take it with you, <em>in any form</em>
        </h2>
      </Reveal>
      <dl className="mt-14">
        {OUTPUTS.map((o) => (
          <div key={o.name} className="grid gap-x-10 gap-y-1 border-t border-border py-6 sm:py-8 lg:grid-cols-12 lg:items-baseline">
            <dt className="mk-display text-[clamp(1.9rem,3.2vw,3rem)] lg:col-span-6">{o.name}</dt>
            <dd className="max-w-[52ch] text-lg text-pretty text-muted-foreground lg:col-span-6">{o.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
