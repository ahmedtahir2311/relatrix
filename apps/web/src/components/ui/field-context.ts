"use client";

import { createContext, useContext } from "react";

export interface FieldControl {
  id: string;
  describedBy?: string;
  invalid: boolean;
}

/** Set by <Field>. Input, Textarea and SelectTrigger read it to link themselves to the label and error. */
export const FieldContext = createContext<FieldControl | null>(null);

interface ControlAria {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"];
}

/** Field attributes for a control. Anything the caller sets explicitly wins. */
export function useFieldControl(props: ControlAria): ControlAria {
  const field = useContext(FieldContext);
  return {
    id: props.id ?? field?.id,
    "aria-describedby": props["aria-describedby"] ?? field?.describedBy,
    "aria-invalid": props["aria-invalid"] ?? (field?.invalid || undefined),
  };
}
