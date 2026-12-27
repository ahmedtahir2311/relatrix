"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InfoTip } from "@/components/ui/info-tip";
import type { Term } from "@/lib/glossary";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/layout/page-header";
import { AreaChart } from "@/components/charts/area-chart";
import { DonutChart } from "@/components/charts/donut-chart";
import { HorizontalBarChart } from "@/components/charts/bar-chart";
import { ActivityHeatmap } from "@/components/charts/heatmap";
import { StatStrip, type Stat } from "@/components/charts/stat-strip";
import { useSchemasList } from "@/features/schemas";
import { FormatLabel, JobStatusBadge, useGenerationsList } from "@/features/generation";
import { useConnectionsList } from "@/features/connections";
import { useAuthStore } from "@/stores/auth.store";
import { cn, formatBytes, formatNumber, formatRelative, plural } from "@/lib/utils";
import { GettingStarted } from "../_components/getting-started";
import {
  countByFormat,
  jobsByWeekdayAndHour,
  jobsPerDay,
  successRate,
  topSchemasByRows,
} from "../_lib/dashboard-stats";
import type { DbConnection, GenerationJob, SchemaSummary } from "@relatrix/contracts";

function greeting(hour: number): string {
  if (hour < 5) return "You’re up late";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function DashboardPage(): React.ReactElement {
  const user = useAuthStore((s) => s.user);
  const schemas = useSchemasList();
  const generations = useGenerationsList();
  const connections = useConnectionsList();
  const queries = [schemas, generations, connections];
  const failed = queries.filter((q) => q.isError);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        <PageHeader
          title={`${greeting(new Date().getHours())}, ${user?.name?.split(" ")[0] ?? "there"}`}
          description="Here’s what’s happening across your workspace."
          action={
            <Button asChild size="lg">
              <Link href="/schemas">
                <Database aria-hidden="true" />
                Open schemas
              </Link>
            </Button>
          }
        />

        {failed.length > 0 ? (
          <ErrorState
            title="Couldn’t load your dashboard"
            error={failed[0].error}
            retrying={failed.some((q) => q.isFetching)}
            onRetry={() => failed.forEach((q) => void q.refetch())}
          />
        ) : schemas.data && generations.data && connections.data ? (
          <Overview schemas={schemas.data} jobs={generations.data} connections={connections.data} />
        ) : (
          <OverviewSkeleton />
        )}
      </div>
    </div>
  );
}

