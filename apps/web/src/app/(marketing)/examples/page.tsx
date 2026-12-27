import type { Metadata } from "next";
import { Closing, Examples, PageOpening } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Example databases: shop, SaaS, clinic and school",
  description: "Four ready-made database designs with test data that adds up. Look through the tables and rows here, then start from one.",
  alternates: { canonical: "/examples" },
};

export default function ExamplesPage(): React.ReactElement {
  return (
    <>
      <PageOpening title={<>Four businesses, <em>ready to open</em></>}>
        Start from a design that is already drawn. Pick a table to see rows that Relatrix made for it.
      </PageOpening>
      <Examples />
      <Closing />
    </>
  );
}
