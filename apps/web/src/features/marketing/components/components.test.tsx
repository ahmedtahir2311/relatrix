import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth.store";
import { session } from "@/test/fixtures";
import { SAMPLES } from "../lib/sample-data";
import { FlipCard } from "./flip-card";
import { JobTimeline } from "./job-timeline";
import { Languages } from "./languages";
import { MotionProvider } from "./motion-provider";
import { OrderScrubber } from "./order-scrubber";
import { Questions } from "./questions";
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

  it("opens a menu on phones that closes with Escape or a choice", async () => {
    show(<SiteHeader />);
    const open = () => fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    open();
    const menu = screen.getByRole("dialog", { name: "Menu" });
    expect(within(menu).getAllByRole("link").map((l) => l.textContent)).toEqual(["How it works", "Try it", "Security", "Sign in"]);
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    open();
    const link = screen.getByRole("link", { name: "Security" });
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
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
  const [first, second] = screen.getAllByRole("button");
  const isOpen = () => [first, second].map((b) => b.getAttribute("aria-expanded"));
  fireEvent.click(first);
  expect(isOpen()).toEqual(["true", "false"]);
  fireEvent.click(second);
  expect(isOpen()).toEqual(["false", "true"]);
  expect(document.getElementById(second.getAttribute("aria-controls")!)).toHaveTextContent("compares your design with the database");
  fireEvent.click(second);
  expect(isOpen()).toEqual(["false", "false"]);
});
