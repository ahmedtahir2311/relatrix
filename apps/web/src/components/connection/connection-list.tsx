"use client";

import { useEffect, useState, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Check,
  Clock,
  Copy,
  Database,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Pencil,
  Plug,
  Search,
  Server,
  ShieldOff,
  Trash2,
  User,
  Wifi,
  XCircle,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useConnectionsList,
  useDeleteConnection,
  useRevealCredentials,
  useTestConnection,
} from "@/hooks/queries/use-connections";
import { ConnectionForm } from "./connection-form";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { cn } from "@/lib/utils";
import type {
  DbConnection,
  TestConnectionResult,
} from "@relatrix/contracts";

const PAGE_SIZE = 10;

export function ConnectionList(): React.ReactElement {
  const list = useConnectionsList();
  const remove = useDeleteConnection();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);

  // Hooks must run unconditionally, before either early return below.
  const rows = useMemo(() => list.data ?? [], [list.data]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.host.toLowerCase().includes(q) ||
        c.database.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.dialect.toLowerCase().includes(q),
    );
  }, [rows, search]);

  if (list.isLoading) {
    return (
      <div className="space-y-1 rounded-md border border-border">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-12 animate-pulse bg-muted/30" />
        ))}
      </div>
    );
  }

  if (!rows.length) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-md border border-border text-center text-muted-foreground">
        <Plug className="h-8 w-8" />
        <p className="text-sm">No connections yet.</p>
        <p className="text-xs">Add one to enable Direct Seed exports.</p>
      </div>
    );
  }

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const slice = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const editingConn = rows.find((c) => c.id === editingId) ?? null;
  const viewingConn = rows.find((c) => c.id === viewingId) ?? null;

  return (
    <div className="flex flex-col gap-3">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          placeholder="Search by name, host, database, or dialect…"
          className="pl-9"
        />
      </div>

      <div className="overflow-hidden rounded-md border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-panel-2">
              <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Name
              </th>
              <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Host
              </th>
              <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Database
              </th>
              <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {slice.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-xs text-muted-foreground">
                  No connections match <span className="font-mono">&ldquo;{search}&rdquo;</span>
                </td>
              </tr>
            )}
            {slice.map((c) => (
              <tr key={c.id} className="bg-panel transition-colors hover:bg-panel-2">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                      c.dialect === "postgresql" ? "bg-blue-500/15" : "bg-orange-500/15",
                    )}>
                      <Database className={cn(
                        "h-3.5 w-3.5",
                        c.dialect === "postgresql" ? "text-blue-400" : "text-orange-400",
                      )} />
                    </div>
                    <div>
                      <div className="font-medium leading-none">{c.name}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-muted-foreground capitalize">{c.dialect}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="font-mono text-xs text-muted-foreground">{c.host}:{c.port}</span>
                  {c.ssl && <Badge variant="outline" className="ml-2 text-[9px]">SSL</Badge>}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{c.database}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <TooltipIconButton
                      icon={<Eye className="h-3.5 w-3.5" />}
                      label="View connection details"
                      className="h-7 w-7"
                      onClick={() => setViewingId(c.id)}
                    />
                    <TooltipIconButton
                      icon={<Pencil className="h-3.5 w-3.5" />}
                      label="Edit connection"
                      className="h-7 w-7"
                      onClick={() => setEditingId(c.id)}
                    />
                    <TooltipIconButton
                      icon={<Trash2 className={cn("h-3.5 w-3.5", deletingId === c.id ? "text-danger" : "text-muted-foreground hover:text-danger")} />}
                      label="Delete connection"
                      className="h-7 w-7"
                      disabled={deletingId === c.id}
                      onClick={() => { setDeletingId(c.id); remove.mutate(c.id, { onSettled: () => setDeletingId(null) }); }}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2">{page + 1} / {totalPages}</span>
            <Button size="sm" variant="ghost" className="h-7 w-7 p-0" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {editingConn && (
        <ConnectionForm
          edit={editingConn}
          open={true}
          onOpenChange={(o) => !o && setEditingId(null)}
          trigger={<></>}
        />
      )}

      {viewingConn && (
        <ConnectionDetailModal
          connection={viewingConn}
          open={true}
          onOpenChange={(o) => !o && setViewingId(null)}
          onEdit={() => { setEditingId(viewingConn.id); setViewingId(null); }}
        />
      )}
    </div>
  );
}

