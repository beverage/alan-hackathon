import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

const config: NextConfig = {
  // Qovery runs it as a container: the Dockerfile copies .next/standalone and starts apps/web/server.js
  output: "standalone",
  outputFileTracingRoot: repoRoot,
  turbopack: { root: repoRoot },
  transpilePackages: ["@base/shared", "@base/core", "@base/db"],
  env: {
    APP_COMMIT: process.env.APP_COMMIT ?? "local",
  },
};

export default config;
