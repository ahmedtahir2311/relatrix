"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useSchema, useSchemaVersions } from "@/features/schemas";
import { LIVE_RHYTHMS, LIVE_SPEEDS, MAX_LAB_ROWS, type LabConfig, type LabKind, type LiveRhythm, type StartLabRunRequest } from "@relatrix/contracts";
import { useLabStore } from "../stores/lab.store";
import { ConnectionPicker, Picker } from "./pickers";

export interface FormProps {
  schemaId: string;
  pending: boolean;
  onStart: (request: StartLabRunRequest) => void;
}

function Form({ pending, action, onSubmit, children }: { pending: boolean; action: string; onSubmit: () => void; children: React.ReactNode }): React.ReactElement {
  return (
    <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      {children}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Starting…" : action}</Button>
    </form>
  );
}

const FROM_VERSION = "version";

function RehearsalForm({ schemaId, pending, onStart }: FormProps): React.ReactElement {
  const [from, setFrom] = useState("connection");
  const [connectionId, setConnectionId] = useState<string>();
  const [versionId, setVersionId] = useState<string>();
  const [rows, setRows] = useState(100_000);
  const [checkRows, setCheckRows] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const versions = useSchemaVersions(schemaId, from === FROM_VERSION);

  const submit = (): void => {
    if (from === FROM_VERSION ? !versionId : !connectionId) return setError(from === FROM_VERSION ? "Choose a version" : "Select a connection");
    onStart({ kind: "rehearsal", schemaId, checkRows, ...(from === FROM_VERSION ? { versionId, rows } : { connectionId }) });
  };
  return (
    <Form pending={pending} action="Rehearse the update" onSubmit={submit}>
      <Picker
        label="Start from"
        value={from}
        placeholder=""
        options={[{ value: "connection", label: "A database as it is now" }, { value: FROM_VERSION, label: "A kept version of this schema" }]}
        onChange={(v) => { setFrom(v); setError(null); }}
      />
      {from === FROM_VERSION ? (
        <>
          <Picker label="Version" value={versionId} error={error} placeholder={versions.data?.length === 0 ? "No versions yet" : "Choose a version"} options={(versions.data ?? []).map((v) => ({ value: v.id, label: v.label }))} onChange={(v) => { setVersionId(v); setError(null); }} />
          <Field label="Rows in each table"><NumberInput min={100} max={MAX_LAB_ROWS} value={rows} onCommit={setRows} className="tabular-nums" /></Field>
        </>
      ) : (
        <>
          <ConnectionPicker only="postgresql" value={connectionId} error={error} hint="Only its table sizes are read. Nothing in it changes." onChange={(v) => { setConnectionId(v); setError(null); }} />
          <Switch label="Look for rows that break a new rule" hint="Counts them in the real database, for at most 10 seconds each." checked={checkRows} onChange={setCheckRows} />
        </>
      )}
    </Form>
  );
}

function QueriesForm({ schemaId, pending, onStart }: FormProps): React.ReactElement {
  const queries = useLabStore((s) => s.queries);
  const setQueries = useLabStore((s) => s.setQueries);
  const [rows, setRows] = useState(1_000);
  const [error, setError] = useState<string | null>(null);

  const submit = (): void => {
    const written = queries.map((q) => q.trim()).filter(Boolean);
    if (written.length === 0) return setError("Write a query");
    onStart({ kind: "queries", schemaId, queries: written, rows });
  };
  return (
    <Form pending={pending} action="Test the queries" onSubmit={submit}>
      {queries.map((q, i) => (
        // Queries have no ID, and only the last one is ever added
        <Field
          key={i}
          label={queries.length > 1 ? `Query ${i + 1}` : "Query"}
          error={i === 0 ? error : null}
          hint={i === 0 ? "In PostgreSQL. Put real values where your app has $1." : undefined}
          extra={queries.length > 1 && (
            <Button size="icon-sm" variant="ghost" aria-label={`Remove query ${i + 1}`} onClick={() => setQueries(queries.filter((_, n) => n !== i))}><X aria-hidden="true" /></Button>
          )}
        >
          <Textarea rows={4} spellCheck={false} value={q} placeholder={"SELECT * FROM orders\nWHERE customer_id = 5\nORDER BY placed_at DESC LIMIT 20"} className="font-mono text-xs md:text-xs" onChange={(e) => { setQueries(queries.map((x, n) => (n === i ? e.target.value : x))); setError(null); }} />
        </Field>
      ))}
      {queries.length < 10 && <Button type="button" size="sm" variant="outline" onClick={() => setQueries([...queries, ""])}><Plus aria-hidden="true" />Add a query</Button>}
      <Field label="Rows in each table today" hint="Then 10 and 100 times as many."><NumberInput min={100} max={10_000} value={rows} onCommit={setRows} className="tabular-nums" /></Field>
    </Form>
  );
}

