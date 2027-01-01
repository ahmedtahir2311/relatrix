import type { Metadata } from "next";
import { Closing, PageOpening, PointSections, SafePath } from "@/features/marketing";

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
      "We ask you to confirm your email, so that nobody connects or shares anything in your name.",
      "You can delete your account yourself. Your designs, files and saved connections go with it, at once.",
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
      <PointSections sections={SECTIONS} />
      <Closing />
    </>
  );
}
