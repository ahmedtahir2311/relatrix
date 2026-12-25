import { act, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { job, shop } from "@/test/fixtures";
import { click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, startServer } from "@/test/server";
import { useGenerationStore } from "../stores/generation.store";
import type { GenerationEvent } from "../types";
import { GenerationProgressView } from "./generation-progress-view";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const saveBlob = vi.hoisted(() => vi.fn());
vi.mock("@/lib/save-blob", () => ({ saveBlob }));

const server = startServer();
const send = (...events: object[]) =>
  act(() => events.forEach((e) => useGenerationStore.getState().applyEvent({ jobId: "j1", ...e } as GenerationEvent)));
const started = { type: "job.started", totalRows: 10, insertOrder: ["users"], perTable: { users: { tableName: "users", total: 10 } }, startedAt: 1 };

function open(jobId: string | null = "j1", schemaId: string | null = null) {
  server.use(
    http.get("/api/generation/jobs/j1", () => ok({ ...job() })),
    http.get("/api/schemas/s", () => ok({ ...shop() })),
  );
  renderUi(<GenerationProgressView schemaId={schemaId} jobId={jobId} backHref="/generations" backLabel="Generations" emptyStateHint="here" emptyStateCtaLabel="Go" />);
}

beforeEach(() => {
  vi.clearAllMocks();
  useGenerationStore.getState().reset();
});

describe("generation progress", () => {
  it("finds the schema from the job and follows it", async () => {
    open();
    expect(await screen.findByRole("heading", { name: "shop" })).toBeInTheDocument();
    expect(useGenerationStore.getState().jobId).toBe("j1");
    send(started, {
      type: "progress", tableId: "users", tableName: "users", rowsInTable: 5, totalInTable: 10, rowsOverall: 5, totalOverall: 10,
      rowsPerSecond: 50, elapsedMs: 100, estimatedRemainingMs: 0,
    });
    expect(screen.getByText("Working on users")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Overall progress" })).toHaveAttribute("aria-valuenow", "50");
    expect(screen.getByRole("progressbar", { name: "users progress" })).toHaveAttribute("aria-valuenow", "50");
  });

  it("says so without a job", () => {
    open(null);
    expect(screen.getByText("No active job")).toBeInTheDocument();
  });

  it("downloads the finished file, and reports a failure", async () => {
    server.use(http.get("/api/generation/jobs/j1/export", () => new HttpResponse("x"), { once: true }));
    open();
    send(started, { type: "job.completed", totalRows: 10, durationMs: 1, at: 1, exportInfo: { format: "SQL", fileName: "shop.sql", fileSizeBytes: 2048, downloadUrl: "/x" } });
    expect(screen.getByText("2.0 KB")).toBeInTheDocument();
    click("Download");
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.anything(), "shop.sql"));
    server.use(http.get("/api/generation/jobs/j1/export", () => fail(404, "NOT_FOUND", "gone")));
    click("Download");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Download failed", expect.anything()));
  });

  it("shows why a job failed and how to start another", async () => {
    open("j1", "s");
    send({ type: "job.failed", error: { code: "SEED_FAILED", message: "duplicate key" }, at: 1 });
    expect(screen.getByText("duplicate key")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /new run/i })).toHaveAttribute("href", "/schemas/s?panel=generate");
  });

  it("cancels only a running job", async () => {
    let cancelled = 0;
    server.use(http.delete("/api/generation/jobs/j1", () => { cancelled++; return fail(409, "CONFLICT", "Too late"); }));
    open();
    expect(screen.queryByRole("button", { name: "Cancel job" })).not.toBeInTheDocument();
    send(started);
    click("Cancel job");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn’t cancel the job", { description: "Too late" }));
    expect(cancelled).toBe(1);
  });
});
