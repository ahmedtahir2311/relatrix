import type { Metadata } from "next";

export const metadata: Metadata = { title: "Forgot password" };

export default function Layout({ children }: { children: React.ReactNode }): React.ReactNode {
  return children;
}
