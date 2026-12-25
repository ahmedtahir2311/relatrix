import type { Metadata } from "next";

export const metadata: Metadata = { title: "SQL editor" };

export default function Layout({ children }: { children: React.ReactNode }): React.ReactNode {
  return children;
}
