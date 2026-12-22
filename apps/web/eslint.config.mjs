import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// ── Feature boundaries ───────────────────────────────────────────────────────
// - From outside src/features/<name>, import only its index.ts.
// - App-wide code (ui, charts, hooks, lib, stores) never imports a feature.
// Zones are built from the folders, so a new feature is covered automatically.
const root = path.dirname(fileURLToPath(import.meta.url));
const features = fs
  .readdirSync(path.join(root, "src/features"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);
const outsideFeatures = ["./src/app", "./src/components", "./src/hooks", "./src/lib", "./src/stores", "./src/mocks"];
const appWide = ["./src/components/ui", "./src/components/charts", "./src/hooks", "./src/lib", "./src/stores"];

const boundaryZones = [
  {
    target: appWide,
    from: "./src/features",
    message: "App-wide code must not depend on a feature. Move the code into the feature, or pass it in.",
  },
  ...features.map((name) => ({
    target: [...outsideFeatures, ...features.filter((f) => f !== name).map((f) => `./src/features/${f}`)],
    from: `./src/features/${name}`,
    except: ["./index.ts"],
    message: `Import from "@/features/${name}", not its internals. To share something, export it from features/${name}/index.ts.`,
  })),
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/*.test.{ts,tsx}"],
    rules: {
      "import/no-restricted-paths": ["error", { zones: boundaryZones }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
