"use client";

import { useId, useState } from "react";
import { FileUp, Info } from "lucide-react";
import { cn, plural } from "@/lib/utils";
import { IMPORT_TYPES, MAX_IMPORT_BYTES, designFromFiles, type ImportedDesign } from "../lib/import";

interface Props {
  imported: ImportedDesign | null;
  onImported: (imported: ImportedDesign | null) => void;
}

/** Files in, tables out. They are read in the browser and not sent anywhere. */
export function FromFiles({ imported, onImported }: Props): React.ReactElement {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const [fileNames, setFileNames] = useState<string[]>([]);
  const [isOver, setIsOver] = useState(false);

  const read = async (files: File[]): Promise<void> => {
    if (files.length === 0) return;
    setFileNames(files.map((f) => f.name));
    const refuse = (why: string): void => {
      setError(why);
      onImported(null);
    };
    if (files.reduce((sum, f) => sum + f.size, 0) > MAX_IMPORT_BYTES) return refuse("That is more than 5 MB. For a database dump, leave the rows out (pg_dump --schema-only).");
    try {
      const next = designFromFiles(await Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() }))));
      if (next.design.tables.length === 0) return refuse(`There are no tables in ${files.length === 1 ? files[0].name : "these files"}. Relatrix reads Prisma models, Drizzle tables and CREATE TABLE.`);
      setError(null);
      onImported(next);
    } catch (err) {
      refuse(`Couldn’t read ${files.length === 1 ? files[0].name : "these files"}: ${(err as Error).message}`);
    }
  };

  return (
    <div>
      <label
        onDragOver={(e) => { e.preventDefault(); setIsOver(true); }}
        onDragLeave={() => setIsOver(false)}
        onDrop={(e) => { e.preventDefault(); setIsOver(false); void read([...e.dataTransfer.files]); }}
        className={cn(
          "flex cursor-pointer items-center gap-3 rounded-md border border-dashed p-4 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring/50",
          isOver ? "border-primary bg-primary/10" : "border-border bg-panel-2 hover:bg-panel-3",
        )}
      >
        <input
          type="file"
          multiple
          accept={IMPORT_TYPES}
          aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
          className="sr-only"
          // Emptied, so that the same file can be chosen again after a change
          onChange={(e) => { void read([...(e.target.files ?? [])]); e.target.value = ""; }}
        />
        <FileUp className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-[13px] font-medium break-words">{fileNames.length > 0 ? fileNames.join(", ") : "Choose files, or drop them here"}</span>
          <span id={`${id}-help`} className="block text-xs text-pretty text-muted-foreground">schema.prisma, your Drizzle tables, or a .sql file. Read in your browser and never run.</span>
        </span>
      </label>
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-xs break-words text-danger">{error}</p>}
      <div role="status">
        {imported && (
          <p className="mt-3 text-[13px] font-medium">
            Found {plural(imported.design.tables.length, "table")} and {plural(imported.design.relationships.length, "link")}
          </p>
        )}
      </div>
      {imported && imported.notes.length > 0 && (
        <section aria-label="What is different" className="mt-1">
          <p className="text-xs text-muted-foreground">A design can’t hold everything your files can. This is what is different:</p>
          <ul tabIndex={0} className="mt-2 max-h-40 space-y-2 overflow-y-auto rounded-md border border-border bg-panel-2 p-3">
            {imported.notes.map((note) => (
              <li key={note} className="flex items-start gap-2 text-xs text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{note}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
