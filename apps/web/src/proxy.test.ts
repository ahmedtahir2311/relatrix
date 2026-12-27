import { readdirSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contentSecurityPolicy } from "@/lib/content-security-policy";
import { config, proxy } from "./proxy";

const directive = (policy: string, name: string) => policy.split("; ").find((d) => d.startsWith(`${name} `))?.slice(name.length + 1);

afterEach(() => vi.unstubAllEnvs());

describe("the content security policy", () => {
  it("runs only scripts with the page's nonce in the app, and never inline ones", () => {
    expect(directive(contentSecurityPolicy("abc"), "script-src")).toBe("'self' 'nonce-abc' 'strict-dynamic'");
    expect(directive(contentSecurityPolicy(), "script-src")).toBe("'self' 'unsafe-inline'");
  });

  it("talks only to the API, its WebSocket and error tracking", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.com/api");
    vi.stubEnv("NEXT_PUBLIC_WS_URL", "https://api.example.com");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "https://key@o1.ingest.sentry.io/2");
    expect(directive(contentSecurityPolicy(), "connect-src")).toBe("'self' https://api.example.com https://o1.ingest.sentry.io wss://api.example.com");
  });

  it("allows eval in development only", () => {
    expect(contentSecurityPolicy("abc")).not.toContain("unsafe-eval");
    vi.stubEnv("NODE_ENV", "development");
    expect(contentSecurityPolicy("abc")).toContain("'unsafe-eval'");
  });
});

describe("proxy", () => {
  it("gives the page and the browser the same policy, and each request its own", () => {
    const policies = [1, 2].map(() => {
      const { headers } = proxy(new NextRequest("https://relatrix.example/dashboard"));
      expect(headers.get("x-middleware-request-content-security-policy")).toBe(headers.get("content-security-policy"));
      return headers.get("content-security-policy");
    });
    expect(policies[0]).toMatch(/'nonce-[\w+/=]{40,}'/);
    expect(policies[0]).not.toBe(policies[1]);
  });

  it("covers every page of the app, and no public one", () => {
    const pages = (...path: string[]) =>
      readdirSync(join(import.meta.dirname, "app", ...path), { withFileTypes: true })
        .filter((d) => d.isDirectory() && !/^[_(]/.test(d.name))
        .map((d) => d.name);
    const covered = /\(([^)]+)\)/.exec(config.matcher[0].source)![1].split("|");
    expect(covered.sort()).toEqual([...pages("(product)", "(app)"), ...pages("(product)", "(auth)")].sort());
    for (const page of pages("(marketing)")) expect(covered).not.toContain(page);
  });
});
