import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAMPLES, LIVE } from "../lib/examples-data";
import { CHANGES, CODE, DIFFICULT, QUERIES } from "../lib/findings-data";
import { SAMPLES } from "../lib/sample-data";
import { ChangeList } from "./change-list";
import { CodeFiles } from "./code-files";
import { DifficultValues } from "./difficult-values";
import { Examples } from "./examples";
import { LiveShop } from "./live-shop";
import { MotionProvider } from "./motion-provider";
import { Outputs } from "./outputs";
import { QueryGrowth } from "./query-growth";
import { RecipeRun } from "./recipe-run";
import { TenantWall } from "./tenant-wall";
import { nearestCustomer, Threads } from "./threads";

const show = (ui: React.ReactElement) => render(<MotionProvider>{ui}</MotionProvider>);
const button = (name: string | RegExp) => screen.getByRole("button", { name });
/** Everything in view: the test browser never reports that by itself. */
const inView = () => vi.stubGlobal("IntersectionObserver", class {
  constructor(private report: IntersectionObserverCallback) {}
  // Like a browser, it reports a moment later
  observe(target: Element) { queueMicrotask(() => act(() => this.report([{ isIntersecting: true, intersectionRatio: 1, target } as IntersectionObserverEntry], this as never))); }
  unobserve() {}
  disconnect() {}
});

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("wires", () => {
  const { customers, orders } = SAMPLES[1];

  it("tells who a customer is, and adds up their orders", () => {
    show(<Threads />);
    const list = screen.getByRole("list", { name: /^Customers and/ });
    customers.forEach(([name, city], i) => {
      fireEvent.click(within(list).getByRole("button", { name: new RegExp(name.replace(/[.]/g, "\\.")) }));
      const own = orders.filter(([c]) => c === i + 1);
      const sum = own.reduce((n, [, total]) => n + total, 0).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      expect(document.querySelector("[aria-live]")).toHaveTextContent(`${name}${city}. ${own.length} ${own.length === 1 ? "order" : "orders"}, ${sum} in all`);
      expect(document.querySelectorAll(".mk-wire.is-picked")).toHaveLength(own.length);
    });
  });

  it("finds the wire under the pointer, at either end", () => {
    orders.forEach(([customer], i) => expect(nearestCustomer(((i + 0.5) / orders.length) * 1200, 0)).toBe(customer - 1));
    customers.forEach((_, i) => {
      if (orders.some(([c]) => c === i + 1)) expect(nearestCustomer(((i + 0.5) / customers.length) * 1200, 420)).toBe(i);
    });
  });
});

it("outputs: shows the piece that is picked", () => {
  show(<Outputs />);
  const all = screen.getAllByRole("button");
  expect(all).toHaveLength(6);
  for (const one of all) {
    fireEvent.click(one);
    expect(all.filter((b) => b.getAttribute("aria-pressed") === "true")).toEqual([one]);
  }
});

it("changes: each shows its own SQL and risk, and only a deletion asks for a yes", () => {
  show(<ChangeList />);
  for (const c of CHANGES) {
    fireEvent.click(button(new RegExp(c.summary.replace(/[()]/g, "\\$&"))));
    const panel = document.querySelector("[aria-live]")!;
    expect(panel.querySelector("pre")!.textContent).toBe(c.sql);
    if (c.warning) expect(panel).toHaveTextContent(c.warning);
    expect(/separate yes/.test(panel.textContent!)).toBe(c.risk === "loses_data");
  }
});

it("queries: the time follows the size, and the index is only shown where it was measured", () => {
  show(<QueryGrowth />);
  const slow = () => screen.getAllByRole("listitem")[0];
  QUERIES[0].ms.forEach((ms, i) => {
    fireEvent.click(screen.getAllByRole("radio")[i]);
    expect(slow()).toHaveTextContent(`${ms} ms`);
  });
  fireEvent.click(screen.getAllByRole("radio")[0]);
  fireEvent.click(button("Add this index"));
  expect(screen.getAllByRole("radio")[2]).toBeChecked();
  expect(slow()).toHaveTextContent("0.04 ms");
  fireEvent.click(screen.getAllByRole("radio")[1]);
  expect(slow()).toHaveTextContent("0.79 ms");
  expect(button("Add this index")).toBeInTheDocument();
});