interface DetailModalProps {
  connection: DbConnection;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onEdit: () => void;
}

function ConnectionDetailModal({ connection: c, open, onOpenChange, onEdit }: DetailModalProps): React.ReactElement {
  const isPostgres = c.dialect === "postgresql";
  const testMut = useTestConnection();
  const revealMut = useRevealCredentials();
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Auto-hide a revealed password after 20s so it doesn't stay on screen
  // indefinitely while the modal is open (a stale screen-share, a step away
  // from the desk). Re-revealing after this still requires a fresh backend
  // call, not just cached state, so it's re-throttled and re-audited too.
  useEffect(() => {
    if (!showPassword) return;
    const timer = setTimeout(() => {
      setShowPassword(false);
      setRevealedPassword(null);
    }, 20_000);
    return () => clearTimeout(timer);
  }, [showPassword]);

  const maskedDsn = `${c.dialect}://${c.username}:••••••@${c.host}:${c.port}/${c.database}${c.ssl ? "?sslmode=require" : ""}`;
  const revealedDsn = revealedPassword
    ? `${c.dialect}://${c.username}:${revealedPassword}@${c.host}:${c.port}/${c.database}${c.ssl ? "?sslmode=require" : ""}`
    : maskedDsn;

  const onCopy = async (): Promise<void> => {
    let password = revealedPassword;
    if (!password) {
      try {
        const data = await revealMut.mutateAsync(c.id);
        password = data.password;
        setRevealedPassword(password);
      } catch (err) {
        toast.error("Could not retrieve credentials", { description: String((err as Error).message ?? err) });
        return;
      }
    }
    const dsn = `${c.dialect}://${c.username}:${password}@${c.host}:${c.port}/${c.database}${c.ssl ? "?sslmode=require" : ""}`;
    await navigator.clipboard.writeText(dsn);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const onTogglePassword = async (): Promise<void> => {
    if (showPassword) {
      setShowPassword(false);
      return;
    }
    if (revealedPassword) {
      setShowPassword(true);
      return;
    }
    try {
      const data = await revealMut.mutateAsync(c.id);
      setRevealedPassword(data.password);
      setShowPassword(true);
    } catch (err) {
      toast.error("Could not reveal credentials", { description: String((err as Error).message ?? err) });
    }
  };

  const onTest = async (): Promise<void> => {
    setTestResult(null);
    try {
      const r = await testMut.mutateAsync(c.id);
      setTestResult(r);
      if (r.ok) toast.success("Connection OK", { description: `${r.serverVersion ?? ""} · ${r.latencyMs}ms` });
      else toast.error("Connection failed", { description: r.error });
    } catch (err) {
      toast.error("Test failed", { description: String((err as Error).message ?? err) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-[520px]">
        <DialogHeader className="sr-only">
          <DialogTitle>{c.name}</DialogTitle>
          <DialogDescription>Connection details</DialogDescription>
        </DialogHeader>

        {/* Hero banner */}
        <div className={cn(
          "relative flex items-center gap-4 px-6 py-5",
          isPostgres
            ? "bg-gradient-to-br from-blue-950/80 via-blue-900/40 to-panel border-b border-blue-500/20"
            : "bg-gradient-to-br from-orange-950/80 via-orange-900/40 to-panel border-b border-orange-500/20",
        )}>
          <div className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border",
            isPostgres ? "border-blue-500/30 bg-blue-500/20 text-blue-300" : "border-orange-500/30 bg-orange-500/20 text-orange-300",
          )}>
            <Database className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-semibold text-foreground">{c.name}</h2>
              <StatusPip status={c.status} />
            </div>
            <p className={cn("mt-0.5 text-[11px] font-mono uppercase tracking-wider", isPostgres ? "text-blue-400" : "text-orange-400")}>
              {c.dialect}
            </p>
          </div>

          <Button
            size="sm"
            variant="ghost"
            className="h-7 shrink-0 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            onClick={onEdit}
          >
            <Pencil className="mr-1.5 h-3 w-3" />
            Edit
          </Button>
        </div>

        {/* DSN strip with eye toggle + copy */}
        <div className="flex items-center gap-1 border-b border-border/50 bg-panel-2 px-4 py-2.5">
          <p className="min-w-0 flex-1 break-all font-mono text-[11px] text-muted-foreground/70">
            {showPassword ? revealedDsn : maskedDsn}
          </p>
          <button
            type="button"
            onClick={onCopy}
            disabled={revealMut.isPending || copied}
            className={cn(
              "shrink-0 rounded p-1 transition disabled:opacity-40",
              copied
                ? "text-emerald-400"
                : "text-muted-foreground/50 hover:bg-panel-3 hover:text-foreground",
            )}
            title="Copy connection string with password"
          >
            {copied
              ? <Check className="h-3.5 w-3.5" />
              : revealMut.isPending && !showPassword
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
              : <Copy className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onTogglePassword}
            disabled={revealMut.isPending}
            className="shrink-0 rounded p-1 text-muted-foreground/50 transition hover:bg-panel-3 hover:text-foreground disabled:opacity-40"
            title={showPassword ? "Hide password" : "Reveal password"}
          >
            {revealMut.isPending
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
              : showPassword
              ? <EyeOff className="h-3.5 w-3.5" />
              : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Info tiles */}
        <div className="grid grid-cols-2 gap-px bg-border/40 border-b border-border/40">
          <InfoTile icon={<Server className="h-3.5 w-3.5" />} label="Host" value={c.host} mono />
          <InfoTile icon={<span className="font-mono text-[10px] font-bold">#</span>} label="Port" value={String(c.port)} mono />
          <InfoTile icon={<Database className="h-3.5 w-3.5" />} label="Database" value={c.database} mono />
          <InfoTile icon={<User className="h-3.5 w-3.5" />} label="Username" value={c.username} mono />
        </div>

        {/* SSL + status row */}
        <div className="flex items-stretch divide-x divide-border/40 border-b border-border/40">
          <div className="flex flex-1 items-center gap-2.5 px-5 py-3.5">
            {c.ssl ? (
              <>
                <Lock className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-xs font-medium text-emerald-400">SSL / TLS enabled</span>
              </>
            ) : (
              <>
                <ShieldOff className="h-3.5 w-3.5 text-muted-foreground/50" />
                <span className="text-xs text-muted-foreground/50">No SSL</span>
              </>
            )}
          </div>
          <div className="flex flex-1 items-center gap-2.5 px-5 py-3.5">
            <StatusDetail status={c.status} lastError={c.lastError ?? undefined} />
          </div>
        </div>

        {/* Timeline — live because parent derives connection from fresh list */}
        <div className="space-y-2 px-6 py-4">
          <TimelineRow
            icon={<Clock className="h-3 w-3" />}
            label="Created"
            value={formatDistanceToNow(new Date(c.createdAt), { addSuffix: true })}
            sub={new Date(c.createdAt).toLocaleString()}
          />
          {c.lastTestedAt ? (
            <TimelineRow
              icon={<CheckCircle2 className="h-3 w-3" />}
              label="Last tested"
              value={formatDistanceToNow(new Date(c.lastTestedAt), { addSuffix: true })}
              sub={new Date(c.lastTestedAt).toLocaleString()}
              accent={c.status === "ok" ? "success" : c.status === "failed" ? "danger" : undefined}
            />
          ) : (
            <TimelineRow
              icon={<Clock className="h-3 w-3" />}
              label="Last tested"
              value="Never tested"
            />
          )}
          {c.lastError && (
            <div className="mt-1 rounded-md border border-danger/20 bg-danger/5 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-danger/70">Last error</p>
              <p className="mt-0.5 font-mono text-[11px] text-danger">{c.lastError}</p>
            </div>
          )}
        </div>

        {/* Test result inline banner */}
        {testResult && (
          <div className={cn(
            "mx-6 rounded-md border px-4 py-2.5",
            testResult.ok ? "border-emerald-500/30 bg-emerald-500/10" : "border-danger/30 bg-danger/10",
          )}>
            {testResult.ok ? (
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <div>
                  <p className="text-xs font-semibold text-emerald-400">Connection successful</p>
                  <p className="mt-0.5 font-mono text-[10px] text-emerald-400/70">
                    {testResult.serverVersion && <span>{testResult.serverVersion} · </span>}
                    {testResult.latencyMs}ms latency
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <XCircle className="h-4 w-4 shrink-0 text-danger" />
                <div>
                  <p className="text-xs font-semibold text-danger">Connection failed</p>
                  {testResult.error && <p className="mt-0.5 font-mono text-[10px] text-danger/70">{testResult.error}</p>}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer: ID + Test Now */}
        <div className="flex items-center justify-between border-t border-border/40 bg-panel-2 px-6 py-3">
          <p className="font-mono text-[10px] text-muted-foreground/40">ID · {c.id}</p>
          <Button
            size="sm"
            variant="secondary"
            className="h-7 gap-1.5 px-3 text-xs"
            onClick={onTest}
            disabled={testMut.isPending}
          >
            {testMut.isPending
              ? <><Loader2 className="h-3 w-3 animate-spin" />Testing…</>
              : <><Wifi className="h-3 w-3" />Test Now</>}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function InfoTile({ icon, label, value, mono }: { icon: React.ReactNode; label: string; value: string; mono?: boolean }): React.ReactElement {
  return (
    <div className="flex items-start gap-3 bg-panel px-5 py-3.5">
      <span className="mt-0.5 shrink-0 text-muted-foreground/60">{icon}</span>
      <div className="min-w-0">
        <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground/50">{label}</p>
        <p className={cn("mt-0.5 truncate text-sm font-medium text-foreground", mono && "font-mono")}>{value}</p>
      </div>
    </div>
  );
}

function TimelineRow({ icon, label, value, sub, accent }: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  accent?: "success" | "danger";
}): React.ReactElement {
  return (
    <div className="flex items-center gap-3">
      <span className={cn(
        "shrink-0",
        accent === "success" ? "text-emerald-400" : accent === "danger" ? "text-danger" : "text-muted-foreground/40",
      )}>
        {icon}
      </span>
      <span className="w-20 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/50">{label}</span>
      <span className="text-xs text-foreground">{value}</span>
      {sub && <span className="text-[10px] text-muted-foreground/40">{sub}</span>}
    </div>
  );
}

function StatusPip({ status }: { status: DbConnection["status"] }): React.ReactElement {
  if (status === "ok") {
    return (
      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/20">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-danger/20">
        <span className="h-1.5 w-1.5 rounded-full bg-danger" />
      </span>
    );
  }
  return (
    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-muted/30">
      <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />
    </span>
  );
}

function StatusDetail({ status, lastError }: { status: DbConnection["status"]; lastError?: string }): React.ReactElement {
  if (status === "ok") {
    return (
      <>
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
        <span className="text-xs font-medium text-emerald-400">Connected</span>
      </>
    );
  }
  if (status === "failed") {
    return (
      <>
        <XCircle className="h-3.5 w-3.5 text-danger" />
        <span className="text-xs font-medium text-danger">{lastError ? "Failed" : "Connection failed"}</span>
      </>
    );
  }
  return (
    <>
      <span className="h-3.5 w-3.5 rounded-full border border-muted-foreground/30" />
      <span className="text-xs text-muted-foreground/50">Untested</span>
    </>
  );
}
