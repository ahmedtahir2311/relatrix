"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DatabaseZap, Info } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useConnectionsList } from "@/features/connections";
import { plural } from "@/lib/utils";
import { useImportSchema } from "../hooks/use-schemas";
import { importSchemaSchema, type ImportSchemaResult } from "@relatrix/contracts";

type FieldErrors = Partial<Record<"connectionId" | "name", string>>;

/** Makes a schema of the tables in a saved connection's database. */
export function ImportSchemaDialog(): React.ReactElement {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [connectionId, setConnectionId] = useState<string | undefined>();
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [imported, setImported] = useState<ImportSchemaResult | null>(null);
  const connections = useConnectionsList();
  const importSchema = useImportSchema();
  const hasNone = connections.data?.length === 0;

  const reset = (): void => {
    setConnectionId(undefined);
    setName("");
    setErrors({});
    setFailure(null);
    setImported(null);
  };

  const onPick = (id: string): void => {
    setConnectionId(id);
    setErrors({});
    setFailure(null);
    // The database's name is a good start, once it is one a schema can have
    const database = connections.data?.find((c) => c.id === id)?.database;
    if (!name && database) setName(database.replace(/\W/g, "_").replace(/^(?=\d)/, "_").slice(0, 63));
  };

  const onSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const parsed = importSchemaSchema.safeParse({ connectionId, name });
    if (!parsed.success) {
      const found: FieldErrors = {};
      for (const issue of parsed.error.issues) found[issue.path[0] as keyof FieldErrors] ??= issue.message;
      setErrors(found);
      return;
    }
    setErrors({});
    setFailure(null);
    try {
      const result = await importSchema.mutateAsync(parsed.data);
      if (result.notes.length > 0) {
        setImported(result);
        return;
      }
      toast.success("Database imported", { description: plural(result.schema.tables.length, "table") });
      setOpen(false);
      reset();
      router.push(`/schemas/${result.schema.id}`);
    } catch (err) {
      setFailure((err as Error).message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <DatabaseZap aria-hidden="true" />
          Import a database
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{imported ? `Imported ${plural(imported.schema.tables.length, "table")}` : "Import a database"}</DialogTitle>
          <DialogDescription>
            {imported ? "A design can’t hold everything a database can. This is what is different." : "Reads the tables, keys and links of a saved connection. Changes nothing in it."}
          </DialogDescription>
        </DialogHeader>

        {imported ? (
          <>
            <ul className="min-h-0 space-y-2 overflow-y-auto">
              {imported.notes.map((note) => (
                <li key={note} className="flex items-start gap-2 text-xs break-words text-muted-foreground">
                  <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0">{note}</span>
                </li>
              ))}
            </ul>
            <DialogFooter>
              <Button onClick={() => { setOpen(false); router.push(`/schemas/${imported.schema.id}`); }}>Open the schema</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="grid gap-4">
            <Field label="Connection" error={errors.connectionId && "Select a connection"}>
              <Select value={connectionId} onValueChange={onPick}>
                <SelectTrigger className="w-full min-w-0">
                  <SelectValue placeholder={hasNone ? "No saved connections" : "Select a saved connection"} />
                </SelectTrigger>
                <SelectContent position="popper">
                  {connections.data?.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name} · {c.host}:{c.port}/{c.database}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {hasNone && (
              <p className="text-xs text-muted-foreground">
                Add one on the <Link href="/connections" className="text-brand underline underline-offset-4">Connections page</Link> first.
              </p>
            )}
            <Field label="Schema name" error={errors.name}>
              <Input
                value={name}
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
                onChange={(e) => { setName(e.target.value); setErrors((prev) => ({ ...prev, name: undefined })); }}
              />
            </Field>
            {failure && (
              <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs break-words text-danger-soft">{failure}</p>
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={importSchema.isPending}>{importSchema.isPending ? "Reading the tables…" : "Import"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
