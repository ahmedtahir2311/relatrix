import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { SiteLink } from "./site-link";

export function PillLink({ href, children, size = "lg", className }: {
  href: string;
  children: React.ReactNode;
  size?: "sm" | "lg";
  className?: string;
}): React.ReactElement {
  return (
    <SiteLink
      href={href}
      className={cn(
        "mk-pill inline-flex shrink-0 items-center gap-2 rounded-full bg-primary-strong font-medium whitespace-nowrap text-white",
        size === "lg" ? "h-13 px-7 text-base" : "h-10 px-4.5 text-sm",
        className,
      )}
    >
      {children}
      <ArrowRight className={cn("mk-pill-arrow size-4", size === "sm" && "max-[400px]:hidden")} aria-hidden="true" />
    </SiteLink>
  );
}
