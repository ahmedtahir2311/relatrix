import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Docker image needs only the traced files; `next start` needs a normal build
  ...(process.env.BUILD_STANDALONE === "true" && {
    output: "standalone",
    outputFileTracingRoot: path.join(__dirname, "../.."),
  }),
  reactCompiler: true,
};

export default nextConfig;
