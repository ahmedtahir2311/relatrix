import type { Metadata } from "next";
import { Providers } from "./providers";

// Private pages: nothing here for a search engine
export const metadata: Metadata = { robots: { index: false } };

/** Everything that needs an account, or gives you one. Public pages don't load any of this. */
export default function ProductLayout({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <div data-app className="contents">
      <Providers>{children}</Providers>
    </div>
  );
}