function TenantsForm({ schemaId, pending, onStart }: FormProps): React.ReactElement {
  const schema = useSchema(schemaId);
  const [tenantTableId, setTenantTableId] = useState<string>();
  const [identity, setIdentity] = useState<LabConfig<"tenants">["identity"]>("setting");
  const [settingName, setSettingName] = useState("app.tenant_id");
  const [from, setFrom] = useState("sql");
  const [connectionId, setConnectionId] = useState<string>();
  const [policies, setPolicies] = useState("");
  const [errors, setErrors] = useState<{ table?: string; connection?: string }>({});

  const submit = (): void => {
    const missing = { ...(!tenantTableId && { table: "Choose the table of tenants" }), ...(from === "connection" && !connectionId && { connection: "Select a connection" }) };
    setErrors(missing);
    if (!tenantTableId || Object.keys(missing).length > 0) return;
    onStart({ kind: "tenants", schemaId, tenantTableId, identity, settingName, ...(from === "connection" ? { connectionId } : { policies }) });
  };
  return (
    <Form pending={pending} action="Check for leaks" onSubmit={submit}>
      <Picker label="Who owns the rows?" hint="The table whose rows are your tenants. The others are followed up to it." value={tenantTableId} error={errors.table} placeholder="Choose a table" options={(schema.data?.tables ?? []).map((t) => ({ value: t.id, label: t.name }))} onChange={(v) => { setTenantTableId(v); setErrors({}); }} />
      <Picker label="How does the database know who asks?" value={identity} placeholder="" options={[{ value: "setting", label: "A setting, such as app.tenant_id" }, { value: "supabase", label: "Supabase: auth.uid()" }]} onChange={(v) => setIdentity(v as typeof identity)} />
      {identity === "setting" && <Field label="Name of the setting"><Input value={settingName} spellCheck={false} className="font-mono" onChange={(e) => setSettingName(e.target.value)} /></Field>}
      <Picker label="Policies" value={from} placeholder="" options={[{ value: "sql", label: "Paste them, or start with none" }, { value: "connection", label: "Read them from a database" }]} onChange={setFrom} />
      {from === "connection" ? (
        <ConnectionPicker only="postgresql" value={connectionId} error={errors.connection} hint="Only its policies are read." onChange={(v) => { setConnectionId(v); setErrors({}); }} />
      ) : (
        <Field label="Policies as SQL (optional)"><Textarea rows={6} spellCheck={false} value={policies} placeholder={"ALTER TABLE orders ENABLE ROW LEVEL SECURITY;\nCREATE POLICY …"} className="font-mono text-xs md:text-xs" onChange={(e) => setPolicies(e.target.value)} /></Field>
      )}
    </Form>
  );
}

function LiveForm({ schemaId, pending, onStart }: FormProps): React.ReactElement {
  const [connectionId, setConnectionId] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(5);
  const [rowsPerMinute, setRowsPerMinute] = useState(120);
  const [speed, setSpeed] = useState<LabConfig<"live">["speed"]>(3600);
  const [rhythm, setRhythm] = useState<LiveRhythm>("business");
  const [seed, setSeed] = useState(1);

  const submit = (): void => {
    if (!connectionId) return setError("Select a connection");
    onStart({ kind: "live", schemaId, connectionId, minutes, rowsPerMinute, speed, rhythm, seed });
  };
  return (
    <Form pending={pending} action="Bring it to life" onSubmit={submit}>
      <ConnectionPicker value={connectionId} error={error} hint="It gets new rows, and changes only those. They can all be taken out again." onChange={(v) => { setConnectionId(v); setError(null); }} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Minutes" hint="At most 60"><NumberInput min={1} max={60} value={minutes} onCommit={setMinutes} className="tabular-nums" /></Field>
        <Field label="Rows a minute" hint="At most 600"><NumberInput min={10} max={600} value={rowsPerMinute} onCommit={setRowsPerMinute} className="tabular-nums" /></Field>
      </div>
      <Picker label="Speed" value={String(speed)} placeholder="" options={Object.entries(LIVE_SPEEDS).map(([value, label]) => ({ value, label }))} onChange={(v) => setSpeed(Number(v) as typeof speed)} />
      <Picker label="Rhythm" value={rhythm} placeholder="" options={Object.entries(LIVE_RHYTHMS).map(([value, label]) => ({ value, label }))} onChange={(v) => setRhythm(v as LiveRhythm)} />
      <Field label="Seed" info="seed" hint="The same seed tells the same story."><NumberInput min={0} max={2_147_483_647} value={seed} onCommit={setSeed} className="tabular-nums" /></Field>
    </Form>
  );
}

export const FORMS: Record<LabKind, (props: FormProps) => React.ReactElement> = { rehearsal: RehearsalForm, queries: QueriesForm, tenants: TenantsForm, live: LiveForm };
