import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/schema-designer", "/test-data", "/database-changes", "/find-problems", "/examples", "/teams", "/security"].map((path) => ({ url: new URL(path, SITE_URL).href }));
}
