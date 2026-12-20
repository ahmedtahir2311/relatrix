import Link from "next/link";
import { Boxes } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound(): React.ReactElement {
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-background text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-md bg-gradient-to-br from-primary to-accent-2">
        <Boxes className="h-6 w-6 text-white" />
      </div>
      <div>
        <p className="font-mono text-5xl font-bold tracking-tight">404</p>
        <p className="mt-2 text-sm text-muted-foreground">
          That route doesn&apos;t exist in this schema.
        </p>
      </div>
      <Link href="/">
        <Button>Back to Dashboard</Button>
      </Link>
    </div>
  );
}
