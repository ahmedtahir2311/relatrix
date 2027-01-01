import type { Metadata } from "next";
import { Closing, CodeTabs, FactList, FeatureSection, HeldFeature, IN_CI, IN_ONE_TEST, ON_THE_COMMAND_LINE, PageOpening, RecipeRun, SiteLink } from "@/features/marketing";

export const metadata: Metadata = {
  title: "The same test data for a whole team and CI",
  description: "Keep one recipe file with your code. It gives every developer and every CI run the same database, from the command line, a GitHub workflow or a test.",
  alternates: { canonical: "/teams" },
};

const FACTS = [
  { title: "No account in CI", text: "The recipe holds the whole design. The command needs the file and a database, and nothing from us." },
  { title: "It checks itself", text: "If the recipe says orders grow 8% a month, relatrix check runs the SQL that proves it, and fails the build when the answer is wrong." },
  { title: "Or send a link", text: "A teammate with an account opens it and gets a copy of the design and its settings. You can switch the link off." },
  { title: "Careful with real data", text: "Without being told to replace, it only fills empty tables. To drop tables on another computer, it wants a second yes." },
];

export default function TeamsPage(): React.ReactElement {
  return (
    <>
      <PageOpening threads="spread" title={<>Everyone gets <em>the same rows</em></>}>
        “It works with my data” ends here. One small file in your repository makes the same database everywhere.
      </PageOpening>
      <HeldFeature steps={3} title={<>One file, <em>three computers</em></>} text="This is what the command prints for a small shop. Change who runs it, and compare the rows.">
        <RecipeRun />
      </HeldFeature>
      <FeatureSection title={<>Where your <em>tests run</em></>} text="A step in a GitHub workflow, a line in Vitest or Jest, or the command itself. All three read the same file.">
        <CodeTabs label="Where" items={[IN_CI, IN_ONE_TEST, ON_THE_COMMAND_LINE]} />
        <p className="mt-7"><SiteLink href="/npm-package" className="mk-underline mk-link py-2 text-lg">How to install and use the package</SiteLink></p>
      </FeatureSection>
      <FactList facts={FACTS} />
      <Closing />
    </>
  );
}
