import { defineConfig } from "vitest/config";

/**
 * Root test projects. See docs/engineering/testing-workflow.md.
 *   features -> tests/features (acceptance specs, written first)
 *   e2e      -> tests/e2e      (real running system; run separately)
 * Unit tests live in each workspace and run with `npm run test:unit`.
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "features",
          include: ["tests/features/**/*.feature.test.ts"],
          // Feature tests start real API servers and processes, so they get the same allowance as the
          // E2E project. On a cold run, loading modules in every worker at once can alone take more than
          // Vitest's 5 s default (ledger TC12). Scenarios about speed assert their own times.
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
      {
        test: {
          name: "e2e",
          include: ["tests/e2e/**/*.e2e.test.ts"],
          testTimeout: 30_000,
          hookTimeout: 60_000,
          fileParallelism: false,
          // What appears is tested, not how fast: 1 s, the default, fails on a busy computer (ledger TC24).
          expect: { poll: { timeout: 10_000 } },
        },
      },
    ],
  },
});
