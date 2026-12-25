import type { Metadata } from "next";
import { Closing, FlipCard, Gallery, Outputs, PageOpening, Reveal } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Visual schema designer for PostgreSQL and MySQL",
  description: "Draw tables, columns and relationships on a canvas, or paste CREATE TABLE statements. Problems show as you work, and the SQL is always one click away.",
  alternates: { canonical: "/schema-designer" },
};

const DETAILS = [
  { title: "Draw or type", text: "Drag from one column to another to relate two tables. Or open the SQL drawer: CREATE, DROP, add or drop a column, rename a table. The canvas follows." },
  { title: "Told early", text: "The schema is checked while you edit, so a foreign key with the wrong type or a table with no columns shows up before the migration does." },
  { title: "Easy to take back", text: "Undo and redo cover the whole drawing, and one button lays out the tables for you." },
];

export default function SchemaDesignerPage(): React.ReactElement {
  return (
    <>
      <PageOpening title={<>See your schema <em>before you build it</em></>}>
        Draw tables and relationships on a canvas, and Relatrix writes the CREATE TABLE statements for PostgreSQL or MySQL.
      </PageOpening>
      <section className="mx-auto grid max-w-[1440px] gap-x-10 gap-y-16 px-(--gutter) py-(--section) lg:grid-cols-12">
        <Reveal className="lg:col-span-6"><FlipCard /></Reveal>
        <div className="flex flex-col justify-center gap-12 lg:col-span-5 lg:col-start-8">
          {DETAILS.map((d) => (
            <Reveal key={d.title}>
              <h2 className="mk-display text-[clamp(1.8rem,2.6vw,2.4rem)]">{d.title}</h2>
              <p className="mt-2 max-w-[50ch] text-lg text-pretty text-muted-foreground">{d.text}</p>
            </Reveal>
          ))}
        </div>
      </section>
      <Gallery />
      <Outputs />
      <Closing />
    </>
  );
}
