import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** The public pages. pages.test.tsx compares them with the folders. */
const PATHS = [
  "/", "/features", "/schema-designer", "/import-export", "/test-data", "/database-changes", "/find-problems",
  "/coding-assistants", "/examples", "/teams", "/npm-package", "/self-hosting", "/security", "/privacy",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.map((path) => ({ url: new URL(path, SITE_URL).href }));
}
