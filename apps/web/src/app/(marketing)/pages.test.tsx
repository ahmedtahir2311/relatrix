import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "../robots";
import sitemap from "../sitemap";
import HomePage, { metadata as home } from "./page";
import MarketingLayout from "./layout";
import DatabaseChangesPage, { metadata as databaseChanges } from "./database-changes/page";
import ExamplesPage, { metadata as examples } from "./examples/page";
import FindProblemsPage, { metadata as findProblems } from "./find-problems/page";
import SchemaDesignerPage, { metadata as schemaDesigner } from "./schema-designer/page";
import CodingAssistantsPage, { metadata as codingAssistants } from "./coding-assistants/page";
import FeaturesPage, { metadata as features } from "./features/page";
import ImportExportPage, { metadata as importExport } from "./import-export/page";
import SelfHostingPage, { metadata as selfHosting } from "./self-hosting/page";
import PrivacyPage, { metadata as privacy } from "./privacy/page";
import SecurityPage, { metadata as security } from "./security/page";
import NpmPackagePage, { metadata as npmPackage } from "./npm-package/page";
import TeamsPage, { metadata as teams } from "./teams/page";
import TestDataPage, { metadata as testData } from "./test-data/page";

vi.mock("next/font/google", () => ({ Newsreader: () => ({ variable: "font-newsreader" }) }));

const PAGES = [
  { path: "/", Page: HomePage, metadata: home },
  { path: "/features", Page: FeaturesPage, metadata: features },
  { path: "/schema-designer", Page: SchemaDesignerPage, metadata: schemaDesigner },
  { path: "/import-export", Page: ImportExportPage, metadata: importExport },
  { path: "/test-data", Page: TestDataPage, metadata: testData },
  { path: "/database-changes", Page: DatabaseChangesPage, metadata: databaseChanges },
  { path: "/find-problems", Page: FindProblemsPage, metadata: findProblems },
  { path: "/coding-assistants", Page: CodingAssistantsPage, metadata: codingAssistants },
  { path: "/examples", Page: ExamplesPage, metadata: examples },
  { path: "/teams", Page: TeamsPage, metadata: teams },
  { path: "/npm-package", Page: NpmPackagePage, metadata: npmPackage },
  { path: "/self-hosting", Page: SelfHostingPage, metadata: selfHosting },
  { path: "/security", Page: SecurityPage, metadata: security },
  { path: "/privacy", Page: PrivacyPage, metadata: privacy },
];

/** Every address the app serves, from its folders: route groups in brackets don't count. */
function routes(dir = path.resolve(__dirname, ".."), prefix = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "page.tsx") return [prefix || "/"];
    if (!e.isDirectory() || e.name.startsWith("_")) return [];
    return routes(path.join(dir, e.name), e.name.startsWith("(") ? prefix : `${prefix}/${e.name}`);
  });
}

describe("public pages", () => {
  it.each(PAGES)("$path: one main heading, its own address and working links", ({ path: url, Page, metadata }) => {
    render(<MarketingLayout><Page /></MarketingLayout>);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(metadata.alternates?.canonical).toBe(url);
    expect(metadata.title && metadata.description).toBeTruthy();

    const known = routes();
    for (const link of document.querySelectorAll("a")) {
      const [target, anchor] = link.getAttribute("href")!.split("#");
      if (target.startsWith("https://github.com/")) {
        // A file of the repository has to be in it
        const file = target.split("/blob/main/")[1];
        if (file) expect(existsSync(path.resolve(__dirname, "../../../../..", file)), file).toBe(true);
        continue;
      }
      if (target) expect(known).toContain(target);
      // The home page is the only one with sections to jump to
      if (anchor && (url === "/" || !target)) expect(document.getElementById(anchor)).not.toBeNull();
    }
    for (const img of document.querySelectorAll("img")) {
      const src = new URL(img.src);
      const file = src.searchParams.get("url") ?? src.pathname;
      expect(existsSync(path.resolve(__dirname, "../../../public", `.${file}`))).toBe(true);
      expect(img).toHaveAttribute("alt");
    }
  });

  it("are all in the footer or the header, so that nobody has to guess an address", () => {
    render(<MarketingLayout><p /></MarketingLayout>);
    const linked = [...document.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    for (const { path: url } of PAGES) expect(linked).toContain(url);
  });

  it("say things only once: no two share a title or a description", () => {
    for (const field of ["title", "description"] as const) {
      expect(new Set(PAGES.map((p) => JSON.stringify(p.metadata[field]))).size).toBe(PAGES.length);
    }
  });

  it("are in the sitemap, and nothing private is", () => {
    expect(sitemap().map((e) => new URL(e.url).pathname)).toEqual(PAGES.map((p) => p.path));
    expect(robots().sitemap).toMatch(/\/sitemap\.xml$/);
  });
});

describe("privacy policy", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

  it("says that an issue is public, when nobody gave an address to write to", () => {
    render(<PrivacyPage />);
    expect(screen.getByRole("link", { name: "an issue on GitHub" })).toBeInTheDocument();
    expect(document.body).toHaveTextContent("leave out anything private");
    expect(document.body).not.toHaveTextContent("This site is the demo");
  });

  it("names who runs the site and how to reach them, and says so on the demo", async () => {
    vi.stubEnv("NEXT_PUBLIC_OPERATOR_NAME", "Example Ltd");
    vi.stubEnv("NEXT_PUBLIC_CONTACT_EMAIL", "privacy@example.com");
    vi.stubEnv("NEXT_PUBLIC_ENABLE_MOCKS", "true");
    vi.resetModules();
    const { default: Page } = await import("./privacy/page");
    render(<Page />);
    expect(document.body).toHaveTextContent("“we” is Example Ltd.");
    expect(screen.getByRole("link", { name: "privacy@example.com" })).toHaveAttribute("href", "mailto:privacy@example.com");
    expect(screen.getByRole("heading", { name: "This site is the demo" })).toBeInTheDocument();
  });
});
