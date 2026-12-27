import type { Metadata } from "next";

export const metadata: Metadata = { title: "Shared recipe" };

export default function Layout({ children }: { children: React.ReactNode }): React.ReactNode {
  return children;
}
