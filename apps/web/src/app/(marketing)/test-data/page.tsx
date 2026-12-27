import type { Metadata } from "next";
import { AnswerKey, Closing, JobTimeline, Languages, OrderScrubber, Outputs, PageOpening, Reveal, Threads } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Linked test data for PostgreSQL and MySQL",
  description: "Generate up to 100,000 rows per table in 18 languages and regions, with every foreign key pointing at a row that exists. Export SQL, CSV or JSON, or insert directly.",
  alternates: { canonical: "/test-data" },
};

export default function TestDataPage(): React.ReactElement {
  return (
    <>
      <PageOpening title={<>Test data <em>that holds together</em></>}>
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
      <Closing />
    </>
  );
}
