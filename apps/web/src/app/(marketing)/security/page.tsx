import type { Metadata } from "next";
import { Closing, PageOpening, Reveal } from "@/features/marketing";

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
      "They are encrypted with AES-256-GCM before they are stored.",
      "Lists of connections never include them. Only you can reveal one, and no more than 10 times a minute.",
      "Connecting is optional. Everything can be exported as a file instead.",
    ],
  },
  {
    title: "Connecting to your database",
    points: [
      "With SSL on, the server’s certificate is checked. You can allow a self-signed one for a single connection.",
      "Relatrix refuses to connect to private and internal network addresses.",
      "You can read a migration’s SQL before running it. Replace mode, which deletes tables, is never the default.",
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
    title: "When something breaks",
    points: [
      "Error reports leave out request contents, passwords, tokens and your account details.",
      "Errors from your own database are shown to you and are not sent to our error tracking.",
    ],
  },
];

export default function SecurityPage(): React.ReactElement {
  return (
    <>
      <PageOpening title={<>What happens <em>to your data</em></>} action={false}>
        Relatrix can hold the keys to your databases. This is how it treats them, in plain words.
      </PageOpening>
      <div className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
        {SECTIONS.map((s) => (
          <section key={s.title} className="grid gap-x-10 gap-y-6 border-t border-border py-12 lg:grid-cols-12 lg:py-16">
            <Reveal className="lg:col-span-5">
              <h2 className="mk-display max-w-[14ch] text-[clamp(2rem,3.2vw,3rem)]">{s.title}</h2>
            </Reveal>
            <ul className="space-y-5 lg:col-span-6 lg:col-start-7">
              {s.points.map((p) => <li key={p} className="max-w-[58ch] text-lg text-pretty text-foreground/85">{p}</li>)}
            </ul>
          </section>
        ))}
      </div>
      <Closing />
    </>
  );
}
