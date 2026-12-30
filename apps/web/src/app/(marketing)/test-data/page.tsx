import type { Metadata } from "next";
import { AnswerKey, Closing, FactList, JobTimeline, Languages, OrderScrubber, Outputs, PageOpening, Reveal, Threads } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Linked test data for PostgreSQL and MySQL",
  description: "Generate up to 100,000 rows per table in 18 languages and regions, with every foreign key pointing at a row that exists. Export SQL, CSV or JSON, or insert directly.",
  alternates: { canonical: "/test-data" },
};

const FACTS = [
  { title: "Large when you need it", text: "Up to 500,000 rows in one job, over all its tables. It runs on the server, so you can leave the page." },
  { title: "Beside the rows you have", text: "Added to a database, new rows take the next free keys, and the ones already there stay as they are." },
  { title: "Difficult on purpose", text: "Mix in the longest names, right-to-left text, emoji and leap days, and get a list of which row tests what." },
  { title: "Easy to redo", text: "Run a job again with the same settings for fresh rows. Delete a job, and its file is deleted with it." },
];

export default function TestDataPage(): React.ReactElement {
  return (
    <>
      <PageOpening threads="cross" title={<>Test data <em>that holds together</em></>}>
        Up to 100,000 rows for each table, with every foreign key pointing at a row that exists.
      </PageOpening>
      <section className="mx-auto grid max-w-[1440px] gap-7 px-(--gutter) py-(--section)">
        <Reveal><OrderScrubber /></Reveal>
        <Reveal><JobTimeline /></Reveal>
      </section>
      <AnswerKey />
      <Threads />
      <Languages />
      <Outputs />
      <FactList facts={FACTS} />
      <Closing />
    </>
  );
}
