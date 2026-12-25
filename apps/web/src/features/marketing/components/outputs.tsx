import { Reveal } from "./reveal";

const OUTPUTS = [
  { name: "SQL", text: "INSERT statements for PostgreSQL or MySQL, in an order the database accepts." },
  { name: "CSV", text: "One file for each table, ready for a spreadsheet or a COPY." },
  { name: "JSON", text: "Every table in one file, for fixtures and mock APIs." },
  { name: "Your database", text: "Rows go straight into a connected database while you watch the progress." },
  { name: "A migration", text: "CREATE TABLE statements as a file, or run for you. Safe mode skips tables that already exist." },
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
