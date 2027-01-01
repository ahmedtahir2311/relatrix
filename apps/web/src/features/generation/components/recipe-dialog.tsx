"use client";

import { useState } from "react";
import { Download, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRecipeFiles, useShareRecipe } from "@/features/recipes";
import { ON_NPM } from "@/lib/site";
import { copyText } from "@/lib/copy-text";
import { saveBlob } from "@/lib/save-blob";
import { recipeSchema, type RecipeFilesRequest, type RecipeInput, type Schema, type StartGenerationRequest } from "@relatrix/contracts";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schema: Schema;
  settings: StartGenerationRequest;
}

/** The settings of the panel and the design, as one file. */
export function makeRecipe(schema: Schema, settings: StartGenerationRequest): RecipeInput {
  return {
    relatrix: 1,
    version: schema.version,
    design: { name: schema.name, description: schema.description, tables: schema.tables, relationships: schema.relationships },
    rows: Object.fromEntries(schema.tables.map((t) => [t.name, settings.tableRowCounts?.[t.id] ?? 100])),
    seed: settings.seed ?? 1,
    locale: settings.locale,
    today: settings.today ?? new Date().toISOString().slice(0, 10),
    realistic: settings.realistic,
    difficult: settings.difficult,
    facts: settings.facts,
  };
}

const COMMAND = ON_NPM ? "npx relatrix seed relatrix.json" : "pnpm relatrix seed relatrix.json";

/** Three ways to give someone, or something, the same data. */
export function RecipeDialog({ open, onOpenChange, schema, settings }: Props): React.ReactElement {
  const share = useShareRecipe();
  const files = useRecipeFiles();
  const [link, setLink] = useState<string | null>(null);
  const recipe = makeRecipe(schema, settings);

  const onDownload = (): void => {
    // Parsed, so that the file holds the recipe and nothing else about the schema
    saveBlob(new Blob([`${JSON.stringify(recipeSchema.parse(recipe), null, 2)}\n`], { type: "application/json" }), "relatrix.json");
  };
  const onShare = async (): Promise<void> => {
    try {
      const { token } = await share.mutateAsync(recipe);
      const url = `${window.location.origin}/recipes/${token}`;
      setLink(url);
      if (await copyText(url)) toast.success("Link copied");
    } catch (err) {
      toast.error("Couldn’t make a link", { description: (err as Error).message });
    }
  };
  const onCode = async (format: RecipeFilesRequest["format"]): Promise<void> => {
    try {
      const made = await files.mutateAsync({ recipe, format, dialect: settings.dialect });
      for (const f of made) saveBlob(new Blob([f.content], { type: "text/plain" }), f.name.split("/").at(-1)!);
      if (made.length === 1) toast.info("Only the types: there are too many rows for a seed file", { description: "Use relatrix.json, or fewer rows." });
    } catch (err) {
      toast.error("Couldn’t write the files", { description: (err as Error).message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setLink(null); }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Save as a recipe</DialogTitle>
          <DialogDescription>The design, the row counts and the seed in one file. It gives the same rows on every computer.</DialogDescription>
        </DialogHeader>

        <section aria-label="In a repository" className="space-y-2">
          <h3 className="text-[13px] font-medium">For your repository and CI</h3>
          <p className="text-xs text-pretty text-muted-foreground">
            Keep the file with your code. This command creates the tables in <code translate="no" className="font-mono">DATABASE_URL</code> and fills them, without asking this server:
          </p>
          <pre className="overflow-x-auto rounded-md border border-border bg-panel-2 px-3 py-2 font-mono text-xs">{COMMAND}</pre>
          <p className="text-xs text-pretty text-muted-foreground">
            {!ON_NPM && "The command is not on npm yet, so for now it runs from the Relatrix repository. "}
            <a href="/npm-package" target="_blank" className="underline underline-offset-2 hover:text-foreground">How to use it in tests and CI</a>
          </p>
          <Button size="sm" onClick={onDownload}><Download aria-hidden="true" />Download relatrix.json</Button>
        </section>

        <section aria-label="For a teammate" className="space-y-2 border-t border-border pt-4">
          <h3 className="text-[13px] font-medium">For a teammate</h3>
          <p className="text-xs text-pretty text-muted-foreground">Anyone with the link and an account can see this design and copy it. You can switch the link off from its page.</p>
          {link ? (
            <Input readOnly aria-label="Link to this recipe" value={link} onFocus={(e) => e.target.select()} className="font-mono text-xs" />
          ) : (
            <Button size="sm" variant="outline" onClick={() => void onShare()} disabled={share.isPending}><Link2 aria-hidden="true" />{share.isPending ? "Making a link…" : "Make a link"}</Button>
          )}
        </section>

        <section aria-label="For Prisma or Drizzle" className="space-y-2 border-t border-border pt-4">
          <h3 className="text-[13px] font-medium">For Prisma or Drizzle</h3>
          <p className="text-xs text-pretty text-muted-foreground">Types for these tables, and a seed file with every row for up to 5,000 rows.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void onCode("prisma")} disabled={files.isPending}>Prisma</Button>
            <Button size="sm" variant="outline" onClick={() => void onCode("drizzle")} disabled={files.isPending}>Drizzle</Button>
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
