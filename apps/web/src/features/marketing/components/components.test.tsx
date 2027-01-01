import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth.store";
import { session } from "@/test/fixtures";
import { PageOpening } from "./page-opening";
import { SiteFooter } from "./site-footer";
import { GROWTH } from "../lib/scene-data";
import { SAMPLES } from "../lib/sample-data";
import { AnswerKey } from "./answer-key";
import { FlipCard } from "./flip-card";
import { HowItWorks } from "./how-it-works";
import { JobTimeline } from "./job-timeline";
import { Languages } from "./languages";
import { MotionProvider } from "./motion-provider";
import { OrderScrubber } from "./order-scrubber";
import { Questions } from "./questions";
import { Rehearsal } from "./rehearsal";
import { SiteHeader } from "./site-header";

const show = (ui: React.ReactElement) => render(<MotionProvider>{ui}</MotionProvider>);

beforeEach(() => {
  localStorage.clear();
  useAuthStore.setState({ user: null, token: null, refreshToken: null, expiresAt: null, hydrated: false });
});

describe("header", () => {
  it("offers an account to visitors, and the dashboard to someone signed in", async () => {
    const { unmount } = show(<SiteHeader />);
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", "/sign-up");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
    unmount();
    // A returning visitor: the session is in storage, not in memory yet
    useAuthStore.getState().setSession(session());
    useAuthStore.setState({ user: null, hydrated: false });
    show(<SiteHeader />);
    expect(await screen.findByRole("link", { name: "Open dashboard" })).toHaveAttribute("href", "/dashboard");
    expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
  });

  it("leads to the page for teams, and has no entry for open source", () => {
    show(<SiteHeader />);
    expect(screen.getByRole("link", { name: "Teams" })).toHaveAttribute("href", "/teams");
    expect(screen.queryByRole("link", { name: "Open source" })).not.toBeInTheDocument();
  });

  it("links to the code with an icon that has a name", () => {
    show(<SiteHeader />);
    expect(screen.getByRole("link", { name: "Relatrix on GitHub" })).toHaveAttribute("href", "https://github.com/ahmedtahir2311/relatrix");
  });

  it("opens a menu on phones that closes with Escape or a choice", async () => {
    show(<SiteHeader />);
    const open = () => fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    open();
    const menu = screen.getByRole("dialog", { name: "Menu" });
    expect(within(menu).getAllByRole("link").map((l) => l.textContent)).toEqual(["How it works", "All features", "Schema designer", "Import and export", "Test data", "Database changes", "Find problems", "Coding assistants", "Examples", "Teams", "npm package", "Run it yourself", "Security", "Sign in", "GitHub"]);
    expect(within(menu).getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/ahmedtahir2311/relatrix");
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    open();
    const link = screen.getByRole("link", { name: "Security" });
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("how it works", () => {
  it("has every step in words, in order, and describes the drawing once", () => {
    show(<HowItWorks />);
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Draw it", "Link it", "Fill it", "Send it"]);
    expect(screen.getByRole("img")).toHaveAccessibleName(/12 customers and 48 orders/);
    // The place the header's link jumps to
    expect(document.getElementById("how")).toContainElement(screen.getByRole("img"));
  });

  it("ties each order to the customer it belongs to", () => {
    show(<HowItWorks />);
    const { customers, orders } = SAMPLES[1];
    const names = [...document.querySelectorAll(".mk-shop-rows:not(.is-orders) li")].map((li) => li.textContent);
    const threads = [...document.querySelectorAll(".mk-shop-threads path")].map((p) => p.getAttribute("d")!);
    expect(threads).toHaveLength(6);
    threads.forEach((d, i) => {
      const row = Number(/^M0 ([\d.]+)/.exec(d)![1]) - 0.5;
      expect(names[row]).toBe(customers[orders[i][0] - 1][0]);
      expect(d.endsWith(` ${i + 0.5}`)).toBe(true);
    });
  });
});

describe("the answer key", () => {
  it("has the same figures on the screen and on paper, each 8% more than the last", () => {
    show(<AnswerKey />);
    const [screenRows, paperRows] = [...document.querySelectorAll(".mk-key-sheet ul")].map((ul) => [...ul.children].map((li) => li.textContent));
    expect(paperRows).toEqual(screenRows);
    expect(paperRows.at(-1)).toBe("November14,517.44");
    for (let i = 1; i < GROWTH.length; i++) expect(GROWTH[i][1]).toBeCloseTo(GROWTH[0][1] * 1.08 ** i, 1);
  });
});

describe("the rehearsal", () => {
  it("draws the waits that were measured", () => {
    show(<Rehearsal />);
    for (const [title, longest] of [["All at once", 95], ["In small steps", 3]] as const) {
      const lane = screen.getByRole("region", { name: title });
      expect(lane).toHaveTextContent(`Longest wait: ${longest} milliseconds`);
      const waits = [...lane.querySelectorAll("path")].map((p) => {
        const [from, to] = /^M([\d.]+) .*H([\d.]+)$/.exec(p.getAttribute("d")!)!.slice(1).map(Number);
        return to - from;
      });
      // No line may claim a longer wait than the one that was measured
      expect(Math.max(...waits)).toBeLessThanOrEqual(longest);
      if (longest > 50) expect(Math.max(...waits)).toBeGreaterThan(longest - 5);
    }
  });
});

describe("order scrubber", () => {
  const slider = () => screen.getByRole("slider", { name: "Order" });

  it("finds the customer of whichever order is picked", () => {
    show(<OrderScrubber />);
    for (const index of [0, 30, 47]) {
      fireEvent.change(slider(), { target: { value: String(index) } });
      const { customers, orders } = SAMPLES[1];
      const [id, total] = orders[index];
      expect(screen.getByText(`Order ${index + 1}`)).toBeInTheDocument();
      expect(screen.getByText(`customer_id = ${id}`)).toBeInTheDocument();
      expect(slider()).toHaveAttribute("aria-valuetext", `Order ${index + 1}, total ${total.toFixed(2)}, customer ${customers[id - 1][0]}`);
    }
  });

  it("keeps its place when the seed changes", () => {
    show(<OrderScrubber />);
    fireEvent.change(slider(), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("radio", { name: "Seed 7" }));
    const { customers, orders } = SAMPLES[0];
    expect(slider()).toHaveValue("3");
    expect(screen.getByText(customers[orders[3][0] - 1][0])).toBeInTheDocument();
  });
});

it("flip card: only the side that shows can be used, and the SQL follows the database", () => {
  show(<FlipCard />);
  expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Turn it over" }));
  expect(screen.queryByRole("button", { name: "Turn it over" })).not.toBeInTheDocument();
  expect(screen.getByLabelText("SQL for the orders table")).toHaveTextContent('"id" SERIAL NOT NULL');
  fireEvent.click(screen.getByRole("radio", { name: "MySQL" }));
  expect(screen.getByLabelText("SQL for the orders table")).toHaveTextContent("`id` INT NOT NULL AUTO_INCREMENT");
  fireEvent.click(screen.getByRole("button", { name: "Back to the drawing" }));
  expect(screen.getByRole("button", { name: "Turn it over" })).toBeInTheDocument();
});

describe("job timeline", () => {
  it("says what happens at each point", () => {
    show(<JobTimeline />);
    const slider = screen.getByRole("slider", { name: "Position in the job" });
    fireEvent.change(slider, { target: { value: "30" } });
    expect(slider).toHaveAttribute("aria-valuetext", "30%. Filling orders from the rows in customers");
    expect(screen.getByText("66 of 200 rows")).toBeInTheDocument();
    fireEvent.change(slider, { target: { value: "100" } });
    expect(screen.getByRole("button", { name: "Play again" })).toBeInTheDocument();
  });

  it("plays, and stops when someone takes over", async () => {
    show(<JobTimeline />);
    fireEvent.change(screen.getByRole("slider"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    await waitFor(() => expect(Number(screen.getByRole<HTMLInputElement>("slider").value)).toBeGreaterThan(1));
    fireEvent.change(screen.getByRole("slider"), { target: { value: "50" } });
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(screen.getByRole("slider")).toHaveValue("50");
  });
});

it("languages: marks the text with its language and direction", () => {
  show(<Languages />);
  expect(screen.getByRole("list", { name: "Customers in Japanese" })).toHaveAttribute("dir", "ltr");
  fireEvent.click(screen.getByRole("button", { name: "Arabic" }));
  const list = screen.getByRole("list", { name: "Customers in Arabic" });
  expect(list).toHaveAttribute("lang", "ar");
  expect(list).toHaveAttribute("dir", "rtl");
  expect(screen.getByRole("button", { name: "Arabic" })).toHaveAttribute("aria-pressed", "true");
});

it("questions: one answer open at a time", () => {
  show(<Questions />);
  const first = screen.getByRole("button", { name: "What does it cost?" });
  const second = screen.getByRole("button", { name: /change tables I already have/ });
  const isOpen = () => [first, second].map((b) => b.getAttribute("aria-expanded"));
  // The first is open from the start, to show what a question holds
  expect(isOpen()).toEqual(["true", "false"]);
  fireEvent.click(second);
  expect(isOpen()).toEqual(["false", "true"]);
  expect(document.getElementById(second.getAttribute("aria-controls")!)).toHaveTextContent("compares your design with the database");
  fireEvent.click(second);
  expect(isOpen()).toEqual(["false", "false"]);
});

it("page opening: splits the heading into words, and still reads as one", () => {
  show(<PageOpening title={<>Let it suggest. <em>You decide.</em></>} action={null}>Words</PageOpening>);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Let it suggest. You decide.");
  expect(document.querySelectorAll("h1 em .mk-word")).toHaveLength(2);
  expect(screen.queryByRole("link")).toBeNull();
});

it("footer: links to the code and to how to help, and asks for no money", () => {
  show(<SiteFooter />);
  expect(screen.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/ahmedtahir2311/relatrix");
  expect(screen.getByRole("link", { name: "Contribute" })).toHaveAttribute("href", "https://github.com/ahmedtahir2311/relatrix/blob/main/CONTRIBUTING.md");
  expect(document.body).not.toHaveTextContent(/sponsor|version 1|license/i);
});
