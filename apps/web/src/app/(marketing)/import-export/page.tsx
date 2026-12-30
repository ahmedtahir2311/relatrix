import type { Metadata } from "next";
import { Closing, CodeTabs, EXPORTS, FactList, FanOut, FeatureSection, PageOpening } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Import Prisma, Drizzle or SQL, export to nine formats",
  description: "Open a Prisma schema, a Drizzle file or SQL as a drawing. Export it to SQL, Prisma, Drizzle, TypeORM, SQLAlchemy, Django, Laravel, DBML or Mermaid.",
  alternates: { canonical: "/import-export" },
};

const FACTS = [
  { title: "Read in your browser", text: "A file of up to 5 MB is read on your computer and never run. Only the finished design is saved." },
  { title: "From a live database, too", text: "Connect PostgreSQL or MySQL, and its tables, keys and links are drawn as they are." },
  { title: "It says what it left out", text: "A design can’t hold enums, views, checks or indexes yet. After an import you get a list of what is different." },
  { title: "Rows come along", text: "For Prisma and Drizzle you also get a seed file, with up to 5,000 rows that fit the tables." },
];

export default function ImportExportPage(): React.ReactElement {
  return (
    <>
      <PageOpening threads="spread" title={<>Your schema, <em>in any language</em></>}>
        Bring the tables you already have, change them as a drawing, and take them to the tool you use next.
      </PageOpening>
      <FanOut />
      <FeatureSection title={<>The same two tables, <em>eight ways</em></>} text="What Relatrix writes for customers and orders, for PostgreSQL. SQL makes nine, and MySQL is a switch away.">
        <CodeTabs label="Format" items={EXPORTS} />
      </FeatureSection>
      <FactList title={<>What to know <em>before you start</em></>} facts={FACTS} />
      <Closing />
    </>
  );
}
