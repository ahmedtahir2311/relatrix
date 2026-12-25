"use client";

import { useRef } from "react";
import { useReducedMotion, useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { SAMPLES } from "../lib/sample-data";

const { customers, orders } = SAMPLES[1];
const counts = customers.map((_, i) => orders.filter(([c]) => c === i + 1).length);
const shown = counts.indexOf(Math.max(...counts));

const W = 1200;
const H = 420;
const orderX = (i: number): number => ((i + 0.5) / orders.length) * W;
const customerX = (i: number): number => ((i + 0.5) / customers.length) * W;

/** Every order of the sample shop, tied to its customer. The lines are the actual foreign keys. */
export function Threads(): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "end 75%"] });
  const clipPath = useTransform(scrollYProgress, [0, 1], reduce ? ["inset(0 0 0% 0)", "inset(0 0 0% 0)"] : ["inset(0 0 100% 0)", "inset(0 0 0% 0)"]);
  const [name] = customers[shown];

  return (
    <section className="py-(--section)">
      <div className="mx-auto max-w-[1440px] px-(--gutter)">
        <h2 className="mk-display max-w-[17ch] text-[clamp(2.9rem,8.2vw,8.25rem)] leading-[1.02]!">
          48 orders, <span className="whitespace-nowrap">12 customers,</span> <em>no loose ends</em>
        </h2>
        <p className="mt-8 max-w-[54ch] text-lg text-pretty text-muted-foreground lg:ml-[41.6%]">
          Test data breaks when a row points at something that isn’t there. Relatrix picks every foreign key from rows it has
          already made. Each thread below is one order from the sample shop, tied to its customer.
        </p>
      </div>
      <div ref={ref} className="mt-16">
        <m.div data-threads style={{ clipPath }}>
          <svg
            role="img"
            aria-label={`48 lines, one for each order, each ending at one of 12 customers. The bright ones are the ${counts[shown]} orders of ${name}.`}
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="block h-[300px] w-full sm:h-[420px]"
            fill="none"
          >
            {orders.map(([customer], i) => {
              const from = orderX(i);
              const to = customerX(customer - 1);
              const on = customer - 1 === shown;
              return (
                <path
                  key={i}
                  d={`M${from} 0 C ${from} ${H * 0.55}, ${to} ${H * 0.45}, ${to} ${H}`}
                  stroke={on ? "var(--foreground)" : "var(--primary)"}
                  strokeWidth={on ? 1.75 : 1.25}
                  strokeOpacity={on ? 1 : 0.55}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
        </m.div>
        <ul className="grid grid-cols-12 text-center text-[13px] text-muted-foreground max-lg:hidden" aria-label="Customers and how many orders each has">
          {customers.map(([customer], i) => (
            <li key={customer} className={i === shown ? "px-1 pt-4 text-foreground" : "px-1 pt-4"}>
              {customer}
              <span className="block tabular-nums">{counts[i]}</span>
            </li>
          ))}
        </ul>
        <p className="px-(--gutter) pt-5 text-[15px] text-muted-foreground lg:hidden">
          The bright threads are {name}’s {counts[shown]} orders.
        </p>
      </div>
    </section>
  );
}
