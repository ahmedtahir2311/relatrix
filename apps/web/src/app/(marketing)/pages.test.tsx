import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import robots from "../robots";
import sitemap from "../sitemap";
import HomePage, { metadata as home } from "./page";
import MarketingLayout from "./layout";
import DatabaseChangesPage, { metadata as databaseChanges } from "./database-changes/page";
import ExamplesPage, { metadata as examples } from "./examples/page";
import FindProblemsPage, { metadata as findProblems } from "./find-problems/page";
import SchemaDesignerPage, { metadata as schemaDesigner } from "./schema-designer/page";
import SecurityPage, { metadata as security } from "./security/page";
import TeamsPage, { metadata as teams } from "./teams/page";
import TestDataPage, { metadata as testData } from "./test-data/page";

vi.mock("next/font/google", () => ({ Newsreader: () => ({ variable: "font-newsreader" }) }));

const PAGES = [
  { path: "/", Page: HomePage, metadata: home },
  { path: "/schema-designer", Page: SchemaDesignerPage, metadata: schemaDesigner },
  { path: "/test-data", Page: TestDataPage, metadata: testData },
  { path: "/database-changes", Page: DatabaseChangesPage, metadata: databaseChanges },
  { path: "/find-problems", Page: FindProblemsPage, metadata: findProblems },
  { path: "/examples", Page: ExamplesPage, metadata: examples },
  { path: "/teams", Page: TeamsPage, metadata: teams },
  { path: "/security", Page: SecurityPage, metadata: security },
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

  it("are in the sitemap, and nothing private is", () => {
    expect(sitemap().map((e) => new URL(e.url).pathname)).toEqual(PAGES.map((p) => p.path));
    expect(robots().sitemap).toMatch(/\/sitemap\.xml$/);
  });
});
