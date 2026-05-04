import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    env: { DEBUG: "testcontainers*" },
    passWithNoTests: true,
    silent: "passed-only",
    testTimeout: 240_000,
    hookTimeout: 240_000,
    retry: process.env.CI ? 3 : 0,
  },
});