it("tenants: counts the ways in, and the fix closes all of them", () => {
  show(<TenantWall />);
  expect(screen.getAllByRole("img", { name: "Gets through" })).toHaveLength(16);
  expect(screen.getByText(/^16 ways into/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: "With the fix" }));
  expect(screen.queryByRole("img", { name: "Gets through" })).toBeNull();
  expect(screen.getByText("No way in")).toBeInTheDocument();
});

it("difficult values: shows each as text, never as part of the page", () => {
  show(<DifficultValues />);
  for (const d of DIFFICULT) {
    fireEvent.click(button(d.label));
    expect(document.querySelector("bdi")!.textContent).toBe(d.value);
  }
  expect(document.querySelector("bdi script")).toBeNull();
});

describe("live shop", () => {
  it("moves on, stops when paused, and starts the day over", async () => {
    inView();
    vi.useFakeTimers();
    show(<LiveShop />);
    await act(async () => {});
    const newest = () => screen.getAllByRole("listitem")[0].textContent;
    expect(newest()).toContain(LIVE[6][1]);
    act(() => void vi.advanceTimersByTime(1_100));
    expect(newest()).toContain(LIVE[7][1]);
    fireEvent.click(button("Pause"));
    act(() => void vi.advanceTimersByTime(10_000));
    expect(newest()).toContain(LIVE[7][1]);
    fireEvent.click(button("Play"));
    act(() => void vi.advanceTimersByTime(1_100 * (LIVE.length - 8)));
    expect(newest()).toContain(LIVE.at(-1)![1]);
    act(() => void vi.advanceTimersByTime(1_100));
    expect(newest()).toContain(LIVE[6][1]);
  });

  it("is a day in order", () => {
    const minutes = LIVE.map(([m]) => m);
    expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
  });
});

describe("examples", () => {
  it("draws every table of every example, and shows its rows", () => {
    show(<Examples />);
    for (const [i, { tables, links }] of Object.values(EXAMPLES).entries()) {
      fireEvent.click(within(screen.getByRole("group", { name: "Example" })).getAllByRole("button")[i]);
      expect(document.querySelectorAll(".mk-example-link")).toHaveLength(links.length);
      const drawing = screen.getAllByRole("group", { name: /^Tables of/ })[0];
      for (const t of tables) {
        fireEvent.click(within(drawing).getByRole("button", { name: t.name }));
        const rows = screen.getByRole("region", { name: `Rows of ${t.name}` });
        expect(within(rows).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(t.columns);
        expect(within(rows).getAllByRole("row")).toHaveLength(t.rows.length + 1);
      }
    }
  });

  it("only links tables that are there, and gives every column a value", () => {
    for (const { tables, links } of Object.values(EXAMPLES)) {
      const names = tables.map((t) => t.name);
      for (const ends of links) for (const end of ends) expect(names).toContain(end);
      for (const t of tables) for (const r of t.rows) expect(r).toHaveLength(t.columns.length);
    }
  });
});

it("recipe: prints line by line, and starts again on another computer", async () => {
  inView();
  vi.useFakeTimers();
  show(<RecipeRun />);
  await act(async () => {});
  const terminal = screen.getByLabelText("What the relatrix command prints");
  const hidden = () => terminal.querySelectorAll(".invisible").length;
  const lines = hidden();
  for (let i = 0; i < lines; i++) act(() => void vi.advanceTimersByTime(600));
  expect(hidden()).toBe(0);
  fireEvent.click(screen.getByRole("radio", { name: "CI" }));
  expect(hidden()).toBe(lines);
  expect(terminal).toHaveTextContent("runner:/work/shop $ relatrix seed relatrix.json");
});

it("code: switches between the two tools", () => {
  show(<CodeFiles />);
  expect(document.querySelector("pre")!.textContent).toBe(CODE.prisma.text);
  fireEvent.click(screen.getByRole("radio", { name: "Drizzle" }));
  expect(document.querySelector("pre")!.textContent).toBe(CODE.drizzle.text);
  expect(screen.getByText("schema.ts")).toBeInTheDocument();
});
