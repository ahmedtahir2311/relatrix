"use client";

import { SCHEMA_TEMPLATES, templateModules, type SchemaTemplate } from "@relatrix/contracts";
import { cn, plural } from "@/lib/utils";

const TEMPLATES = (Object.keys(SCHEMA_TEMPLATES) as SchemaTemplate[]).map((id) => {
  const modules = templateModules(id);
  return { id, ...SCHEMA_TEMPLATES[id], modules, tables: modules.reduce((n, m) => n + m.tables.length, 0) };
});

interface Props {
  selected: SchemaTemplate | null;
  onSelect: (template: SchemaTemplate) => void;
}

/** The ready-made designs. The chosen one lists what is in it. */
export function TemplatePicker({ selected, onSelect }: Props): React.ReactElement {
  return (
    <div className="grid gap-2">
      {TEMPLATES.map((t) => (
        <div key={t.id} className={cn("rounded-md border transition-colors", selected === t.id ? "border-primary bg-primary/10" : "border-border bg-panel-2 hover:bg-panel-3")}>
          <label className="block cursor-pointer rounded-md p-3 has-focus-visible:ring-2 has-focus-visible:ring-ring/50">
            <input type="radio" name="start" className="sr-only" checked={selected === t.id} onChange={() => onSelect(t.id)} />
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-[13px] font-medium">{t.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{plural(t.tables, "table")}</span>
            </span>
            <span className="mt-0.5 block text-xs text-pretty text-muted-foreground">{t.description}</span>
          </label>
          {selected === t.id && (
            <ul aria-label={`What is in ${t.name}`} className="mx-3 grid gap-x-6 gap-y-1 border-t border-border py-2.5 text-xs text-muted-foreground sm:grid-cols-2">
              {t.modules.map((m) => (
                <li key={m.name} title={m.tables.join(", ")} className="flex justify-between gap-3">
                  <span className="min-w-0">{m.name}</span>
                  <span className="tabular-nums">{m.tables.length}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
