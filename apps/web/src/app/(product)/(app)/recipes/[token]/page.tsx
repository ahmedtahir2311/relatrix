"use client";

import { use } from "react";
import { useGenerationStore } from "@/features/generation";
import { SharedRecipeView } from "@/features/recipes";

export default function RecipePage({ params }: { params: Promise<{ token: string }> }): React.ReactElement {
  const { token } = use(params);
  const applyPreset = useGenerationStore((s) => s.applyPreset);
  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
      <SharedRecipeView token={token} onCopied={applyPreset} />
    </div>
  );
}