function Overview({ schemas, jobs, connections }: {
  schemas: SchemaSummary[];
  jobs: GenerationJob[];
  connections: DbConnection[];
}): React.ReactElement {
  const charts = useMemo(() => {
    const formats = countByFormat(jobs);
    return {
      perDay: jobsPerDay(jobs, new Date()),
      heatmap: jobsByWeekdayAndHour(jobs),
      topSchemas: topSchemasByRows(schemas, jobs),
      formats: [
        { label: "SQL dump", value: formats.SQL, color: "var(--chart-1)" },
        { label: "CSV", value: formats.CSV, color: "var(--chart-3)" },
        { label: "JSON", value: formats.JSON, color: "var(--chart-4)" },
        { label: "Direct seed", value: formats.DIRECT_SEED, color: "var(--info)" },
      ],
    };
  }, [jobs, schemas]);

  const tables = schemas.reduce((sum, s) => sum + s.tableCount, 0);
  const relationships = schemas.reduce((sum, s) => sum + s.relationshipCount, 0);
  const rows = jobs.reduce((sum, j) => sum + (j.rowsGenerated ?? 0), 0);
  const healthy = connections.filter((c) => c.status === "ok").length;
  const failing = connections.filter((c) => c.status === "failed").length;
  const rate = successRate(jobs);
  const failedJobs = jobs.filter((j) => j.status === "failed").length;
  const thisMonth = charts.perDay.reduce((sum, d) => sum + d.value, 0);

  const stats: Stat[] = [
    {
      label: "Schemas",
      value: formatNumber(schemas.length),
      hint: `${plural(tables, "table")}, ${plural(relationships, "relationship")}`,
      href: "/schemas",
    },
    {
      label: "Rows generated",
      value: formatNumber(rows),
      hint: `Across ${plural(jobs.length, "job")}`,
      href: "/generations",
    },
    {
      label: "Healthy connections",
      value: connections.length === 0 ? "None" : `${healthy} of ${connections.length}`,
      hint: connections.length === 0 ? "None saved yet" : failing > 0 ? `${failing} failing` : "None failing",
      tone: failing > 0 ? "warn" : undefined,
      href: "/connections",
    },
    {
      label: "Success rate",
      value: rate === null ? "–" : `${rate.toFixed(rate % 1 === 0 ? 0 : 1)}%`,
      hint: rate === null ? "No finished jobs yet" : failedJobs > 0 ? `${failedJobs} failed` : "No failures",
      tone: failedJobs > 0 ? "danger" : undefined,
      href: "/generations",
    },
  ];

  return (
    <>
      <StatStrip stats={stats} />

      {jobs.length === 0 ? (
        <GettingStarted hasSchema={schemas.length > 0} hasConnection={connections.length > 0} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Panel
            title="Recent jobs"
            info="job"
            className="lg:col-span-2"
            action={
              <Link href="/generations" className="rounded-sm text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
                View all
              </Link>
            }
          >
            <ul className="-my-2 divide-y divide-border/60">
              {jobs.slice(0, 5).map((j) => (
                <li key={j.id}>
                  <Link
                    href={`/generations/progress?jobId=${j.id}`}
                    className="-mx-2 flex items-center gap-3 rounded-md px-2 py-3 transition-colors hover:bg-panel-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div translate="no" className="truncate font-mono text-[13px] font-medium">{j.schemaName}</div>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums">
                        {plural(j.rowsGenerated ?? 0, "row")}, {formatRelative(j.createdAt)}
                        {j.exportInfo?.fileSizeBytes ? `, ${formatBytes(j.exportInfo.fileSizeBytes)}` : ""}
                      </div>
                    </div>
                    <span className="hidden sm:block"><FormatLabel format={j.config.exportFormat} /></span>
                    <JobStatusBadge status={j.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Top schemas" note="By rows generated">
            <HorizontalBarChart data={charts.topSchemas} format={formatNumber} />
          </Panel>

          <Panel title="Jobs per day" note={thisMonth > 0 ? `${thisMonth} in the last 30 days` : undefined} className="lg:col-span-2">
            {thisMonth > 0 ? (
              <AreaChart data={charts.perDay} height={200} label="Generation jobs per day, last 30 days" />
            ) : (
              <p className="flex h-40 items-center justify-center text-[13px] text-muted-foreground">
                No jobs ran in the last 30 days.
              </p>
            )}
          </Panel>

          <Panel title="Export formats" info="exportFormats" note="By number of jobs">
            <DonutChart slices={charts.formats} centerLabel={jobs.length === 1 ? "job" : "jobs"} centerValue={formatNumber(jobs.length)} />
          </Panel>

          <Panel title="When jobs run" note="By weekday and hour, your time" className="lg:col-span-3">
            <ActivityHeatmap matrix={charts.heatmap} />
          </Panel>
        </div>
      )}
    </>
  );
}

function Panel({ title, info, note, action, className, children }: {
  title: string;
  info?: Term;
  note?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section className={cn("min-w-0 rounded-lg border border-border bg-panel p-5", className)}>
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          {info && <InfoTip term={info} className="-my-1" />}
        </div>
        {action ?? (note && <p className="text-xs text-muted-foreground">{note}</p>)}
      </div>
      {children}
    </section>
  );
}

function OverviewSkeleton(): React.ReactElement {
  return (
    <div role="status" aria-label="Loading your dashboard" className="space-y-6">
      <div className="h-[108px] animate-pulse rounded-lg bg-panel" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="h-80 animate-pulse rounded-lg bg-panel lg:col-span-2" />
        <div className="h-80 animate-pulse rounded-lg bg-panel" />
      </div>
    </div>
  );
}
