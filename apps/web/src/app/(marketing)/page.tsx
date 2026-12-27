import type { Metadata } from "next";
import { AnswerKey, Closing, Hero, HowItWorks, Outputs, Questions, Rehearsal, Safety, Showcase, Threads } from "@/features/marketing";

export const metadata: Metadata = {
  title: { absolute: "Relatrix: draw a database, fill it with data that fits" },
  description: "Draw tables and relationships, generate linked test data, and get the SQL to create it all in PostgreSQL or MySQL.",
  alternates: { canonical: "/" },
};

export default function HomePage(): React.ReactElement {
  return (
    <>
      <Hero />
      <HowItWorks />
      <Showcase />
      <AnswerKey />
      <Threads />
      <Rehearsal more />
      <Outputs />
      <Safety />
      <Questions />
      <Closing />
    </>
  );
}
