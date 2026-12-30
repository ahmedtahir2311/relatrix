import type { Metadata } from "next";
import { Closing, FactList, FeatureSection, KeyLimits, PageOpening, ProposalScene } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Database design with Claude Code, Cursor and other assistants",
  description: "Let a coding assistant read your schema, propose changes and generate test data over MCP, within limits you set. Nothing changes until you accept.",
  alternates: { canonical: "/coding-assistants" },
};

const ASSISTANTS = [
  { title: "It works with yours", text: "Claude Code, Cursor and any other assistant that speaks MCP over HTTP. Relatrix gives you the line to paste." },
  { title: "Its SQL is never run", text: "The statements are read into the design, like the ones you type. They don’t touch a database." },
  { title: "Everything is written down", text: "Each call is logged with the name of its key, and the log is kept for 90 days." },
  { title: "Easy to end", text: "A key can expire on its own. Delete it, or change your password, and it stops working." },
];
const OWN_KEY = [
  { title: "Describe an app", text: "Write a sentence or two and get a draft of its tables, with fitting test data. You look it over before anything is created." },
  { title: "Ask what is missing", text: "Get suggestions for keys, links, tables and indexes in a design you have. Add the ones you agree with. An index comes as SQL to copy." },
  { title: "It sees names, not rows", text: "The service gets what you typed, or the names and types of tables and columns. Never rows, default values or connections." },
  { title: "On your own account", text: "It uses your key from Anthropic or OpenAI, which is encrypted before it is stored. You pay them, and Relatrix adds nothing." },
];

export default function CodingAssistantsPage(): React.ReactElement {
  return (
    <>
      <PageOpening title={<>Let it suggest. <em>You decide.</em></>}>
        Your coding assistant can read a design, propose a change and make test data for it. The last word stays with you.
      </PageOpening>
      <ProposalScene />
      <FeatureSection title={<>One key, <em>with your limits</em></>} text="An assistant gets a key of its own, for the designs you pick. A tool the key doesn’t allow is not offered at all. Try the switches.">
        <KeyLimits />
      </FeatureSection>
      <FactList facts={ASSISTANTS} />
      <FactList title={<>Or ask an AI <em>inside Relatrix</em></>} facts={OWN_KEY} />
      <Closing />
    </>
  );
}
