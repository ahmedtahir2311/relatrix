/** The public address, for canonical links, the sitemap and social cards. Netlify sets URL. */
export const SITE_URL = new URL(process.env.NEXT_PUBLIC_SITE_URL || process.env.URL || "http://localhost:3000");

export const REPO_URL = "https://github.com/ahmedtahir2311/relatrix";
export const CONTRIBUTING_URL = `${REPO_URL}/blob/main/CONTRIBUTING.md`;

/** Whether `npm install relatrix` works. Turn it on after the first publish: the pages and the app then say so. */
export const ON_NPM: boolean = false;

/** As people read it. The same as in package.json, which a test checks. */
export const VERSION = "1.0";
