"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { formatNumber, plural } from "@/lib/utils";
import { useCopyRecipe, useDeleteRecipe, useSharedRecipe } from "../hooks/use-recipes";
import type { Recipe } from "@relatrix/contracts";

interface Props {
  token: string;
  /** Hands the settings to the panel that will use them. */
  onCopied: (schemaId: string, recipe: Recipe) => void;
}

/** What someone sees who opens the link to a recipe. */
export function SharedRecipeView({ token, onCopied }: Props): React.ReactElement {
  const router = useRouter();
  const shared = useSharedRecipe(token);
  const copy = useCopyRecipe();
  const remove = useDeleteRecipe();
  const [confirming, setConfirming] = useState(false);

  if (shared.isPending) return <LoadingSpinner fullscreen label="Opening the recipe" />;
  if (shared.isError) {
    return (
      <ErrorState
        title="Couldn’t open this recipe"
        error={shared.error}
        onRetry={() => void shared.refetch()}
        retrying={shared.isFetching}
        action={<Button asChild size="sm" variant="ghost"><Link href="/schemas">All schemas</Link></Button>}
      />
    );
  }

  const { recipe, isMine } = shared.data;
  const onCopy = async (): Promise<void> => {
    try {
      const made = await copy.mutateAsync(token);
      onCopied(made.schema.id, made.recipe);
      router.push(`/schemas/${made.schema.id}?panel=generate`);
    } catch (err) {
      toast.error("Couldn’t copy it", { description: (err as Error).message });
    }
  };
  const onRemove = async (): Promise<void> => {
    try {
      await remove.mutateAsync(token);
      toast.success("The link no longer works");
      router.push("/schemas");
    } catch (err) {
      toast.error("Couldn’t switch the link off", { description: (err as Error).message });
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 translate="no" className="font-mono text-xl font-semibold">{recipe.design.name}</h1>
        {recipe.design.description && <p className="mt-1 text-sm text-pretty text-muted-foreground">{recipe.design.description}</p>}
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          A design with its test data, made for {recipe.today} with seed {recipe.seed}. Your copy gives the same rows.
        </p>
      </div>
      <ul className="divide-y divide-border/60 rounded-md border border-border bg-panel-2 px-4">
        {recipe.design.tables.map((t) => (
          <li key={t.id} className="flex items-baseline justify-between gap-4 py-2 text-xs">
            <span translate="no" className="font-mono">{t.name}</span>
            <span className="text-muted-foreground tabular-nums">{plural(t.columns.length, "column")}, {formatNumber(recipe.rows[t.name] ?? 0)} rows</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void onCopy()} disabled={copy.isPending}>{copy.isPending ? "Copying…" : "Make a copy"}</Button>
        {isMine && <Button variant="ghost" onClick={() => setConfirming(true)}>Switch the link off</Button>}
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Switch this link off?"
        description="Nobody can open it any more. Copies that were made stay."
        confirmLabel="Switch off"
        pendingLabel="Switching off…"
        pending={remove.isPending}
        onConfirm={() => void onRemove()}
      />
    </div>
  );
}
