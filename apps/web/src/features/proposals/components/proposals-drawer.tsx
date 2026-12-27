"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { SideDrawer } from "@/components/ui/side-drawer";
import { cn, formatRelative } from "@/lib/utils";
import { applyProposal, type DdlLine, type Proposal, type Schema } from "@relatrix/contracts";
import { useDecideProposal, useProposals } from "../hooks/use-proposals";

interface Props {
  schema: Schema;
  open: boolean;
  onClose: () => void;
  /** Saves the schema with a proposal in it. Rejects when that failed, after telling the user. */
  onApply: (schema: Schema) => Promise<unknown>;
  onUndo: () => void;
}

/** What assistants would like to change. Each waits for a yes or a no. */
export function ProposalsDrawer({ schema, open, onClose, onApply, onUndo }: Props): React.ReactElement {
  const proposals = useProposals(schema.id);
  const decide = useDecideProposal(schema.id);

  const accept = async (proposal: Proposal): Promise<void> => {
    const { schema: next, changed } = applyProposal(schema, proposal);
    if (!changed) return;
    try {
      // The design first: a proposal marked as accepted without its change would be lost
      await onApply(next);
    } catch {
      return; // onApply has told the user
    }
    try {
      await decide.mutateAsync({ id: proposal.id, accept: true });
      toast.success("Added to your design", { action: { label: "Undo", onClick: onUndo } });
    } catch (err) {
      toast.error("Your design has the change, but the proposal is still listed", { description: (err as Error).message });
    }
  };
  const refuse = async (proposal: Proposal): Promise<void> => {
    try {
      await decide.mutateAsync({ id: proposal.id, accept: false });
    } catch (err) {
      toast.error("Couldn’t refuse it", { description: (err as Error).message });
    }
  };

  return (
    <SideDrawer title="Proposals" open={open} onClose={onClose}>
      {proposals.isError && !proposals.data ? (
        <ErrorState title="Couldn’t load the proposals" error={proposals.error} onRetry={() => void proposals.refetch()} retrying={proposals.isFetching} />
      ) : !proposals.data ? (
        <p role="status" className="text-xs text-muted-foreground">Loading…</p>
      ) : proposals.data.length === 0 ? (
        <p className="text-[13px] text-pretty text-muted-foreground">
          Nothing waits for you. When a coding assistant wants to change this design, it asks here. You can connect one
          under <Link href="/integrations" className="text-brand underline underline-offset-4">Integrations</Link>.
        </p>
      ) : (
        <>
          <p className="text-[13px] text-pretty text-muted-foreground">Accepting changes this design, not a database. You can undo it.</p>
          <ul className="mt-4 space-y-4">
            {proposals.data.map((p) => (
              <Item key={p.id} proposal={p} schema={schema} busy={decide.isPending} onAccept={() => void accept(p)} onRefuse={() => void refuse(p)} />
            ))}
          </ul>
        </>
      )}
    </SideDrawer>
  );
}

function Item({ proposal, schema, busy, onAccept, onRefuse }: { proposal: Proposal; schema: Schema; busy: boolean; onAccept: () => void; onRefuse: () => void }): React.ReactElement {
  // Worked out on the design as it is now, which may have changed since
  const { lines, changed } = useMemo(() => applyProposal(schema, proposal), [schema, proposal]);
  return (
    <li className="rounded-md border border-border bg-panel-2 p-3">
      <h3 className="text-[13px] font-medium text-pretty break-words">{proposal.summary}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">{proposal.from}, {formatRelative(proposal.createdAt)}</p>
      <ul className="mt-3 space-y-1 font-mono text-xs leading-5" aria-label="What it does">
        {lines.map((l, i) => <Line key={i} line={l} />)}
      </ul>
      {proposal.sql && (
        <details className="mt-3">
          <summary className="w-fit cursor-pointer text-xs text-muted-foreground hover:text-foreground">As it was sent</summary>
          <pre translate="no" className="mt-2 max-h-64 overflow-auto rounded bg-background p-2 font-mono text-xs">{proposal.sql}</pre>
        </details>
      )}
      {!changed && <p className="mt-3 text-xs text-warn">The design has changed since, so nothing in this fits any more.</p>}
      <div className="mt-3 flex gap-2">
        {changed && <Button size="sm" disabled={busy} aria-label={`Accept: ${proposal.summary}`} onClick={onAccept}><Check aria-hidden="true" />Accept</Button>}
        <Button size="sm" variant="outline" disabled={busy} aria-label={`Refuse: ${proposal.summary}`} onClick={onRefuse}><X aria-hidden="true" />Refuse</Button>
      </div>
    </li>
  );
}

function Line({ line: { type, message } }: { line: DdlLine }): React.ReactElement {
  const drops = type === "ok" && /\bDROP\b/.test(message);
  return (
    <li className={cn("break-words whitespace-pre-wrap", drops ? "text-danger-soft" : type === "ok" ? "text-foreground" : type === "info" ? "text-muted-foreground" : "text-warn")}>
      {type === "error" ? "Doesn’t fit: " : ""}{message}
    </li>
  );
}
