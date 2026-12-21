"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Activity, ArrowRight, Boxes, CheckCircle2, Database, FileCode2, FileJson, FileSpreadsheet, Layers, PlugZap, Sparkles, Table2, XCircle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { KpiCard } from "@/components/charts/kpi-card";
import { DonutChart } from "@/components/charts/donut-chart";
import { AreaChart } from "@/components/charts/area-chart";
import { HorizontalBarChart } from "@/components/charts/bar-chart";
import { ActivityHeatmap } from "@/components/charts/heatmap";
import { useSchemasList } from "@/features/schemas/hooks/use-schemas";
import { useGenerationsList } from "@/features/generation/hooks/use-generations";
import { useConnectionsList } from "@/features/connections/hooks/use-connections";
import { useAuthStore } from "@/stores/auth.store";
import { formatBytes, formatNumber } from "@/lib/utils";

export default function DashboardPage(): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  const schemas = useSchemasList();
  const generations = useGenerationsList();
  const connections = useConnectionsList();

  const stats = useMemo(() => {
    const schemaList = schemas.data ?? [];
    const jobList = generations.data ?? [];
    const connList = connections.data ?? [];

    const totalTables = schemaList.reduce((acc, s) => acc + s.tableCount, 0);
    const totalRels = schemaList.reduce((acc, s) => acc + s.relationshipCount, 0);
    const totalRowsGenerated = jobList.reduce((acc, j) => acc + (j.rowsGenerated ?? 0), 0);
    const healthyConnections = connList.filter((c) => c.status === "ok").length;
    const failedJobs = jobList.filter((j) => j.status === "failed").length;
    const completedJobs = jobList.filter((j) => j.status === "completed").length;
    const successRate = jobList.length > 0 ? (completedJobs / jobList.length) * 100 : null;

    // ── 30-day generations time series, bucketed from real job.createdAt ───
    const today = new Date();
    const dayBuckets = new Map<string, number>();
    for (let i = 0; i < 30; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - (29 - i));
      dayBuckets.set(d.toISOString().slice(0, 10), 0);
    }
    jobList.forEach((j) => {
      const key = j.createdAt.slice(0, 10);
      if (dayBuckets.has(key)) dayBuckets.set(key, (dayBuckets.get(key) ?? 0) + 1);
    });
    const timeSeries = Array.from(dayBuckets.entries()).map(([key, value]) => {
      const d = new Date(key);
      return { label: `${d.getMonth() + 1}/${d.getDate()}`, value };
    });

    // ── Export format breakdown — real counts, no padding ──────────────────
    const formatCounts: Record<string, number> = { SQL: 0, CSV: 0, JSON: 0, DIRECT_SEED: 0 };
    jobList.forEach((j) => {
      formatCounts[j.config.exportFormat] = (formatCounts[j.config.exportFormat] ?? 0) + 1;
    });
    const formatSlices = [
      { label: "SQL Dump", value: formatCounts.SQL, color: "#6366f1" },
      { label: "CSV", value: formatCounts.CSV, color: "#10b981" },
      { label: "JSON", value: formatCounts.JSON, color: "#f59e0b" },
      { label: "Direct Seed", value: formatCounts.DIRECT_SEED, color: "#ec4899" },
    ];

    // ── Top schemas by actual rows generated ────────────────────────────────
    const topSchemas = [...schemaList]
      .map((s, i) => {
        const rows = jobList
          .filter((j) => j.schemaId === s.id)
          .reduce((acc, j) => acc + (j.rowsGenerated ?? 0), 0);
        return { label: s.name, value: rows, color: i === 0 ? "#6366f1" : "#a78bfa" };
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);

    // ── Heatmap: 7 days × 24 hours, from real job.createdAt timestamps ─────
    const heatmap: number[][] = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
    jobList.forEach((j) => {
      const d = new Date(j.createdAt);
      heatmap[d.getDay()][d.getHours()] += 1;
    });

    return {
      totalSchemas: schemaList.length,
      totalTables,
      totalRels,
      totalRowsGenerated,
      healthyConnections,
      totalConnections: connList.length,
      successRate,
      failedJobs,
      completedJobs,
      totalJobs: jobList.length,
      timeSeries,
      formatSlices,
      topSchemas,
      heatmap,
      recentJobs: jobList.slice(0, 6),
    };
  }, [schemas.data, generations.data, connections.data]);

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 5) return "You're up late";
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  }, []);

  const firstName = user?.name?.split(" ")[0] ?? "there";

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-6 p-6">
        {/* Header */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {greeting}, <span className="text-primary">{firstName}</span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Here&apos;s what&apos;s happening across your workspace.
            </p>
          </div>
          <Link href="/schemas">
            <Button size="sm" className="gap-2">
              <Database className="h-3.5 w-3.5" />
              Open Schemas
              <ArrowRight className="h-3 w-3" />
            </Button>
          </Link>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Schemas"
            value={formatNumber(stats.totalSchemas)}
            hint={`${stats.totalTables} tables · ${stats.totalRels} rels`}
            icon={<Layers className="h-4 w-4" />}
            accent="primary"
          />
          <KpiCard
            label="Rows Generated"
            value={formatNumber(stats.totalRowsGenerated)}
            hint="Across all jobs"
            icon={<Sparkles className="h-4 w-4" />}
            accent="info"
          />
          <KpiCard
            label="Connections"
            value={`${stats.healthyConnections}/${stats.totalConnections}`}
            hint={stats.totalConnections > 0 ? `${stats.healthyConnections} healthy` : "None saved yet"}
            icon={<PlugZap className="h-4 w-4" />}
            accent={stats.totalConnections === 0 || stats.healthyConnections === stats.totalConnections ? "success" : "warn"}
          />
          <KpiCard
            label="Success Rate"
            value={stats.successRate === null ? "—" : `${stats.successRate.toFixed(1)}%`}
            hint={stats.totalJobs > 0 ? `${stats.completedJobs} ok · ${stats.failedJobs} failed` : "No jobs run yet"}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accent={
              stats.successRate === null
                ? "primary"
                : stats.successRate >= 95
                  ? "success"
                  : stats.successRate >= 80
                    ? "warn"
                    : "danger"
            }
          />
        </div>

        {/* Time series + Donut */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <Card className="lg:col-span-2 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Generations Over Time</h2>
                <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                  Last 30 days
                </p>
              </div>
              <Badge variant="secondary" className="font-mono text-[10px]">
                {stats.timeSeries.reduce((a, b) => a + b.value, 0)} total
              </Badge>
            </div>
            {stats.totalJobs > 0 ? (
              <div className="pb-5">
                <AreaChart data={stats.timeSeries} height={200} color="#6366f1" />
              </div>
            ) : (
              <p className="py-16 text-center text-xs text-muted-foreground">
                No generation jobs yet. Run one to see activity here.
              </p>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-4">
              <h2 className="text-sm font-semibold">Export Formats</h2>
              <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                Distribution
              </p>
            </div>
            {stats.totalJobs > 0 ? (
              <DonutChart
                slices={stats.formatSlices}
                centerLabel="Total Jobs"
                centerValue={formatNumber(
                  stats.formatSlices.reduce((a, b) => a + b.value, 0),
                )}
              />
            ) : (
              <p className="py-16 text-center text-xs text-muted-foreground">No jobs yet.</p>
            )}
          </Card>
        </div>

        {/* Heatmap + Top schemas */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Activity Heatmap</h2>
                <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                  Generations by day × hour
                </p>
              </div>
              <Badge variant="secondary" className="gap-1 font-mono text-[10px]">
                <Activity className="h-3 w-3" />
                Live
              </Badge>
            </div>
            {stats.totalJobs > 0 ? (
              <ActivityHeatmap matrix={stats.heatmap} />
            ) : (
              <p className="py-16 text-center text-xs text-muted-foreground">
                No generation activity yet.
              </p>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-4">
              <h2 className="text-sm font-semibold">Top Schemas</h2>
              <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                By rows generated
              </p>
            </div>
            {stats.topSchemas.length > 0 ? (
              <HorizontalBarChart
                data={stats.topSchemas}
                format={(n) => formatNumber(n)}
              />
            ) : (
              <p className="text-xs text-muted-foreground">No schemas yet.</p>
            )}
          </Card>
        </div>

        {/* Recent activity + Quick stats */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Recent Activity</h2>
                <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                  Latest generation jobs
                </p>
              </div>
              <Link
                href="/schemas"
                className="text-[10px] text-muted-foreground hover:text-foreground"
              >
                View all →
              </Link>
            </div>
            {stats.recentJobs.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No generation jobs yet. Open a schema and click Generate to start.
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {stats.recentJobs.map((j) => {
                  const Icon =
                    j.status === "completed"
                      ? CheckCircle2
                      : j.status === "failed"
                        ? XCircle
                        : Activity;
                  const FmtIcon =
                    j.config.exportFormat === "SQL"
                      ? FileCode2
                      : j.config.exportFormat === "CSV"
                        ? FileSpreadsheet
                        : j.config.exportFormat === "JSON"
                          ? FileJson
                          : Database;
                  return (
                    <li key={j.id} className="flex items-center gap-3 py-2.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          j.status === "completed"
                            ? "text-success"
                            : j.status === "failed"
                              ? "text-danger"
                              : "text-info"
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-mono text-xs font-medium">
                            {j.schemaName}
                          </span>
                          <Badge variant="secondary" className="gap-1 font-mono text-[9px]">
                            <FmtIcon className="h-2.5 w-2.5" />
                            {j.config.exportFormat}
                          </Badge>
                        </div>
                        <div className="mt-0.5 text-[10px] text-muted-foreground">
                          {formatNumber(j.rowsGenerated ?? 0)} rows ·{" "}
                          {formatDistanceToNow(new Date(j.createdAt), { addSuffix: true })}
                        </div>
                      </div>
                      {j.exportInfo?.fileSizeBytes && (
                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                          {formatBytes(j.exportInfo.fileSizeBytes)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-4">
              <h2 className="text-sm font-semibold">Quick Glance</h2>
              <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                Workspace overview
              </p>
            </div>
            <div className="space-y-3">
              <QuickStat
                icon={<Boxes className="h-3.5 w-3.5" />}
                label="Active schemas"
                value={`${stats.totalSchemas}`}
              />
              <QuickStat
                icon={<Table2 className="h-3.5 w-3.5" />}
                label="Total tables"
                value={`${stats.totalTables}`}
              />
              <QuickStat
                icon={<Layers className="h-3.5 w-3.5" />}
                label="Relationships"
                value={`${stats.totalRels}`}
              />
              <QuickStat
                icon={<PlugZap className="h-3.5 w-3.5" />}
                label="DB connections"
                value={`${stats.totalConnections}`}
              />
              <QuickStat
                icon={<Sparkles className="h-3.5 w-3.5" />}
                label="Jobs run"
                value={`${stats.totalJobs}`}
              />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function QuickStat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}): React.ReactElement {
  return (
    <div className="flex items-center justify-between rounded-md border border-border/60 bg-panel-2/60 px-3 py-2">
      <span className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="text-primary">{icon}</span>
        {label}
      </span>
      <span className="font-mono text-sm font-semibold">{value}</span>
    </div>
  );
}
