"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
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
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { focusFirstError } from "@/lib/focus-first-error";
import { DescribeDatabase } from "@/features/assistant";
import type { ImportedDesign } from "../lib/import";
import { FromFiles } from "./from-files";
import { useCreateSchema } from "../hooks/use-schemas";
import { cn } from "@/lib/utils";
import { SCHEMA_TEMPLATES, createSchemaSchema, type SchemaDraft, type SchemaTemplate } from "@relatrix/contracts";

type FieldErrors = Partial<Record<"name" | "description", string>>;

type Start = SchemaTemplate | "empty" | "describe" | "files";

const STARTS: Array<{ id: Start; name: string; description: string }> = [
  { id: "empty", name: "Empty", description: "Draw it yourself" },
  { id: "describe", name: "Describe it", description: "An AI drafts the tables from your words" },
  { id: "files", name: "From your code", description: "A Prisma, Drizzle or SQL file" },
  ...Object.entries(SCHEMA_TEMPLATES).map(([id, t]) => ({ id: id as Start, ...t })),
];

interface Props {
  /** Also open with the N key. Set it on one dialog per page. */
  shortcut?: boolean;
  /** What opens it, in place of the "New schema" button. */
  trigger?: React.ReactNode;
  /** For a dialog that something else opens. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function CreateSchemaDialog({ shortcut = false, trigger, open: openProp, onOpenChange }: Props): React.ReactElement {
  const router = useRouter();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const setOpen = onOpenChange ?? setOwnOpen;
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [start, setStart] = useState<Start>("empty");
  const [draft, setDraft] = useState<SchemaDraft | null>(null);
  const [imported, setImported] = useState<ImportedDesign | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const create = useCreateSchema();

  useKeyboardShortcuts(shortcut ? [{ combo: "n", handler: () => setOpen(true) }] : []);

  const clearError = (field: keyof FieldErrors) =>
    setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });

  const reset = () => { setName(""); setDescription(""); setStart("empty"); setDraft(null); setImported(null); setErrors({}); };

  /** Fills in what the user left empty. */
  const onDraft = (next: SchemaDraft): void => {
    setDraft(next);
    if (!name || name === draft?.name) { setName(next.name); clearError("name"); }
    if (!description || description === draft?.description) setDescription(next.description);
  };

  const onImported = (next: ImportedDesign | null): void => {
    setImported(next);
    if (next && (!name || name === imported?.name)) { setName(next.name); clearError("name"); }
  };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const form = e.currentTarget;
    const result = createSchemaSchema.safeParse({
      name,
      description,
      template: start === "empty" || start === "describe" || start === "files" ? undefined : start,
      design: start === "describe" ? draft?.design : start === "files" ? imported?.design : undefined,
    });
    if (!result.success) {
      const errs: FieldErrors = {};
      for (const issue of result.error.issues) {
        const f = issue.path[0] as keyof FieldErrors;
        if (!errs[f]) errs[f] = issue.message;
      }
      setErrors(errs);
      focusFirstError(form);
      return;
    }
    setErrors({});
    try {
      const schema = await create.mutateAsync(result.data);
      toast.success("Schema created");
      setOpen(false);
      reset();
      router.push(`/schemas/${schema.id}`);
    } catch (err) {
      const message = String((err as Error).message ?? err);
      const lc = message.toLowerCase();
      if (lc.includes("name")) setErrors({ name: message });
      else toast.error("Couldn’t create the schema", { description: message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
      {trigger !== null && (
        <DialogTrigger asChild>
          {trigger ?? (
            <Button>
              <Plus className="h-3.5 w-3.5" />
              New schema
            </Button>
          )}
        </DialogTrigger>
      )}
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>New schema</DialogTitle>
          <DialogDescription className="sr-only">
            Create a new database schema, empty, from a description, from your code or from a ready-made design.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          <Field label="Name" error={errors.name}>
            <Input
              name="name"
              autoComplete="off"
              spellCheck={false}
              value={name}
              onChange={(e) => { setName(e.target.value); clearError("name"); }}
              placeholder="ecommerce_v1"
              className="font-mono"
              autoFocus
            />
          </Field>

          <Field label="Description (optional)" error={errors.description}>
            <Input
              value={description}
              onChange={(e) => { setDescription(e.target.value); clearError("description"); }}
              placeholder="What this schema models…"
            />
          </Field>

          <fieldset>
            <legend className="mb-1.5 text-xs font-medium">Start from</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {STARTS.map((s) => (
                <label
                  key={s.name}
                  className={cn(
                    "cursor-pointer rounded-md border p-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
                    start === s.id ? "border-primary bg-primary/10" : "border-border bg-panel-2 hover:bg-panel-3",
                  )}
                >
                  <input type="radio" name="template" className="sr-only" checked={start === s.id} onChange={() => setStart(s.id)} />
                  <span className="block text-[13px] font-medium">{s.name}</span>
                  <span className="block text-xs text-pretty text-muted-foreground">{s.description}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {start === "describe" && <div><DescribeDatabase draft={draft} onDraft={onDraft} /></div>}

          {start === "files" && <FromFiles imported={imported} onImported={onImported} />}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={create.isPending || (start === "describe" && !draft) || (start === "files" && !imported)}>
              {create.isPending ? "Creating…" : "Create schema"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
