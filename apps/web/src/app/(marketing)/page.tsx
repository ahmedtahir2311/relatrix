import type { Metadata } from "next";
import { AnswerKey, Closing, Discover, Hero, HowItWorks, InYourCode, OpenSourceNote, Outputs, Questions, Rehearsal, Safety, Showcase, Threads } from "@/features/marketing";

export const metadata: Metadata = {
  title: { absolute: "Relatrix: draw a database, fill it with data that fits" },
  description: "Open source tool for PostgreSQL and MySQL. Draw tables and relationships, generate linked test data, and get the SQL to create it all.",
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
      <InYourCode />
      <Discover />
      <Safety />
      <OpenSourceNote />
      <Questions />
      <Closing />
    </>
  );
}
