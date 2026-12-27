"use client";

import { useState } from "react";
import { Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { copyText } from "@/lib/copy-text";
import { saveBlob } from "@/lib/save-blob";
import { useSchemaCode } from "../hooks/use-schemas";
import type { CodeFormat, DbDialect, RecipeFile, Schema } from "@relatrix/contracts";

const FORMATS: Record<CodeFormat, { name: string; hint: string }> = {
  prisma: { name: "Prisma", hint: "A schema.prisma file, for TypeScript." },
  drizzle: { name: "Drizzle", hint: "Drizzle tables, for TypeScript." },
  typeorm: { name: "TypeORM", hint: "Entity classes, for TypeScript." },
  sqlalchemy: { name: "SQLAlchemy", hint: "Models for Python, for SQLAlchemy 2." },
  django: { name: "Django", hint: "A models.py for Python. A key over several columns needs Django 5.2." },
  laravel: { name: "Laravel", hint: "A model for each table and one migration, for PHP." },
  dbml: { name: "DBML", hint: "A diagram as text, for dbdiagram.io and similar tools." },
  mermaid: { name: "Mermaid", hint: "A diagram as text. GitHub draws it in a README, between ```mermaid and ```." },
};

const save = (file: RecipeFile): void => saveBlob(new Blob([file.content], { type: "text/plain" }), file.name.split("/").at(-1)!);

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  schema: Schema;
}

/** The design as code for a framework, or as a diagram in text. */
export function ExportDialog({ open, onOpenChange, schema }: Props): React.ReactElement {
  const [format, setFormat] = useState<CodeFormat>("prisma");
  const [dialect, setDialect] = useState<DbDialect>("postgresql");
  const [fileName, setFileName] = useState<string | null>(null);
  const files = useSchemaCode(open ? schema.id : undefined, { format, dialect });
  const file = files.data?.find((f) => f.name === fileName) ?? files.data?.[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85dvh] flex-col sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>Export the design</DialogTitle>
          <DialogDescription>{FORMATS[format].hint}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Format">
            <Select value={format} onValueChange={(v) => setFormat(v as CodeFormat)}>
              <SelectTrigger className="w-full min-w-0"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">
                {Object.entries(FORMATS).map(([id, f]) => <SelectItem key={id} value={id}>{f.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          {/* A Mermaid diagram is the same for both */}
          {format !== "mermaid" && (
            <Field label="Database">
              <Select value={dialect} onValueChange={(v) => setDialect(v as DbDialect)}>
                <SelectTrigger className="w-full min-w-0"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="postgresql">PostgreSQL</SelectItem>
                  <SelectItem value="mysql">MySQL</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
          {file && files.data && files.data.length > 1 && (
            <Field label={`File (${files.data.length})`} className="sm:col-span-2">
              <Select value={file.name} onValueChange={setFileName}>
                <SelectTrigger className="w-full min-w-0 font-mono"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                  {files.data.map((f) => <SelectItem key={f.name} value={f.name} className="font-mono">{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
        </div>

        {files.isError ? (
          <ErrorState title="Couldn’t write the files" error={files.error} onRetry={() => void files.refetch()} retrying={files.isFetching} />
        ) : (
          <pre
            // Reachable by keyboard, so that it can be scrolled
            tabIndex={0}
            role="region"
            aria-label={file ? `Contents of ${file.name}` : "Contents"}
            aria-busy={files.isPending}
            translate="no"
            className="h-80 min-h-32 shrink overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs leading-5"
          >
            {file?.content ?? "Writing the files…"}
          </pre>
        )}

        <DialogFooter>
          {files.data && files.data.length > 1 && (
            <Button variant="ghost" onClick={() => files.data.forEach(save)}>Download all {files.data.length}</Button>
          )}
          <Button variant="outline" disabled={!file} onClick={() => { if (file) void copyText(file.content).then((ok) => ok && toast.success("Copied")); }}>
            <Copy aria-hidden="true" />Copy
          </Button>
          <Button disabled={!file} onClick={() => { if (file) save(file); }}><Download aria-hidden="true" />Download</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
