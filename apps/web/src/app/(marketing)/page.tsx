import type { Metadata } from "next";
import { Closing, Gallery, Hero, HowItWorks, Languages, Outputs, Questions, Safety, Showcase, Threads } from "@/features/marketing";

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
      <Threads />
      <Gallery />
      <Languages />
      <Outputs />
      <Safety />
      <Questions />
      <Closing />
    </>
  );
}
