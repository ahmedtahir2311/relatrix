import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound(): React.ReactElement {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-background p-6 text-center">
      <Image src="/brand/relatrix-mark.svg" alt="" width={40} height={40} />
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-2 max-w-sm text-sm text-pretty text-muted-foreground">
          The link may be out of date, or the page may have been deleted.
        </p>
      </div>
      <Button asChild size="lg">
        <Link href="/">Go to the dashboard</Link>
      </Button>
    </main>
  );
}
