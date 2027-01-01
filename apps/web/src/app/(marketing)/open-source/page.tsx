import type { Metadata } from "next";
import { AccountLink, FactList, LinkRows, OpenBox, PageOpening, Reveal, SiteLink, Sponsor } from "@/features/marketing";
import { REPO_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Open source database design and test data",
  description: "Relatrix is open source under the Apache 2.0 license: the app, the server and the generator. Run it, change it, help build it, or sponsor the work.",
  alternates: { canonical: "/open-source" },
};

const HELP = [
  { title: "Report what breaks", text: "A design that shows the problem is worth more than a long description. The issue form asks for what is needed." },
  { title: "Fix something", text: "You don’t need to ask before fixing a bug. For a new feature, open an issue first, so nobody builds what won’t fit." },
  { title: "Tell us in private", text: "Found a security problem? Please don’t open an issue. SECURITY.md says how to report it." },
];
const WAYS = [
  { href: `${REPO_URL}/blob/main/docs/architecture/overview.md`, title: "How it is built", text: "The parts, how they work together, and where each thing lives." },
  { href: `${REPO_URL}/blob/main/docs/plans/roadmap.md`, title: "What is next", text: "What is done, what is left out, and what is still an idea." },
  { href: `${REPO_URL}/blob/main/CONTRIBUTING.md`, title: "How to contribute", text: "The commands, the tests, and what a pull request needs." },
  { href: "/self-hosting", title: "Run it yourself", text: "On your computer, on your own server, or as a demo without one." },
];

export default function OpenSourcePage(): React.ReactElement {
  return (
    <>
      <PageOpening
        title={<>All of it <em>is open</em></>}
        action={<><AccountLink /><SiteLink href={REPO_URL} className="mk-underline mk-link py-2">See the code on GitHub</SiteLink></>}
      >
        A tool that holds the keys to your databases should be one you can read, run and change yourself.
      </PageOpening>
      <OpenBox />
      <FactList title={<>Help <em>is welcome</em></>} facts={HELP} />
      <section className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
        <Reveal className="mb-10 lg:mb-14"><h2 className="mk-display max-w-[17ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">Where to <em>start reading</em></h2></Reveal>
        <LinkRows rows={WAYS} />
      </section>
      <Sponsor />
    </>
  );
}
