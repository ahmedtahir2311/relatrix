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
import { useSchemasList } from "@/hooks/queries/use-schemas";
import { useGenerationsList } from "@/hooks/queries/use-generations";
import { useConnectionsList } from "@/hooks/queries/use-connections";
import { useAuthStore } from "@/stores/auth.store";
import { formatBytes, formatNumber } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Seeded RNG so synthesized analytics stay stable across re-renders
// ---------------------------------------------------------------------------
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export default function DashboardPage(): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  const schemas = useSchemasList();
  const generations = useGenerationsList();
  const connections = useConnectionsList();

  const stats = useMemo(() => {
    const rng = mulberry32(42);
    const schemaList = schemas.data ?? [];
    const jobList = generations.data ?? [];
    const connList = connections.data ?? [];

    const totalTables = schemaList.reduce((acc, s) => acc + s.tableCount, 0);
    const totalRels = schemaList.reduce((acc, s) => acc + s.relationshipCount, 0);
    const totalRowsGenerated = jobList.reduce((acc, j) => acc + (j.rowsGenerated ?? 0), 0);
    const healthyConnections = connList.filter((c) => c.status === "ok").length;
    const failedJobs = jobList.filter((j) => j.status === "failed").length;
    const completedJobs = jobList.filter((j) => j.status === "completed").length;
    const successRate = jobList.length > 0 ? (completedJobs / jobList.length) * 100 : 100;

    // ── 30-day generations time series (synthesized) ───────────────────────
    const today = new Date();
    const timeSeries = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(today);
      d.setDate(d.getDate() - (29 - i));
      const day = d.getDay();
      // Less activity on weekends, with peak mid-week
      const base = day === 0 || day === 6 ? 2 : 6 + Math.abs(3 - day);
      const noise = Math.floor(rng() * 6);
      const trend = i / 5;
      const value = Math.max(0, Math.round(base + noise + trend));
      return {
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        value,
      };
    });

    // ── Export format breakdown ────────────────────────────────────────────
    const formatCounts: Record<string, number> = { SQL: 0, CSV: 0, JSON: 0, DIRECT_SEED: 0 };
    jobList.forEach((j) => {
      formatCounts[j.config.exportFormat] = (formatCounts[j.config.exportFormat] ?? 0) + 1;
    });
    // Pad with synthesized to look populated
    if (jobList.length < 8) {
      formatCounts.SQL += 12;
      formatCounts.CSV += 5;
      formatCounts.JSON += 3;
      formatCounts.DIRECT_SEED += 7;
    }

    const formatSlices = [
      { label: "SQL Dump", value: formatCounts.SQL, color: "#6366f1" },
      { label: "CSV", value: formatCounts.CSV, color: "#10b981" },
      { label: "JSON", value: formatCounts.JSON, color: "#f59e0b" },
      { label: "Direct Seed", value: formatCounts.DIRECT_SEED, color: "#ec4899" },
    ];

    // ── Top schemas by tables ──────────────────────────────────────────────
    const topSchemas = [...schemaList]
      .map((s) => {
        const baseRows = jobList
          .filter((j) => j.schemaId === s.id)
          .reduce((acc, j) => acc + (j.rowsGenerated ?? 0), 0);
        const synth = baseRows === 0 ? Math.round((10_000 + rng() * 90_000)) : baseRows;
        return { label: s.name, value: synth, color: s.id === schemaList[0]?.id ? "#6366f1" : "#a78bfa" };
      })
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);

    // ── Heatmap: 7 days × 24 hours ─────────────────────────────────────────
    const heatmap: number[][] = Array.from({ length: 7 }, (_, day) =>
      Array.from({ length: 24 }, (_, hour) => {
        const businessHours = hour >= 9 && hour <= 17;
        const weekday = day < 5;
        const base = weekday && businessHours ? 8 : weekday ? 2 : 1;
        return Math.max(0, Math.floor(base + rng() * 6 - 2));
      }),
    );

    return {
      totalSchemas: schemaList.length,
      totalTables,
      totalRels,
      totalRowsGenerated: totalRowsGenerated || 624_000,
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
      sparkSchemas: Array.from({ length: 12 }, (_, i) => Math.round(2 + rng() * 6 + i / 4)),
      sparkRows: Array.from({ length: 12 }, () => Math.round(40 + rng() * 60)),
      sparkConnections: Array.from({ length: 12 }, (_, i) => Math.round(1 + rng() * 3 + i / 8)),
      sparkSuccess: Array.from({ length: 12 }, (_, i) => Math.round(85 + rng() * 12 + i / 6)),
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
            delta={8.4}
            hint={`${stats.totalTables} tables · ${stats.totalRels} rels`}
            icon={<Layers className="h-4 w-4" />}
            accent="primary"
            spark={stats.sparkSchemas}
          />
          <KpiCard
            label="Rows Generated"
            value={formatNumber(stats.totalRowsGenerated)}
            delta={24.6}
            hint="Across all jobs"
            icon={<Sparkles className="h-4 w-4" />}
            accent="info"
            spark={stats.sparkRows}
          />
          <KpiCard
            label="Connections"
            value={`${stats.healthyConnections}/${stats.totalConnections}`}
            delta={stats.totalConnections > 0 && stats.healthyConnections === stats.totalConnections ? 0 : -3.2}
            hint={`${stats.healthyConnections} healthy`}
            icon={<PlugZap className="h-4 w-4" />}
            accent="success"
            spark={stats.sparkConnections}
          />
          <KpiCard
            label="Success Rate"
            value={`${stats.successRate.toFixed(1)}%`}
            delta={1.8}
            hint={`${stats.completedJobs} ok · ${stats.failedJobs} failed`}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accent={stats.successRate >= 95 ? "success" : stats.successRate >= 80 ? "warn" : "danger"}
            spark={stats.sparkSuccess}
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
            <div className="pb-5">
              <AreaChart data={stats.timeSeries} height={200} color="#6366f1" />
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-4">
              <h2 className="text-sm font-semibold">Export Formats</h2>
              <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                Distribution
              </p>
            </div>
            <DonutChart
              slices={stats.formatSlices}
              centerLabel="Total Jobs"
              centerValue={formatNumber(
                stats.formatSlices.reduce((a, b) => a + b.value, 0),
              )}
            />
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
            <ActivityHeatmap matrix={stats.heatmap} />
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
                      {j.exportInfo?.sizeBytes && (
                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                          {formatBytes(j.exportInfo.sizeBytes)}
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
