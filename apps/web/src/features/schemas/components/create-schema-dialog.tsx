"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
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
import { TemplatePicker } from "./template-picker";
import { useCreateSchema } from "../hooks/use-schemas";
import { cn } from "@/lib/utils";
import { SCHEMA_TEMPLATES, createSchemaSchema, type SchemaDraft, type SchemaTemplate } from "@relatrix/contracts";

type FieldErrors = Partial<Record<"name" | "description", string>>;

type Start = SchemaTemplate | "empty" | "describe" | "files";

const STARTS: Array<{ id: Start; name: string; description: string }> = [
  { id: "empty", name: "Empty", description: "Draw it yourself" },
  { id: "describe", name: "Describe it to AI", description: "It drafts the tables from your words" },
];

/** The section that holds a way to start, if it is in one. */
type Section = "templates" | "files" | "";

const templateOf = (start: Start): SchemaTemplate | null => (start in SCHEMA_TEMPLATES ? (start as SchemaTemplate) : null);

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
  const [section, setSection] = useState<Section>("");
  const [draft, setDraft] = useState<SchemaDraft | null>(null);
  const [imported, setImported] = useState<ImportedDesign | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const create = useCreateSchema();

  useKeyboardShortcuts(shortcut ? [{ combo: "n", handler: () => setOpen(true) }] : []);

  const clearError = (field: keyof FieldErrors) =>
    setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });

  const reset = () => { setName(""); setDescription(""); setStart("empty"); setSection(""); setDraft(null); setImported(null); setErrors({}); };

  const template = templateOf(start);

  const onTemplate = (next: SchemaTemplate): void => {
    setStart(next);
    if (!name || (template && name === SCHEMA_TEMPLATES[template].schemaName)) { setName(SCHEMA_TEMPLATES[next].schemaName); clearError("name"); }
    if (!description || (template && description === SCHEMA_TEMPLATES[template].description)) setDescription(SCHEMA_TEMPLATES[next].description);
  };

  /** Files have nothing to pick in their section, so opening it picks them. Closing it goes back. */
  const onSection = (next: Section): void => {
    setSection(next);
    if (next === "files") setStart("files");
    else if (start === "files") setStart("empty");
  };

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
      template: template ?? undefined,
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
            Create a new database schema, empty, from a description, from a template or from your code.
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
              placeholder="my_database"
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
                  key={s.id}
                  className={cn(
                    "cursor-pointer rounded-md border p-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
                    start === s.id ? "border-primary bg-primary/10" : "border-border bg-panel-2 hover:bg-panel-3",
                  )}
                >
                  <input type="radio" name="start" className="sr-only" checked={start === s.id} onChange={() => { setStart(s.id); setSection(""); }} />
                  <span className="block text-[13px] font-medium">{s.name}</span>
                  <span className="block text-xs text-pretty text-muted-foreground">{s.description}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {start === "describe" && <div><DescribeDatabase draft={draft} onDraft={onDraft} /></div>}

          <Accordion type="single" collapsible value={section} onValueChange={(v) => onSection(v as Section)} className="overflow-hidden rounded-md border border-border">
            <AccordionItem value="templates">
              <AccordionTrigger className="px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">Import from a template</span>
                  <span className="block truncate text-xs text-muted-foreground">{template ? SCHEMA_TEMPLATES[template].name : Object.values(SCHEMA_TEMPLATES).map((t) => t.name).join(", ")}</span>
                </span>
              </AccordionTrigger>
              <AccordionContent className="px-3 pt-1 pb-3">
                <TemplatePicker selected={template} onSelect={onTemplate} />
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="files">
              <AccordionTrigger className="px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">Import from your code</span>
                  <span className="block truncate text-xs text-muted-foreground">A Prisma, Drizzle or SQL file</span>
                </span>
              </AccordionTrigger>
              <AccordionContent className="px-3 pt-1 pb-3">
                <FromFiles imported={imported} onImported={onImported} />
              </AccordionContent>
            </AccordionItem>
          </Accordion>

          {/* In sight however long the list above it gets */}
          <DialogFooter className="sticky -bottom-4 z-10 bg-panel-2">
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
