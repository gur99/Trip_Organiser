import path from "node:path";

import { defineConfig } from "vitest/config";

// Integration tests run against the local Supabase stack (`npm run db:start`,
// then `npm run env:local`). They exercise real tokens, RLS, Storage and Realtime.
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
    hookTimeout: 30_000,
    fileParallelism: false,
  },
});
