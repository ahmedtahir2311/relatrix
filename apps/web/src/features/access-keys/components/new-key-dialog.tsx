"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useConnectionsList } from "@/features/connections";
import { useSchemasList } from "@/features/schemas";
import { API_BASE_URL } from "@/lib/api-client";
import { copyText } from "@/lib/copy-text";
import { ACCESS_KEY_DAYS, createAccessKeySchema, type CreateAccessKeyRequest } from "@relatrix/contracts";
import { useCreateAccessKey } from "../hooks/use-access-keys";

interface Props {
  onClose: () => void;
}

/** Makes a key, then shows it once with how to use it. */
export function NewKeyDialog({ onClose }: Props): React.ReactElement {
  const [key, setKey] = useState<string | null>(null);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-[560px]"
        // The key can't be shown again, so a stray click must not close it
        onInteractOutside={(e) => key && e.preventDefault()}
      >
        {key ? <KeyReady keyText={key} onClose={onClose} /> : <Limits onMade={setKey} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function Limits({ onMade, onClose }: Props & { onMade: (key: string) => void }): React.ReactElement {
  const schemas = useSchemasList();
  const connections = useConnectionsList();
  const create = useCreateAccessKey();
  const [name, setName] = useState("");
  const [all, setAll] = useState(false);
  const [schemaIds, setSchemaIds] = useState<string[]>([]);
  const [canPropose, setCanPropose] = useState(false);
  const [canGenerate, setCanGenerate] = useState(false);
  const [connectionIds, setConnectionIds] = useState<string[]>([]);
  const [days, setDays] = useState("90");
  const [error, setError] = useState<{ at: string; message: string } | null>(null);
  const at = (field: string): string | undefined => (error?.at === field ? error.message : undefined);

  const onSubmit = async (): Promise<void> => {
    const parsed = createAccessKeySchema.safeParse({
      name,
      schemaIds: all ? null : schemaIds,
      canPropose,
      canGenerate,
      connectionIds: canGenerate ? connectionIds : [],
      expiresInDays: days === "never" ? null : (Number(days) as CreateAccessKeyRequest["expiresInDays"]),
    });
    if (!parsed.success) {
      const [issue] = parsed.error.issues;
      return setError({ at: String(issue.path[0]), message: issue.message });
    }
    try {
      onMade((await create.mutateAsync(parsed.data)).data.key);
    } catch (err) {
      setError({ at: "form", message: (err as Error).message });
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>New access key</DialogTitle>
        <DialogDescription className="text-pretty">For one assistant. It can read the designs you choose, and nothing more unless you allow it.</DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={(e) => { e.preventDefault(); void onSubmit(); }} className="grid gap-5">
        <Field label="Name" error={at("name")}>
          <Input value={name} autoComplete="off" placeholder="Claude Code on my laptop" autoFocus onChange={(e) => { setName(e.target.value); setError(null); }} />
        </Field>

        <fieldset>
          <legend className="mb-2 text-xs font-medium">Schemas it can see</legend>
          <Switch label="All schemas" hint="Also those you make later" checked={all} onChange={(on) => { setAll(on); setError(null); }} />
          {!all && <Choices items={schemas.data ?? []} empty="You have no schemas yet." chosen={schemaIds} onChange={(ids) => { setSchemaIds(ids); setError(null); }} />}
          {at("schemaIds") && <p role="alert" className="mt-2 text-xs text-danger-soft">{at("schemaIds")}</p>}
        </fieldset>

        <fieldset className="grid gap-4">
          <legend className="mb-2 text-xs font-medium">What else it may do</legend>
          <Switch label="Propose changes" hint="They wait in the editor until you accept them" checked={canPropose} onChange={setCanPropose} />
          <Switch label="Generate data" hint="Makes files with sample rows" checked={canGenerate} onChange={setCanGenerate} />
          {canGenerate && (
            <div>
              <p className="text-xs text-pretty text-muted-foreground">It may add rows straight to these databases, without asking. Choose test databases only.</p>
              <Choices items={connections.data ?? []} empty="You have no saved connections." chosen={connectionIds} onChange={setConnectionIds} />
            </div>
          )}
        </fieldset>

        <Field label="Works for">
          <Select value={days} onValueChange={setDays}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {ACCESS_KEY_DAYS.map((d) => <SelectItem key={d} value={String(d)}>{d === 365 ? "1 year" : `${d} days`}</SelectItem>)}
              <SelectItem value="never">Until I delete it</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        {at("form") && <p role="alert" className="text-xs text-danger-soft">{at("form")}</p>}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={create.isPending}>{create.isPending ? "Making the key…" : "Make the key"}</Button>
        </DialogFooter>
      </form>
    </>
  );
}

function Choices({ items, empty, chosen, onChange }: { items: Array<{ id: string; name: string }>; empty: string; chosen: string[]; onChange: (ids: string[]) => void }): React.ReactElement {
  if (items.length === 0) return <p className="mt-2 text-xs text-muted-foreground">{empty}</p>;
  return (
    <ul className="mt-2 max-h-40 overflow-y-auto rounded-md border border-border bg-panel-2">
      {items.map(({ id, name }) => (
        <li key={id}>
          <label className="flex min-h-9 cursor-pointer items-center gap-2.5 px-3 text-[13px] hover:bg-panel-3">
            <input type="checkbox" className="size-4 accent-primary" checked={chosen.includes(id)} onChange={(e) => onChange(e.target.checked ? [...chosen, id] : chosen.filter((x) => x !== id))} />
            <span translate="no" className="min-w-0 truncate">{name}</span>
          </label>
        </li>
      ))}
    </ul>
  );
}

/** Where assistants connect. The API's address can be relative to this page. */
function serverUrl(): string {
  return new URL(`${API_BASE_URL.replace(/\/$/, "")}/mcp`, window.location.origin).href;
}

function KeyReady({ keyText, onClose }: Props & { keyText: string }): React.ReactElement {
  const url = serverUrl();
  const claude = `claude mcp add --transport http relatrix ${url} --header "Authorization: Bearer ${keyText}"`;
  const cursor = JSON.stringify({ mcpServers: { relatrix: { url, headers: { Authorization: `Bearer ${keyText}` } } } }, null, 2);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Your key is ready</DialogTitle>
        <DialogDescription className="text-pretty">Copy what you need now. This key is not shown again; if you lose it, make a new one.</DialogDescription>
      </DialogHeader>
      <Snippet title="Claude Code" how="Run this in a terminal:" text={claude} />
      <Snippet title="Cursor" how="Add this to .cursor/mcp.json in your home folder. Kept in a project, it would end up in the repository." text={cursor} />
      <Snippet title="Another assistant" how={`Any that supports MCP over HTTP. The address is ${url}, and this is the bearer token:`} text={keyText} />
      <DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter>
    </>
  );
}

function Snippet({ title, how, text }: { title: string; how: string; text: string }): React.ReactElement {
  return (
    <section aria-label={title} className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[13px] font-medium">{title}</h3>
        <Button size="sm" variant="ghost" aria-label={`Copy for ${title}`} onClick={() => void copyText(text).then((copied) => copied && toast.success("Copied"))}><Copy aria-hidden="true" />Copy</Button>
      </div>
      <p className="mb-2 text-xs break-words text-pretty text-muted-foreground">{how}</p>
      <pre translate="no" className="overflow-x-auto rounded-md border border-border bg-panel-2 px-3 py-2 font-mono text-xs">{text}</pre>
    </section>
  );
}
