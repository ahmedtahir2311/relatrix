import type { CSSProperties } from "react";
import { SAMPLES } from "../lib/sample-data";
import { CUSTOMERS, ORDERS, money } from "../lib/shop";
import { AccountLink } from "./account-link";
import { Parallax } from "./parallax";
import { TablePlate } from "./table-plate";

const enter = (after: number, duration: number, from: number, scale = 1): CSSProperties =>
  ({ "--after": `${after}ms`, "--for": `${duration}ms`, "--from": `${from}px`, "--from-scale": scale }) as CSSProperties;
const tilt = (deg: number): CSSProperties => ({ "--tilt": `${deg}deg` }) as CSSProperties;

export function Hero(): React.ReactElement {
  return (
    <section className="mx-auto grid max-w-[1440px] items-center gap-x-10 gap-y-14 px-(--gutter) pt-32 pb-16 sm:pt-40 lg:min-h-[min(100svh,960px)] lg:grid-cols-12 lg:pt-28">
      <div className="lg:col-span-6">
        <p style={enter(0, 400, 8)} className="mk-enter inline-flex items-center rounded-full border border-border bg-panel px-3.5 py-1.5 font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
          For PostgreSQL and MySQL
        </p>
        <h1 style={enter(80, 540, 14)} className="mk-display mk-enter mt-7 text-[clamp(2.7rem,5.6vw,5.4rem)]">
          Draw your database. <em>Fill it with data</em> that fits.
        </h1>
        <p className="mk-enter mt-6 max-w-[44ch] text-lg text-pretty text-muted-foreground" style={enter(160, 500, 12)}>
          Relatrix turns the tables you draw into linked test data, and the SQL to create them.
        </p>
        <div className="mk-enter mt-9 flex flex-wrap items-center gap-x-7 gap-y-4" style={enter(160, 500, 12)}>
          <AccountLink />
          <a href="#try" className="mk-underline mk-link py-2 text-base">Try it on this page</a>
        </div>
      </div>
      <HeroPrints />
    </section>
  );
}

/** One small shop, three ways: the drawing, the rows it produced, and what holds them together. */
function HeroPrints(): React.ReactElement {
  const { customers, orders } = SAMPLES[1];
  return (
    <div
      role="img"
      aria-label="A drawing of two tables, customers and orders, beside rows of orders that each name a real customer."
      style={enter(240, 640, 20, 0.985)}
      className="mk-enter relative mx-auto h-[500px] w-full max-w-[600px] sm:h-[560px] lg:col-span-6 lg:max-w-none"
    >
      <Parallax distance={8} className="absolute top-0 left-0 w-[86%] sm:w-[80%]">
        <div className="mk-print" style={tilt(-1.5)}>
          <div className="relative h-[330px] bg-background sm:h-[372px]">
            <svg viewBox="0 0 100 372" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[372px] w-full" fill="none">
              <path d="M46 75 C 52 75, 48 185, 54 185" stroke="var(--primary)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            <TablePlate name="customers" color="#6366f1" columns={CUSTOMERS} className="absolute top-4 left-4 w-[43%] max-sm:text-xs max-sm:[&_span:last-child]:hidden max-sm:[&_svg]:hidden [&>div:nth-child(n+5)]:max-sm:hidden" />
            <TablePlate name="orders" color="#22c55e" columns={ORDERS} className="absolute top-[90px] right-4 w-[43%] max-sm:text-xs max-sm:[&_span:last-child]:hidden max-sm:[&_svg]:hidden [&>div:nth-child(n+5)]:max-sm:hidden" />
          </div>
        </div>
      </Parallax>

      <Parallax distance={20} className="absolute right-0 bottom-0 w-[74%] sm:w-[60%]">
        <div className="mk-print" style={tilt(1.5)}>
          <div className="bg-background px-4 py-3 text-[13px]">
            <div className="flex justify-between border-b border-border pb-2 text-muted-foreground">
              <span>Customer</span>
              <span>Total</span>
            </div>
            {orders.slice(0, 5).map(([customer, total], i) => (
              <div key={i} style={enter(760 + i * 80, 320, 8)} className="mk-enter flex justify-between gap-4 border-b border-border/60 py-1.5 last:border-0">
                <span className="truncate">{customers[customer - 1][0]}</span>
                <span className="font-mono tabular-nums">{money(total)}</span>
              </div>
            ))}
          </div>
        </div>
      </Parallax>

      <Parallax distance={-14} className="absolute bottom-[7%] left-0 w-[176px] max-sm:hidden">
        <div className="mk-print border-0! bg-transparent! p-0!" style={tilt(-3)}>
          <p className="mk-note rounded-md! px-5 py-4 font-serif text-[22px] leading-[1.2] italic">
            Every order has a customer who exists.
          </p>
        </div>
      </Parallax>
    </div>
  );
}
