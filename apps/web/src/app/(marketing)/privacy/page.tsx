import type { Metadata } from "next";
import { PageOpening, PointSections, type PointSection } from "@/features/marketing";
import { IS_DEMO } from "@/lib/demo";
import { CONTACT_EMAIL, OPERATOR, REPO_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What Relatrix keeps about you, why, who else gets to see it, and how to delete it.",
  alternates: { canonical: "/privacy" },
};

const LINK = "underline decoration-foreground/40 underline-offset-4 hover:decoration-foreground";
const who = OPERATOR ?? "whoever runs this copy of Relatrix";

// Each sentence is true of the code: docs/security/security-model.md says
// where. Change both together, and the date
const LAST_CHANGED = "1 January 2027";

const DEMO: PointSection = {
  title: "This site is the demo",
  points: [
    "It has no server that takes your data. What you type and change stays in this browser, and “Start over” deletes it.",
    "The rest of this page is about Relatrix with a real account.",
  ],
};

const SECTIONS: PointSection[] = [
  {
    title: "Who is responsible",
    points: [
      <>On this site, “we” is {who}.</>,
      "Relatrix is open source, so others can run it too. Then they decide about the data on their server, and we get none of it.",
    ],
  },
  {
    title: "What we keep",
    points: [
      "Your account: name, email address and, if you add one, the address of a picture. Of your password we keep a hash, which can’t be turned back into it.",
      "Your work: schemas and their versions, recipes, jobs, Lab results, and the files you generate.",
      "What you connect: the address and user name of a database or mail server, and its password or key, encrypted.",
      "For access keys: a hash of each, and a list of what it was used for in the last 90 days.",
      "An error from your database is kept with the job it stopped. It can quote a value from it.",
    ],
  },
  {
    title: "What we don’t",
    points: [
      "We have no ads, no analytics and no tracking cookies, and we don’t sell data.",
      "Rows from your databases are shown to you when you ask for them, and not kept.",
      "Your browser stores your session and settings such as the width of the menu. Signing out deletes the session.",
    ],
  },
  {
    title: "Why we may",
    points: [
      "We need your account and your work to give you the service you signed up for.",
      "We limit how often an address can call us, to keep accounts safe. For that we keep a hash of your network address for about a minute.",
      "We email you to confirm your address and to reset your password. We send no newsletter.",
    ],
  },
  {
    title: "Who else sees it",
    points: [
      "The companies that host this site, its database and files, and send its email. Like any host, they can log the network addresses that call them.",
      "An AI service, only when you ask it something and on your own key. It gets what you typed, or the names and types in your design.",
      "Error tracking, if we use it, gets what broke in our code. Requests, passwords and account details are left out.",
      "Whoever you choose: services you connect, assistants you give a key, and people who have a link you shared.",
    ],
  },
  {
    title: "How long we keep it",
    points: [
      "Until you delete it, or your account.",
      "Deleting your account removes it at once, with your schemas, jobs, files, connections, integrations, access keys and shared links.",
      "Backups and server logs can hold traces for a while, until newer ones take their place.",
      "Rows you wrote to your own databases stay there, and so do copies that others made from a recipe you shared.",
    ],
  },
  {
    title: "What you can do",
    points: [
      "Change your name and email, or delete your account, under Account settings. You need nobody’s help for it.",
      "Take your work along: every design and every generated file can be downloaded.",
      "Ask what we have about you, have it corrected, or object to how we use it. Many countries give you the right to, and to complain to their data protection authority.",
    ],
  },
  {
    title: "Questions and changes",
    points: [
      CONTACT_EMAIL
        ? <>Write to <a href={`mailto:${CONTACT_EMAIL}`} className={LINK}>{CONTACT_EMAIL}</a>.</>
        : <>Ask in <a href={`${REPO_URL}/issues`} className={LINK}>an issue on GitHub</a>. Everyone can read it, so leave out anything private.</>,
      <>This page last changed on {LAST_CHANGED}.</>,
    ],
  },
];

export default function PrivacyPage(): React.ReactElement {
  return (
    <>
      <PageOpening threads="apart" title={<>What we know <em>about you</em></>} action={null}>
        As little as Relatrix needs to work. This is the privacy policy, in plain words.
      </PageOpening>
      <PointSections sections={IS_DEMO ? [DEMO, ...SECTIONS] : SECTIONS} />
    </>
  );
}
