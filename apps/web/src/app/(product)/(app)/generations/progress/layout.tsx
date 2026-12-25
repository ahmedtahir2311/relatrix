import type { Metadata } from "next";

export const metadata: Metadata = { title: "Generation progress" };

export default function Layout({ children }: { children: React.ReactNode }): React.ReactNode {
  return children;
}
