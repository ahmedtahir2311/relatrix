import type { Metadata } from "next";
import { Closing, CodeFiles, FactList, FeatureSection, PageOpening, RecipeRun } from "@/features/marketing";

export const metadata: Metadata = {
  title: "The same test data for a whole team and CI",
  description: "Keep one recipe file with your code. It gives every developer and every CI run the same database, with files for Prisma and Drizzle.",
  alternates: { canonical: "/teams" },
};

const FACTS = [
  { title: "No account in CI", text: "The recipe holds the whole design. The command needs the file and a database, and nothing from us." },
  { title: "It checks itself", text: "If the recipe says orders grow 8% a month, relatrix check runs the SQL that proves it, and fails the build when the answer is wrong." },
  { title: "Or send a link", text: "A teammate with an account opens it and gets a copy of the design and its settings. You can switch the link off." },
  { title: "Not on npm yet", text: "For now the command runs from the Relatrix repository." },
];

export default function TeamsPage(): React.ReactElement {
  return (
    <>
      <PageOpening title={<>Everyone gets <em>the same rows</em></>}>
        “It works with my data” ends here. One small file in your repository makes the same database everywhere.
      </PageOpening>
      <FeatureSection title={<>One file, <em>three computers</em></>} text="This is what the command prints for a small shop. Change who runs it, and compare the rows.">
        <RecipeRun />
      </FeatureSection>
      <FeatureSection title={<>For the tools <em>you already use</em></>} text="Types for your tables and a seed file with the rows, for Prisma 6 or Drizzle.">
        <CodeFiles />
      </FeatureSection>
      <FactList facts={FACTS} />
      <Closing />
    </>
  );
}
