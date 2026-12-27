"use client";

import Link from "next/link";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useConnectionsList } from "@/features/connections";
import type { DbDialect } from "@relatrix/contracts";

interface Option {
  value: string;
  label: string;
}

interface PickerProps {
  label: string;
  hint?: string;
  value: string | undefined;
  options: Option[];
  placeholder: string;
  error?: string | null;
  onChange: (value: string) => void;
}

export function Picker({ label, hint, value, options, placeholder, error, onChange }: PickerProps): React.ReactElement {
  return (
    <Field label={label} hint={hint} error={error}>
      <Select value={value ?? ""} onValueChange={onChange}>
        <SelectTrigger className="w-full min-w-0"><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent position="popper">
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function ConnectionPicker({ only, label = "Database", ...props }: Omit<PickerProps, "options" | "placeholder" | "label"> & { only?: DbDialect; label?: string }): React.ReactElement {
  const connections = useConnectionsList();
  const fitting = connections.data?.filter((c) => !only || c.dialect === only) ?? [];
  return (
    <div>
      <Picker
        {...props}
        label={label}
        options={fitting.map((c) => ({ value: c.id, label: `${c.name} · ${c.host}:${c.port}/${c.database}` }))}
        placeholder={connections.data && fitting.length === 0 ? "No saved connections" : "Select a saved connection"}
      />
      {connections.data && fitting.length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          Add {only === "postgresql" ? "a PostgreSQL one" : "one"} on the <Link href="/connections" className="text-brand underline underline-offset-4">Connections page</Link> first.
        </p>
      )}
    </div>
  );
}
