import type { Metadata } from "next";
import { AccountLink, FactList, LinkRows, PageOpening, Reveal, RunIt, SiteLink } from "@/features/marketing";
import { REPO_URL } from "@/lib/site";

const GUIDE = `${REPO_URL}/blob/main/docs/guides/deploying.md`;

export const metadata: Metadata = {
  title: "Run Relatrix on your own computer or server",
  description: "Start Relatrix with Docker, Node and pnpm. What each part does, what you can leave out, and how to put it online for your team.",
  alternates: { canonical: "/self-hosting" },
};

const WAYS = [
  { href: `${REPO_URL}#look-around-without-a-backend`, title: "Only look around", text: "The demo mode needs Node and pnpm, and nothing else. It runs in the browser on sample data, and the files it makes are real." },
  { href: `${REPO_URL}#run-all-of-it`, title: "On your computer", text: "Everything, for you alone. It can also reach databases on the same computer." },
  { href: GUIDE, title: "On a server", text: "For your team. The web app is set up for Netlify, and the API is a Docker image that needs PostgreSQL and Redis." },
];
const PARTS = [
  { title: "PostgreSQL and Redis", text: "Needed. One keeps accounts and designs, the other keeps the queue of jobs, sessions and limits." },
  { title: "A place for files", text: "Needed on a server. A folder on a volume is enough for one container. Use a private S3 bucket for more." },
  { title: "A test server", text: "Optional. A second PostgreSQL that holds nothing else, for rehearsals, query tests and the check on tenants." },
  { title: "Mail", text: "Optional. Each person can connect their own under Integrations. One for the whole server lets everyone else reset a password too." },
  { title: "Error reports", text: "Optional. Each person can connect their own Sentry project under Integrations. Until then, nothing is sent anywhere." },
];

export default function SelfHostingPage(): React.ReactElement {
  return (
    <>
      <PageOpening
        threads="spread"
        title={<>Run it <em>where you like</em></>}
        action={<><AccountLink /><SiteLink href={GUIDE} className="mk-underline mk-link py-2">Read the guide</SiteLink></>}
      >
        On your own computer or your own server, your designs and passwords stay with you.
      </PageOpening>
      <RunIt />
      <section className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
        <Reveal className="mb-10 lg:mb-14"><h2 className="mk-display max-w-[17ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">Three ways, <em>from small to shared</em></h2></Reveal>
        <LinkRows rows={WAYS} />
      </section>
      <FactList title={<>What it needs, <em>and what it doesn’t</em></>} facts={PARTS} />
    </>
  );
}
