import { Newsreader } from "next/font/google";
import { MotionProvider, SiteFooter, SiteHeader } from "@/features/marketing";

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

export default function MarketingLayout({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <div className={`marketing ${newsreader.variable}`}>
      {/* Content that fades in on scroll starts hidden; without JavaScript, show it */}
      <noscript>
        <style>{"[data-reveal],[data-threads],[data-thread],[data-parallax]{opacity:1!important;transform:none!important;clip-path:none!important}.mk-answer{grid-template-rows:1fr!important;opacity:1!important;visibility:visible!important}"}</style>
      </noscript>
      <a
        href="#content"
        className="fixed top-3 left-3 z-[60] -translate-y-20 rounded-full bg-primary-strong px-5 py-2.5 text-sm font-medium text-white focus-visible:translate-y-0"
      >
        Skip to content
      </a>
      <MotionProvider>
        <SiteHeader />
        <main id="content" tabIndex={-1} className="outline-none">{children}</main>
        <SiteFooter />
      </MotionProvider>
    </div>
  );
}
