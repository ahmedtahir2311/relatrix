"use client";

import Link from "next/link";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useConnectionsList } from "@/features/connections";

interface Props {
  label: string;
  value: string | undefined;
  error?: string | null;
  onChange: (connectionId: string) => void;
}

/** Picks a saved connection, or says where to add one. */
export function ConnectionSelect({ label, value, error, onChange }: Props): React.ReactElement {
  const connections = useConnectionsList();
  const isEmpty = connections.data?.length === 0;
  return (
    <div className="mt-4">
      <Field label={label} error={error}>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger className="w-full min-w-0">
            <SelectValue placeholder={isEmpty ? "No saved connections" : "Select a saved connection"} />
          </SelectTrigger>
          <SelectContent position="popper">
            {connections.data?.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name} · {c.host}:{c.port}/{c.database}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {isEmpty && (
        <p className="mt-2 text-xs text-muted-foreground">
          Add one on the <Link href="/connections" className="text-brand underline underline-offset-4">Connections page</Link> first.
        </p>
      )}
    </div>
  );
}
