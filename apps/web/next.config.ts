import path from "node:path";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/lib/content-security-policy";

const nextConfig: NextConfig = {
  // The Docker image needs only the traced files; `next start` needs a normal build
  ...(process.env.BUILD_STANDALONE === "true" && {
    output: "standalone",
    outputFileTracingRoot: path.join(__dirname, "../.."),
  }),
  reactCompiler: true,
  // For the public pages. src/proxy.ts replaces it with a stricter one in the app
  headers: async () => [{ source: "/:path*", headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy() }] }],
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  // Readable stack traces need source maps, which only a build with a token can upload
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  silent: !process.env.CI,
  telemetry: false,
});
