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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateSchema } from "@/hooks/queries/use-schemas";
import { createSchemaSchema } from "@/lib/validators";

export function CreateSchemaDialog(): React.ReactElement {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const create = useCreateSchema();

  const onSubmit = async (): Promise<void> => {
    const parsed = createSchemaSchema.safeParse({ name, description });
    if (!parsed.success) {
      toast.error("Invalid name", { description: parsed.error.issues[0]?.message });
      return;
    }
    try {
      const schema = await create.mutateAsync(parsed.data);
      toast.success("Schema created");
      setOpen(false);
      setName("");
      setDescription("");
      router.push(`/schemas/${schema.id}`);
    } catch (err) {
      toast.error("Could not create", { description: String((err as Error).message ?? err) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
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
          <div>
            <Label className="mb-1 block text-[10px] uppercase tracking-wider text-muted-foreground">
              Name
            </Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. ecommerce_v1"
              className="font-mono"
              autoFocus
            />
          </div>
          <div>
            <Label className="mb-1 block text-[10px] uppercase tracking-wider text-muted-foreground">
              Description
            </Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
