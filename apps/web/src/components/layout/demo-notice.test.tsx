import { fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DEMO_STORAGE_KEY } from "@/lib/demo";
import { renderUi } from "@/test/render";
import { DemoNotice } from "./demo-notice";

afterEach(() => vi.unstubAllGlobals());

it("deletes the changes only after a yes", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign });
  localStorage.setItem(DEMO_STORAGE_KEY, "{}");
  renderUi(<DemoNotice />);
  expect(screen.getByRole("complementary", { name: "Demo" })).toHaveTextContent("Databases, AI, email and the Lab are simulated");

  fireEvent.click(screen.getByRole("button", { name: "Start over" }));
  await screen.findByRole("alertdialog");
  expect(localStorage.getItem(DEMO_STORAGE_KEY)).toBe("{}");
  fireEvent.click(screen.getAllByRole("button", { name: "Start over" }).at(-1)!);
  expect(localStorage.getItem(DEMO_STORAGE_KEY)).toBeNull();
  expect(assign).toHaveBeenCalledWith("/dashboard");
});
