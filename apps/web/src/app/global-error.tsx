"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/error-tracking";

// Replaces the whole document when the root layout itself fails, so it can't
// count on the app's stylesheet or fonts
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }): React.ReactElement {
  useEffect(() => reportError(error), [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0, minHeight: "100dvh", display: "grid", placeContent: "center", justifyItems: "center", gap: 20,
          padding: 24, textAlign: "center", background: "#0b0d12", color: "#e6e8ee", fontFamily: "system-ui, sans-serif",
        }}
      >
        <title>Something went wrong · Relatrix</title>
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>Something went wrong</h1>
          <p style={{ margin: "8px 0 0", fontSize: 14, color: "#8a91a3" }}>The page couldn’t load. Your saved work isn’t affected.</p>
        </div>
        <button
          type="button"
          onClick={() => retry()}
          style={{ padding: "10px 18px", border: 0, borderRadius: 8, background: "#5b5ee6", color: "#fff", font: "inherit", fontSize: 14, cursor: "pointer" }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
