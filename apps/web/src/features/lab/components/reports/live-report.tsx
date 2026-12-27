"use client";

import { formatNumber } from "@/lib/utils";
import { Part } from "./parts";
import type { LiveReport } from "@relatrix/contracts";

export function LiveReportView({ report }: { report: LiveReport }): React.ReactElement {
  const clock = new Date(report.clock).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  return (
    <div className="space-y-7">
      <Part title="In the database">
        <dl className="grid grid-cols-3 gap-3 text-xs tabular-nums">
          <Count label="New rows" value={report.inserted} />
          <Count label="Changes" value={report.updated} />
          <Count label="Refused" value={report.refused} />
        </dl>
        <p className="text-xs text-muted-foreground">It is {clock} in there.</p>
        {report.firstError && <p className="text-xs break-words text-danger-soft">The first refusal: {report.firstError}</p>}
        {report.rewound && <p role="status" className="text-xs">All of its rows have been taken out again.</p>}
      </Part>
      {report.recent.length > 0 && (
        <Part title="Latest">
          <ul className="space-y-1 font-mono text-xs text-muted-foreground">{report.recent.map((r, i) => <li key={`${r} ${i}`}>{r}</li>)}</ul>
        </Part>
      )}
    </div>
  );
}

function Count({ label, value }: { label: string; value: number }): React.ReactElement {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-base font-semibold">{formatNumber(value)}</dd>
    </div>
  );
}
