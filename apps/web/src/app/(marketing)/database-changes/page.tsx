import type { Metadata } from "next";
import { ChangeList, Closing, FactList, FeatureSection, PageOpening, Rehearsal } from "@/features/marketing";

export const metadata: Metadata = {
  title: "Change a live PostgreSQL or MySQL database",
  description: "Import a database, edit it as a drawing, and see every change with its risk before it runs. Rehearse it on a full-size copy, and go back to an earlier version.",
  alternates: { canonical: "/database-changes" },
};

const FACTS = [
  { title: "Import what you have", text: "Tables, keys and links are read from your database and laid out for you. What a design can’t hold, such as an enum or a view, is listed instead of lost quietly." },
  { title: "Renames stay renames", text: "Relatrix remembers what it last applied, so a column with a new name keeps its values instead of being dropped and made again." },
  { title: "It leaves strangers alone", text: "A table or column that was never in your design is mentioned, and never touched." },
  { title: "Versions to go back to", text: "Save a design under a name, see what changed since, and go back to it. The newest 50 are kept, and so is the design you go back from." },
];

export default function DatabaseChangesPage(): React.ReactElement {
  return (
    <>
      <PageOpening title={<>Change a live database <em>with your eyes open</em></>}>
        Edit the drawing. Relatrix works out what has to happen in the database, and what could go wrong.
      </PageOpening>
      <FeatureSection title={<>Every change, <em>with its risk</em></>} text="A real comparison: a small shop, edited, against the version before. Pick a change to see what it does.">
        <ChangeList />
      </FeatureSection>
      <Rehearsal />
      <FactList facts={FACTS} />
      <Closing />
    </>
  );
}
