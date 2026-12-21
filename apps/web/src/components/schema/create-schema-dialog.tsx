"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, XCircle } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateSchema } from "@/hooks/queries/use-schemas";
import { createSchemaSchema } from "@relatrix/contracts";
import { cn } from "@/lib/utils";

type FieldErrors = Partial<Record<"name" | "description", string>>;

export function CreateSchemaDialog(): React.ReactElement {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const create = useCreateSchema();

  const clearError = (field: keyof FieldErrors) =>
    setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });

  const reset = () => { setName(""); setDescription(""); setErrors({}); };

  const onSubmit = async (): Promise<void> => {
    const result = createSchemaSchema.safeParse({ name, description });
    if (!result.success) {
      const errs: FieldErrors = {};
      for (const issue of result.error.issues) {
        const f = issue.path[0] as keyof FieldErrors;
        if (!errs[f]) errs[f] = issue.message;
      }
      setErrors(errs);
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
      else toast.error("Could not create", { description: message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="mr-2 h-3.5 w-3.5" />
          New Schema
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>New Schema</DialogTitle>
          <DialogDescription className="sr-only">
            Create a new database schema with a name and optional description.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <FieldWrapper label="Name" error={errors.name}>
            <Input
              value={name}
              onChange={(e) => { setName(e.target.value); clearError("name"); }}
              placeholder="e.g. ecommerce_v1"
              className={cn("font-mono", errors.name && "border-danger/60 focus-visible:ring-danger/40")}
              autoFocus
            />
          </FieldWrapper>

          <FieldWrapper label="Description" error={errors.description}>
            <Input
              value={description}
              onChange={(e) => { setDescription(e.target.value); clearError("description"); }}
              placeholder="Optional"
              className={cn(errors.description && "border-danger/60 focus-visible:ring-danger/40")}
            />
          </FieldWrapper>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button onClick={onSubmit} disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FieldWrapper({ label, error, children }: { label: string; error?: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div>
      <Label className={cn("mb-1 block text-[10px] uppercase tracking-wider", error ? "text-danger" : "text-muted-foreground")}>
        {label}
      </Label>
      {children}
      {error && (
        <p className="mt-1 flex items-center gap-1 text-[11px] text-danger">
          <XCircle className="h-3 w-3 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
