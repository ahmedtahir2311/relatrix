import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Pages behind sign-in carry a noindex tag instead (app/(product)/layout.tsx):
// a crawler has to be let in to read it
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: new URL("/sitemap.xml", SITE_URL).href };
}
