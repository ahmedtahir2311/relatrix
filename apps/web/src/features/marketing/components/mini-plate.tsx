import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { during } from "./scene-words";

/** A small table in a pinned scene. Each part comes at its own time; the sizes are ems. */
export function MiniPlate({ name, color, columns, at, className }: {
  name: string;
  color: string;
  columns: Array<{ name: string; at: number; key?: "primary" | "foreign"; className?: string }>;
  at: number;
  className?: string;
}): React.ReactElement {
  return (
    <div translate="no" className={cn("mk-mini mk-in", className)} style={{ ...during(at, 0.05), "--color": color } as CSSProperties}>
      <p>{name}</p>
      {columns.map((c) => <div key={c.name} data-key={c.key} className={cn("mk-in", c.className)} style={during(c.at, 0.05)}>{c.name}</div>)}
    </div>
  );
}
