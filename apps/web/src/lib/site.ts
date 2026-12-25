/** The public address, for canonical links, the sitemap and social cards. Netlify sets URL. */
export const SITE_URL = new URL(process.env.NEXT_PUBLIC_SITE_URL || process.env.URL || "http://localhost:3000");
