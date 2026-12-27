"use client";

import { formatBytes, formatNumber } from "@/lib/utils";
import { Part, Sql, formatMs } from "./parts";
import type { QueriesReport, QueryPoint } from "@relatrix/contracts";

export function QueriesReportView({ report }: { report: QueriesReport }): React.ReactElement {
  const slowest = Math.max(1, ...report.queries.flatMap((q) => q.points.map((p) => p.ms ?? report.timeLimitMs)));
  return (
    <div className="space-y-7">
      <Part title="As the data grows">
        <ul className="space-y-3">
          {report.queries.map((q, i) => (
            <li key={i} className="rounded-md border border-border bg-panel-2 p-3">
              <code translate="no" className="block max-h-24 overflow-auto font-mono text-xs leading-5 whitespace-pre-wrap">{q.sql}</code>
              {q.error ? (
                <p className="mt-2 text-xs text-danger-soft">{q.error}</p>
              ) : (
                <div className="mt-3 flex items-end gap-6">
                  <Curve points={q.points} top={slowest} limit={report.timeLimitMs} />
                  <dl className="grid flex-1 grid-cols-3 gap-3 text-xs tabular-nums">
                    {q.points.map((p) => (
                      <div key={p.scale}>
                        <dt className="text-muted-foreground">{p.scale}×</dt>
                        <dd className="text-[13px] font-medium">{p.ms === null ? `over ${formatMs(report.timeLimitMs)}` : formatMs(p.ms)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
              {q.fullScans.length > 0 && <p className="mt-2 text-xs text-warn">Reads all of <span translate="no" className="font-mono">{q.fullScans.join(", ")}</span></p>}
            </li>
          ))}
        </ul>
        <p className="text-xs text-pretty text-muted-foreground">
          {report.sizes.map((s) => `${s.scale}× is ${formatNumber(s.rows)} rows`).join(", ")}, in all tables together. The curve is on a logarithmic scale.
        </p>
      </Part>

      <Part title="Indexes that help">
        {report.indexes.length === 0 ? (
          <p className="text-xs text-pretty text-muted-foreground">None of the indexes that were tried made a slow query clearly faster.</p>
        ) : (
          <ul className="space-y-4">
            {report.indexes.map((x) => (
              <li key={x.sql} className="space-y-1.5">
                {x.helps.map((h) => (
                  <p key={h.query} className="text-xs">
                    Query {h.query + 1}: {h.beforeMs === null ? `over ${formatMs(report.timeLimitMs)}` : formatMs(h.beforeMs)} to <strong className="font-semibold text-success">{formatMs(h.afterMs)}</strong>, for {formatBytes(x.sizeBytes)} on disk
                  </p>
                ))}
                <Sql sql={x.sql} />
              </li>
            ))}
          </ul>
        )}
      </Part>
    </div>
  );
}

const WIDTH = 96;
const HEIGHT = 36;

/** Time against size, both logarithmic, on one scale for all queries. The numbers are beside it. */
function Curve({ points, top, limit }: { points: QueryPoint[]; top: number; limit: number }): React.ReactElement {
  const least = 0.01;
  const y = (ms: number): number => HEIGHT - 3 - (Math.log(Math.max(ms, least) / least) / Math.log(Math.max(top, 1) / least)) * (HEIGHT - 6);
  const at = points.map((p, i) => ({ x: 3 + (i / Math.max(1, points.length - 1)) * (WIDTH - 6), y: y(p.ms ?? limit), scale: p.scale }));
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width={WIDTH} height={HEIGHT} aria-hidden="true" className="shrink-0 text-brand">
      <line x1="0" x2={WIDTH} y1={HEIGHT - 0.5} y2={HEIGHT - 0.5} className="stroke-border" />
      <polyline points={at.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      {at.map((p) => <circle key={p.scale} cx={p.x} cy={p.y} r="2.5" fill="currentColor" />)}
    </svg>
  );
}
