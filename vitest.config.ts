import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@/": fileURLToPath(new URL("./apps/web/src/", import.meta.url)),
      "@packs/": fileURLToPath(new URL("./packs/", import.meta.url)),
    },
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "db/test/**/*.test.ts", "apps/*/test/**/*.test.ts", "scripts/test/**/*.test.ts"],
    fileParallelism: false,
  },
});
