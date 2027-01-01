import type { Metadata } from "next";
import { Closing, CodeTabs, EXAMPLES_IN_CODE, FactList, FeatureSection, GuideSteps, INSTALL, INSTALL_FROM_SOURCE, PageOpening, SEED_COMMAND, SiteLink } from "@/features/marketing";
import { ON_NPM, REPO_URL } from "@/lib/site";

const GUIDE = `${REPO_URL}/blob/main/docs/guides/using-the-package.md`;

export const metadata: Metadata = {
  title: "Use your test data in code: the relatrix npm package",
  description: "Fill PostgreSQL or MySQL from one recipe file, in Vitest, Jest, GitHub Actions or a terminal. A step-by-step guide with examples to copy.",
  alternates: { canonical: "/npm-package" },
};

const STEPS = [
  {
    title: "Save a recipe",
    text: "Open a design, choose Generate, then Save as a recipe. Download relatrix.json and put it in your project, next to package.json.",
  },
  {
    title: "Install the package",
    text: ON_NPM ? "It needs Node 22 or newer. It asks for no account." : "It is finished, but not on npm yet. For now you make it from the repository and install the file. It needs Node 24 to make, and Node 22 or newer to use.",
    code: ON_NPM ? INSTALL : INSTALL_FROM_SOURCE,
  },
  {
    title: "Fill a database",
    text: "Give it the address of an empty database for development. It creates the tables, adds the rows and prints how many each table got.",
    code: SEED_COMMAND,
  },
  {
    title: "Get the rows in a test",
    text: "seed() does the same from code, and gives back the rows of each table by its name. So a test knows what is in the database without looking it up.",
    code: `const { customers, orders } = await seed('relatrix.json', { url, replace: true });

customers[0].email;
orders.length;`,
  },
];
const OPTIONS = [
  { title: "url", text: "Which database: an address that starts with postgresql:// or mysql://. The command also reads it from DATABASE_URL." },
  { title: "replace", text: "Drops the recipe’s tables first, with everything in them, and starts over. Use it for tests, never for data you want to keep." },
  { title: "allowRemote", text: <>Without it, replace only works on your own computer. In the command it is <span className="whitespace-nowrap">--yes</span>.</> },
];
const PROBLEMS = [
  { title: "No rows were added", text: "The tables hold rows already. Nothing was changed. Add replace to start over." },
  { title: "Two tests get in each other’s way", text: "Test files often run at the same time. Fill the database once before all of them, or give each file a database of its own." },
  { title: "The rows changed", text: "They follow the recipe and the version of the package. Keep relatrix.json and your lock file in Git, and everyone has the same." },
];

export default function NpmPackagePage(): React.ReactElement {
  return (
    <>
      <PageOpening
        threads="spread"
        title={<>Your test data, <em>in your code</em></>}
        action={<SiteLink href={GUIDE} className="mk-underline mk-link py-2">Read it on GitHub</SiteLink>}
      >
        One file holds the design. The relatrix package turns it into a filled database, with the same rows every time.
      </PageOpening>
      <GuideSteps title={<>From a design <em>to a test</em></>} steps={STEPS} />
      <FeatureSection title={<>Examples <em>to copy</em></>} text="They use the ready-made shop. Change the address and the names of the tables to yours.">
        <CodeTabs label="Example" items={EXAMPLES_IN_CODE} />
      </FeatureSection>
      <FactList title={<>Three <em>options</em></>} facts={OPTIONS} />
      <FactList title={<>When something <em>goes wrong</em></>} facts={PROBLEMS} />
      <Closing />
    </>
  );
}
