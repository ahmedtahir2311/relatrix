"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { SAMPLES } from "../lib/sample-data";
import { money } from "../lib/shop";
import { Choice } from "./choice";

const SEEDS = SAMPLES.map((s, i) => ({ value: i, label: `Seed ${s.seed}` }));

/** Run along 48 generated orders; each one looks up the customer it points at. */
export function OrderScrubber(): React.ReactElement {
  const [sample, setSample] = useState(1);
  const [index, setIndex] = useState(17);
  const { customers, orders } = SAMPLES[sample];
  const [customerId, total] = orders[index];
  const [name, city] = customers[customerId - 1];
  const max = Math.max(...orders.map(([, t]) => t));

  return (
    <div className="mk-card flex h-full flex-col p-6 sm:p-9">
      <h3 className="mk-display text-[clamp(1.6rem,2.3vw,2.1rem)]">Pick an order. Meet its customer.</h3>
      <p className="mt-2 max-w-[48ch] text-muted-foreground">Slide along 48 generated orders. Taller bars are larger totals.</p>

      <div className="mk-scrub mt-8 flex h-32 items-end gap-[2px] sm:h-40 sm:gap-1">
        {orders.map(([customer, t], i) => (
          <span
            key={i}
            className={cn(
              "mk-bar h-full flex-1 rounded-full",
              i === index ? "bg-foreground" : customer === customerId ? "bg-brand" : "bg-panel-3",
            )}
            style={{ transform: `scaleY(${Math.max(0.06, t / max)})` }}
          />
        ))}
        <input
          type="range"
          min={0}
          max={orders.length - 1}
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
          aria-label="Order"
          aria-valuetext={`Order ${index + 1}, total ${money(total)}, customer ${name}`}
        />
      </div>

      <dl className="mt-7 grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-panel-2 px-5 py-4">
          <dt className="font-mono text-[13px] text-muted-foreground">orders</dt>
          <dd className="mt-1.5 flex items-baseline justify-between gap-3">
            <span className="text-lg">Order {index + 1}</span>
            <span key={sample} className="mk-value font-mono tabular-nums">{money(total)}</span>
          </dd>
          <dd className="font-mono text-[13px] text-brand">customer_id = {customerId}</dd>
        </div>
        <div className="rounded-2xl bg-panel-2 px-5 py-4">
          <dt className="font-mono text-[13px] text-muted-foreground">customers</dt>
          <dd key={sample} className="mk-value mt-1.5 truncate text-lg">{name}</dd>
          <dd className="flex justify-between gap-3 font-mono text-[13px]">
            <span className="text-brand">id = {customerId}</span>
            <span className="truncate text-muted-foreground">{city}</span>
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-7">
        <Choice legend="Seed" options={SEEDS} value={sample} onChange={setSample} />
        <p className="text-sm text-muted-foreground">The same seed always gives the same rows.</p>
      </div>
    </div>
  );
}
