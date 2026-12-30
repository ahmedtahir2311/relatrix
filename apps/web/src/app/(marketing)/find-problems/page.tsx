import type { Metadata } from "next";
import { Closing, DifficultValues, FeatureSection, HeldFeature, LiveShop, PageOpening, QueryGrowth, TenantWall } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Find slow queries, data leaks and broken layouts early",
  description: "Time your queries on 100 times the data, check that one customer can’t reach another’s rows, and fill your app with values that break things.",
  alternates: { canonical: "/find-problems" },
};

export default function FindProblemsPage(): React.ReactElement {
  return (
    <>
      <PageOpening threads="apart" title={<>Find out <em>before your users do</em></>}>
        Relatrix knows your tables and can fill them, so it can also try to break them. All the results here are real ones.
      </PageOpening>
      <HeldFeature steps={4} title={<>Fast today, <em>slow next year</em></>} text="Paste the queries your app runs. Relatrix times them on 10 and 100 times the rows, and tries indexes until one clearly helps.">
        <QueryGrowth />
      </HeldFeature>
      <HeldFeature steps={2} title={<>Can one customer <em>see another’s rows?</em></>} text="Relatrix fills an app for two customers, signs in as one, and tries to reach the other. Then it writes the rules that close the gaps, and tries again. For PostgreSQL.">
        <TenantWall />
      </HeldFeature>
      <FeatureSection title={<>Names that <em>break the page</em></>} text="Difficult data mixes values like these into as many rows as you like, and tells you which row tests what.">
        <DifficultValues />
      </FeatureSection>
      <FeatureSection title={<>A shop <em>that is open</em></>} text="Live data keeps new orders, payments and deliveries coming into your own database, up to an hour a second. Stop it, take every row out again, or replay the same day.">
        <LiveShop />
      </FeatureSection>
      <Closing />
    </>
  );
}
