import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { GLOSSARY, type Term } from "@/lib/glossary";

/** Says in plain words what a button does, when it is pointed at or focused. */
export function Explained({ term, children }: { term: Term; children: React.ReactElement }): React.ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-56 text-pretty">{GLOSSARY[term].text}</TooltipContent>
    </Tooltip>
  );
}
