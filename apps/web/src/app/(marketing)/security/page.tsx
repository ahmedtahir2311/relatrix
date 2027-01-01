import type { Metadata } from "next";
import { Closing, Line, PageOpening, Reveal, SafePath } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Security",
  description: "How Relatrix stores database passwords, connects to your databases and protects your account.",
  alternates: { canonical: "/security" },
};

// Each claim is implemented and described in docs/security/security-model.md.
// Change both together.
const SECTIONS = [
  {
    title: "Your database passwords",
    points: [
      "Only you can reveal a saved one, and no more than 10 times a minute.",
      "The key that encrypts them is kept apart from the database that holds them.",
      "Connecting is optional. Everything can be exported as a file instead.",
    ],
  },
  {
    title: "Connecting to your database",
    points: [
      "Replace mode, which deletes tables, is never the default. A change that deletes data needs a separate yes.",
      "Your queries are tested on a server that holds nothing else, in a database that is thrown away afterwards.",
      "The SQL editor runs what you type, with the rights of the user you connect as. Give Relatrix a database user with only the access it needs.",
    ],
  },
  {
    title: "Your account",
    points: [
      "Your password is stored as a hash, not as text.",
      "Changing it signs out every other session.",
      "Your schemas, jobs and connections are visible to your account only. A design you share by link can be opened with that link until you switch it off.",
    ],
  },
  {
    title: "AI and assistants",
    points: [
      "An AI service is asked only when you ask, on your own key. It gets names and types, never rows or passwords.",
      "A coding assistant’s key opens only the designs you pick. What it proposes waits until you accept.",
      "An access key is shown once. Only a hash of it is stored.",
    ],
  },
  {
    title: "Files you make",
    points: [
      "A generated file can be downloaded by its owner only, or through an assistant’s key that they allowed to generate data.",
      "Deleting a job deletes its file.",
      "A Prisma, Drizzle or SQL file you import is read in your browser and never run.",
    ],
  },
  {
    title: "When something breaks",
    points: [
      "Error reports to whoever runs the server leave out request contents, passwords, tokens and your account details.",
      "Errors from your own database are shown to you. They go to error tracking only if you connect a Sentry project of your own.",
      "Found a weakness? SECURITY.md in the repository says how to report it in private.",
    ],
  },
];

export default function SecurityPage(): React.ReactElement {
  return (
    <>
      <PageOpening threads="apart" title={<>What happens <em>to your data</em></>} action={null}>
        Relatrix can hold the keys to your databases. This is how it treats them, in plain words.
      </PageOpening>
      <SafePath />
      <div className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
        {SECTIONS.map((s) => (
          <section key={s.title} className="relative grid gap-x-10 gap-y-6 py-12 lg:grid-cols-12 lg:py-16">
            <Line className="absolute inset-x-0 top-0" />
            <Reveal className="lg:col-span-5">
              <h2 className="mk-display max-w-[14ch] text-[clamp(2rem,3.2vw,3rem)]">{s.title}</h2>
            </Reveal>
            <ul className="space-y-5 lg:col-span-6 lg:col-start-7">
              {s.points.map((p, i) => <li key={p} className="max-w-[58ch] text-lg text-pretty text-foreground/85"><Reveal order={i}>{p}</Reveal></li>)}
            </ul>
          </section>
        ))}
      </div>
      <Closing />
    </>
  );
}
