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
import { useCreateSchema } from "../hooks/use-schemas";
import { createSchemaSchema } from "@relatrix/contracts";

type FieldErrors = Partial<Record<"name" | "description", string>>;

interface Props {
  /** Also open with the N key. Set it on one dialog per page. */
  shortcut?: boolean;
}

export function CreateSchemaDialog({ shortcut = false }: Props): React.ReactElement {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const create = useCreateSchema();

  useKeyboardShortcuts(shortcut ? [{ combo: "n", handler: () => setOpen(true) }] : []);

  const clearError = (field: keyof FieldErrors) =>
    setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });

  const reset = () => { setName(""); setDescription(""); setErrors({}); };

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const form = e.currentTarget;
    const result = createSchemaSchema.safeParse({ name, description });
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
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-3.5 w-3.5" />
          New schema
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>New schema</DialogTitle>
          <DialogDescription className="sr-only">
            Create a new database schema with a name and optional description.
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

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Creating…" : "Create schema"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
