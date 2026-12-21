"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, X } from "lucide-react";
import { useSchemaValidation } from "../hooks/use-schema-validation";
import { useSchemaEditorStore } from "../stores/schema.store";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type {
  Schema,
  ValidationIssue,
} from "@relatrix/contracts";

interface Props {
  schema: Schema;
}

export function ValidationBar({ schema }: Props): React.ReactElement {
  const { valid, issues } = useSchemaValidation(schema);
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");
  const [open, setOpen] = useState(false);
  const hasIssues = issues.length > 0;
  const expanded = open && hasIssues;

  const selectTable = useSchemaEditorStore((s) => s.selectTable);
  const selectColumn = useSchemaEditorStore((s) => s.selectColumn);
  const selectRelationship = useSchemaEditorStore((s) => s.selectRelationship);

  const onJump = (issue: ValidationIssue): void => {
    if (issue.columnId && issue.tableId) selectColumn(issue.tableId, issue.columnId);
    else if (issue.tableId) selectTable(issue.tableId);
    else if (issue.relationshipId) selectRelationship(issue.relationshipId);
    setOpen(false);
  };

  return (
    <div className="shrink-0 border-t border-border">
      {expanded && (
        <div className="max-h-56 overflow-y-auto border-b border-border bg-panel">
          <div className="flex items-center justify-between border-b border-border/60 px-4 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Issues ({issues.length})
            </span>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Close issues"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="left">Close</TooltipContent>
            </Tooltip>
          </div>
          <ul className="divide-y divide-border/60">
            {issues.map((issue, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => onJump(issue)}
                  className="flex w-full items-start gap-2 px-4 py-2 text-left hover:bg-panel-2"
                >
                  {issue.level === "error" ? (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider",
                          issue.level === "error"
                            ? "bg-danger/15 text-danger"
                            : "bg-warn/15 text-warn",
                        )}
                      >
                        {issue.code}
                      </span>
                      <span className="text-xs">{issue.message}</span>
                    </div>
                    {(issue.tableId || issue.columnId || issue.relationshipId) && (
                      <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                        {issue.tableId &&
                          `table: ${schema.tables.find((t) => t.id === issue.tableId)?.name ?? issue.tableId}`}
                        {issue.columnId && " · "}
                        {issue.columnId &&
                          `column: ${
                            schema.tables
                              .flatMap((t) => t.columns)
                              .find((c) => c.id === issue.columnId)?.name ?? issue.columnId
                          }`}
                        {issue.relationshipId && `relationship: ${issue.relationshipId}`}
                      </div>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        type="button"
        onClick={() => hasIssues && setOpen((o) => !o)}
        disabled={!hasIssues}
        className={cn(
          "flex h-9 w-full items-center justify-between px-4 text-[11px] transition",
          valid ? "bg-panel" : "bg-danger/10",
          hasIssues && "hover:bg-panel-2 cursor-pointer",
          !hasIssues && "cursor-default",
        )}
      >
        <div className="flex items-center gap-2">
          {valid ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-success" />
              <span className="text-success">Schema valid</span>
            </>
          ) : (
            <>
              <AlertTriangle className="h-3.5 w-3.5 text-danger" />
              <span className="text-danger">
                {errors.length} error{errors.length === 1 ? "" : "s"}
              </span>
            </>
          )}
          {warnings.length > 0 && (
            <span className="text-warn">
              · {warnings.length} warning{warnings.length === 1 ? "" : "s"}
            </span>
          )}
          {hasIssues && (
            <span className="ml-1 text-muted-foreground">
              {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-muted-foreground">
          <span>{schema.tables.length} tables</span>
          <span>·</span>
          <span>{schema.relationships.length} relationships</span>
          <span>·</span>
          <span>v{schema.version}</span>
        </div>
      </button>
    </div>
  );
}
