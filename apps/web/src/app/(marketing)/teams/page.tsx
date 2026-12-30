import type { Metadata } from "next";
import { Closing, CodeTabs, FactList, FeatureSection, HeldFeature, PageOpening, RecipeRun } from "@/features/marketing";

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
  { title: "Not published yet", text: "The npm package and the GitHub Action are finished but not released. For now they run inside the Relatrix repository." },
];

const WAYS = [
  {
    name: "GitHub Actions",
    file: ".github/workflows/test.yml",
    text: `- uses: relatrix/seed-action@v1
  with:
    recipe: shop.recipe.json
    url: \${{ env.DATABASE_URL }}
    check: true

- run: npm test`,
  },
  {
    name: "Vitest or Jest",
    file: "orders.test.ts",
    text: `import { seed } from '@relatrix/cli';

beforeAll(async () => {
  const { customers } = await seed('shop.recipe.json', {
    url: testDb,
    replace: true,
  });
});`,
  },
  {
    name: "Command line",
    file: "In a terminal",
    text: `# Create the tables that are missing, and fill them
relatrix seed shop.recipe.json --url postgresql://localhost/shop_dev

# Run the answer key against it
relatrix check shop.recipe.json --url postgresql://localhost/shop_dev

# Or write it as SQL, or as models
relatrix sql shop.recipe.json
relatrix code shop.recipe.json --format prisma`,
  },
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
        <CodeTabs label="Where" items={WAYS} />
      </FeatureSection>
      <FactList facts={FACTS} />
      <Closing />
    </>
  );
}
