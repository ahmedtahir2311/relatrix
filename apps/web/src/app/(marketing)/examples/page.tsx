import type { Metadata } from "next";
import { Closing, Examples, FactList, PageOpening, Receipt } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Example databases: shop, SaaS, clinic and school",
  description: "Four ready-made database designs with test data that adds up. Look through the tables and rows here, then start from one.",
  alternates: { canonical: "/examples" },
};

const FACTS = [
  { title: "Yours from the first click", text: "An example becomes a design of your own. Rename a table, add a column, or delete half of it." },
  { title: "With data right away", text: "The generator knows these tables, so the first job already has totals that agree." },
];

export default function ExamplesPage(): React.ReactElement {
  return (
    <>
      <PageOpening threads="cross" title={<>Four businesses, <em>ready to open</em></>}>
        Start from a design that is already drawn. Pick a table to see rows that Relatrix made for it.
      </PageOpening>
      <Examples />
      <Receipt />
      <FactList facts={FACTS} />
      <Closing />
    </>
  );
}
