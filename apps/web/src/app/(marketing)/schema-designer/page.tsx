import type { Metadata } from "next";
import { Closing, DrawFromSql, FactList, FlipCard, Gallery, Outputs, PageOpening, Reveal } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Visual schema designer for PostgreSQL and MySQL",
  description: "Draw tables, columns and relationships on a canvas, or paste CREATE TABLE statements. Problems show as you work, and the SQL is always one click away.",
  alternates: { canonical: "/schema-designer" },
};

const DETAILS = [
  { title: "Links are drawn", text: "Drag from one column to another to relate two tables, and say how many rows may belong to one." },
  { title: "Easy to take back", text: "Undo and redo cover the whole drawing, and one button lays out the tables for you." },
];
const MORE = [
  { title: "Start from a sentence", text: "With your own AI key, describe the app and look over a draft of its tables. You can also ask what a design is missing." },
  { title: "Start from what you have", text: "Import a live database, or a Prisma, Drizzle or SQL file." },
  { title: "Versions to go back to", text: "Save the design under a name, see what changed since, and go back to it. The newest 50 are kept." },
];

export default function SchemaDesignerPage(): React.ReactElement {
  return (
    <>
      <PageOpening threads="cross" title={<>See your schema <em>before you build it</em></>}>
        Draw tables and relationships on a canvas, and Relatrix writes the CREATE TABLE statements for PostgreSQL or MySQL.
      </PageOpening>
      <DrawFromSql />
      <section className="mx-auto grid max-w-[1440px] gap-x-10 gap-y-16 px-(--gutter) py-(--section) lg:grid-cols-12">
        <Reveal className="lg:col-span-6"><FlipCard /></Reveal>
        <div className="flex flex-col justify-center gap-12 lg:col-span-5 lg:col-start-8">
          {DETAILS.map((d, i) => (
            <Reveal key={d.title} order={i}>
              <h2 className="mk-display text-[clamp(1.8rem,2.6vw,2.4rem)]">{d.title}</h2>
              <p className="mt-2 max-w-[50ch] text-lg text-pretty text-muted-foreground">{d.text}</p>
            </Reveal>
          ))}
        </div>
      </section>
      <Gallery />
      <Outputs />
      <FactList facts={MORE} />
      <Closing />
    </>
  );
}
