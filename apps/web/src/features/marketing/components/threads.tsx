"use client";

import { useRef, useState } from "react";
import { useInView, useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { cn } from "@/lib/utils";
import { SAMPLES } from "../lib/sample-data";

const { customers, orders } = SAMPLES[1];
const ordersOf = customers.map((_, i) => orders.filter(([c]) => c === i + 1));
const busiest = ordersOf.reduce((best, list, i) => (list.length > ordersOf[best].length ? i : best), 0);
const largest = Math.max(...orders.map(([, total]) => total));

const W = 1200;
const H = 420;
const orderX = (i: number): number => ((i + 0.5) / orders.length) * W;
const customerX = (i: number): number => ((i + 0.5) / customers.length) * W;
const wire = (from: number, to: number): string => `M${from} 0 C ${from} ${H * 0.55}, ${to} ${H * 0.45}, ${to} ${H}`;

/** The customer whose wire passes closest to a point. */
export function nearestCustomer(x: number, y: number): number {
  // How far along a wire this height is; the same for all of them
  let [low, high] = [0, 1];
  for (let i = 0; i < 14; i++) {
    const t = (low + high) / 2;
    if (H * (3 * (1 - t) ** 2 * t * 0.55 + 3 * (1 - t) * t ** 2 * 0.45 + t ** 3) < y) low = t;
    else high = t;
  }
  const across = 3 * low ** 2 - 2 * low ** 3;
  let best = { distance: Infinity, customer: 0 };
  orders.forEach(([c], i) => {
    const distance = Math.abs(orderX(i) + (customerX(c - 1) - orderX(i)) * across - x);
    if (distance < best.distance) best = { distance, customer: c - 1 };
  });
  return best.customer;
}

/** Every order of the sample shop, tied to its customer. The wires are the actual foreign keys. */
export function Threads(): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState(busiest);
  // The lights only run while someone can see them
  const running = useInView(ref, { amount: 0.25 });
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "end 75%"] });
  const clipPath = useTransform(scrollYProgress, [0, 1], ["inset(-12px 0 100% 0)", "inset(-12px 0 -12px 0)"]);
  const [name, city] = customers[picked];
  const own = ordersOf[picked];
  const sum = own.reduce((n, [, total]) => n + total, 0);

  const onPointer = (e: React.PointerEvent<SVGSVGElement>): void => {
    const box = e.currentTarget.getBoundingClientRect();
    setPicked(nearestCustomer(((e.clientX - box.left) / box.width) * W, ((e.clientY - box.top) / box.height) * H));
  };

  return (
    <section className="py-(--section)">
      <div className="mx-auto max-w-[1440px] px-(--gutter)">
        <h2 className="mk-display max-w-[17ch] text-[clamp(2.9rem,8.2vw,8.25rem)] leading-[1.02]!">
          48 orders, <span className="whitespace-nowrap">12 customers,</span> <em>no loose ends</em>
        </h2>
        <div className="mt-8 grid gap-x-10 gap-y-8 lg:grid-cols-12 lg:items-end">
          <p className="max-w-[54ch] text-lg text-pretty text-muted-foreground lg:col-span-6">
            Test data breaks when a row points at something that isn’t there. Relatrix picks every foreign key from rows it has
            already made. Each wire is one order of the sample shop, tied to its customer. Follow one.
          </p>
          <p aria-live="polite" className="lg:col-span-5 lg:col-start-8 lg:text-right">
            <span key={picked} className="mk-value block">
              <span className="block font-serif text-[clamp(1.6rem,2.4vw,2.2rem)] leading-tight">{name}</span>
              <span className="mt-1 block text-muted-foreground tabular-nums">{city}. {own.length} {own.length === 1 ? "order" : "orders"}, {sum.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} in all</span>
            </span>
          </p>
        </div>
      </div>

      <div ref={ref} className={cn("mk-wires mt-14", running && "is-running")}>
        <div aria-hidden="true" className="mx-auto flex max-w-[1440px] justify-between px-(--gutter) pb-4 text-[13px] text-muted-foreground"><span>Orders, larger ones brighter</span></div>
        <m.div data-threads style={{ clipPath }}>
          <svg
            role="img"
            aria-label={`48 wires, one for each order, each ending at one of 12 customers. The bright ones are the ${own.length} of ${name}.`}
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="block h-[320px] w-full cursor-crosshair touch-pan-y overflow-visible sm:h-[440px]"
            fill="none"
            onPointerMove={(e) => e.pointerType === "mouse" && onPointer(e)}
            onPointerDown={onPointer}
          >
            {orders.map(([c, total], i) => (
              <path key={i} d={wire(orderX(i), customerX(c - 1))} className={cn("mk-wire", c - 1 === picked && "is-picked")} style={{ "--weight": 0.22 + (total / largest) * 0.4 } as React.CSSProperties} vectorEffect="non-scaling-stroke" />
            ))}
            {/* An order on its way to its customer: all of the picked one's, and a few others */}
            {orders.map(([c], i) =>
              c - 1 === picked || i % 5 === 0 ? (
                <path key={`${i} ${c - 1 === picked}`} d={wire(orderX(i), customerX(c - 1))} pathLength={1} className={cn("mk-spark", c - 1 === picked && "is-picked")} style={{ animationDelay: `${(i * 0.37) % 2.6}s` }} vectorEffect="non-scaling-stroke" />
              ) : null,
            )}
            {/* Lines of no length with round ends: dots that the stretched drawing can't squash */}
            {orders.map(([c, total], i) => (
              <path key={i} d={`M${orderX(i)} 0h.01`} className={cn("mk-knot", c - 1 === picked && "is-picked")} strokeWidth={3 + (total / largest) * 5} vectorEffect="non-scaling-stroke" />
            ))}
            {customers.map((_, i) => (
              <path key={i} d={`M${customerX(i)} ${H}h.01`} className={cn("mk-knot is-customer", i === picked && "is-picked")} strokeWidth={6 + ordersOf[i].length * 1.5} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
        </m.div>
        <ul className="grid grid-cols-12 pt-3 text-center text-[13px]" aria-label="Customers and how many orders each has">
          {customers.map(([customer], i) => (
            <li key={customer}>
              <button
                type="button"
                aria-pressed={i === picked}
                onClick={() => setPicked(i)}
                onFocus={() => setPicked(i)}
                className={cn("mk-wire-end min-h-11 w-full px-0.5 py-2 lg:px-1", i === picked ? "text-foreground" : "text-muted-foreground")}
              >
                <span className="max-lg:sr-only">{customer}</span>
                <span className="block tabular-nums">{ordersOf[i].length}<span className="sr-only"> orders</span></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
