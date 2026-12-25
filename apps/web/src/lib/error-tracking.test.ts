import * as Sentry from "@sentry/nextjs";
import type { ErrorEvent } from "@sentry/nextjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COLLECT_NOTHING, initErrorTracking, scrubBreadcrumb, scrubEvent } from "./error-tracking";

vi.mock("@sentry/nextjs", () => ({ init: vi.fn(), captureException: vi.fn() }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("error tracking", () => {
  it("stays off without a DSN", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    initErrorTracking();
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it("starts with nothing private collected", () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://k@o1.ingest.sentry.io/1");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_ENVIRONMENT", "preview");
    initErrorTracking();
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({ environment: "preview", dataCollection: COLLECT_NOTHING, beforeSend: scrubEvent, beforeBreadcrumb: scrubBreadcrumb }),
    );
  });

  it("removes the reset token, the user and the request's contents", () => {
    const event = scrubEvent({
      type: undefined,
      request: { url: "https://x.test/reset-password?token=s3cret", headers: { Referer: "s3cret" }, query_string: "s3cret" },
      user: { email: "s3cret" },
    });
    expect(JSON.stringify(event)).not.toContain("s3cret");
    expect((event as ErrorEvent).request?.url).toBe("https://x.test/reset-password");
  });

  it("keeps where the user went, without tokens, console output or typed text", () => {
    expect(scrubBreadcrumb({ category: "navigation", data: { from: "/reset-password?token=s3cret", to: "/sign-in" } })?.data)
      .toEqual({ from: "/reset-password", to: "/sign-in" });
    expect(scrubBreadcrumb({ category: "xhr", data: { method: "GET", url: "/api/x?q=s3cret", status_code: 500, body: "s3cret" } })?.data)
      .toEqual({ method: "GET", url: "/api/x", status_code: 500 });
    expect(scrubBreadcrumb({ category: "console", message: "s3cret" })).toBeNull();
    expect(scrubBreadcrumb({ category: "ui.input", message: "input[value=s3cret]" })).toBeNull();
  });
});
