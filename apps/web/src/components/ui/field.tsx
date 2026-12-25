"use client";

import { useId } from "react";
import { CircleAlert } from "lucide-react";
import { Label } from "@/components/ui/label";
import { FieldContext } from "@/components/ui/field-context";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  hint?: string;
  error?: string | null;
  /** Shown at the end of the label row, e.g. a "Forgot password?" link. */
  extra?: React.ReactNode;
  className?: string;
  /** One Input, Textarea or Select. */
  children: React.ReactNode;
}

/** Label, control, hint and error, linked together for screen readers. */
export function Field({ label, hint, error, extra, className, children }: Props): React.ReactElement {
  const id = useId();
  const messageId = `${id}-message`;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={id} className="text-xs font-medium text-foreground">
          {label}
        </Label>
        {extra}
      </div>
      <FieldContext.Provider
        value={{ id, describedBy: error || hint ? messageId : undefined, invalid: Boolean(error) }}
      >
        {children}
      </FieldContext.Provider>
      {error ? (
        <p id={messageId} role="alert" className="flex items-start gap-1.5 text-xs text-danger">
          <CircleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : (
        hint && (
          <p id={messageId} className="text-xs text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
