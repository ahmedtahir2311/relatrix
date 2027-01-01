import { IN_CI, IN_ONE_TEST, ON_THE_COMMAND_LINE } from "../lib/package-data";
import { CodeTabs } from "./code-tabs";
import { FeatureSection } from "./feature-section";
import { SiteLink } from "./site-link";

/** On the home page: the same data from a test, a workflow or a terminal. */
export function InYourCode(): React.ReactElement {
  return (
    <FeatureSection title={<>Then use it <em>in your code</em></>} text="Save a design as one small file in your project. The relatrix package fills a database from it, in a test, in CI or from a terminal.">
      <CodeTabs label="Where you use it" items={[IN_ONE_TEST, ON_THE_COMMAND_LINE, IN_CI]} />
      <p className="mt-7"><SiteLink href="/npm-package" className="mk-underline mk-link py-2 text-lg">How to install and use the package</SiteLink></p>
    </FeatureSection>
  );
}
