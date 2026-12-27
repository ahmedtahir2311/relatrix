import type { Metadata } from "next";
import { connection } from "next/server";
import { Providers } from "./providers";

// Private pages: nothing here for a search engine
export const metadata: Metadata = { robots: { index: false } };

/** Everything that needs an account, or gives you one. Public pages don't load any of this. */
export default async function ProductLayout({ children }: { children: React.ReactNode }): Promise<React.ReactElement> {
  // Made for each request, because its scripts carry the nonce of src/proxy.ts
  await connection();
  return (
    <div data-app className="contents">
      <Providers>{children}</Providers>
    </div>
  );
}
