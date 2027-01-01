/** The public address, for canonical links, the sitemap and social cards. Netlify sets URL. */
export const SITE_URL = new URL(process.env.NEXT_PUBLIC_SITE_URL || process.env.URL || "http://localhost:3000");

export const REPO_URL = "https://github.com/ahmedtahir2311/relatrix";
export const CONTRIBUTING_URL = `${REPO_URL}/blob/main/CONTRIBUTING.md`;

/** Who runs this copy, for the privacy policy. Whoever hosts it sets both: see docs/guides/deploying.md. */
export const OPERATOR = process.env.NEXT_PUBLIC_OPERATOR_NAME || null;
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || null;

/** As people read it. The same as in package.json, which a test checks. */
export const VERSION = "1.0";
