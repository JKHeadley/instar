import { defineConfig } from 'vitest/config';
import { BaseSequencer, type WorkspaceSpec } from 'vitest/node';

import { supertestRetryAlias } from './tests/setup/supertest-alias.js';

import { resolveUnitLaneWorkers } from './tests/setup/lane-workers.js';
import { startFirst } from './tests/setup/slowest-first.js';
import { withTestRunnerBound } from './tests/setup/test-runner-bound.config-eval.js';

const unitWorkers = resolveUnitLaneWorkers();

class StartFirstSequencer extends BaseSequencer {
  async sort(specs: WorkspaceSpec[]) { const list = startFirst(await super.sort(specs)); if (process.env.TRIAL_ORDER === 'reversed') list.reverse();
    const leak = list.filter((s) => s.moduleId.includes('leaves-behind')); const rest = list.filter((s) => !leak.includes(s)); rest.splice(20, 0, ...leak); return rest; }
}

export default defineConfig(withTestRunnerBound('unit', {
  ...(process.env.VITEST_CACHE_DIR ? { cacheDir: process.env.VITEST_CACHE_DIR } : {}),
  // Inline (empty) PostCSS config: without it Vite searches parent directories for one and
  // aborts on the first unreadable package.json (EPERM). The feedback executor's sandbox
  // read-denies the agent home around its workspace, so every confined vitest run failed.
  css: { postcss: {} },
  // threadline-core is a workspace package that threadline-mcp imports by its published name.
  // Tests resolve it to the live source so cross-implementation tests need no install or build
  // (spec threadline-standalone-pairing).
  resolve: { alias: [{ find: '@sagemindai/threadline-core', replacement: new URL('./packages/threadline-core/src/index.ts', import.meta.url).pathname }, supertestRetryAlias] },
  test: {
    // The unit lane only. Integration and e2e have their own configs and lanes
    // (`npm run test:all` runs all three, one after another); including them here
    // ran every integration and e2e file twice under `test:all`.
    include: [
      'tests/unit/**/*.test.ts',
      // Real-world-state fixture tier (lever B from the 2026-05-29 pipeline
      // post-mortem). 'pr'-tier scenarios run every CI shard; 'nightly'-tier
      // is gated on INSTAR_REAL_WORLD_BIG=1 env (see _framework.ts).
      'tests/real-world-state/**/*.test.ts',
    ],
    // Several unit files exercise production-path blocks that need dist and the
    // gitignored packed asset. A per-file bootstrap is invisible to the next file
    // that needs it, so the build runs once here, before any worker starts.
    // nativeModuleHealth is LAST in setup order, so its teardown runs FIRST —
    // teardowns run in reverse, and the banner belongs closest to the summary.
    globalSetup: ['tests/setup/build-dist.globalSetup.ts', 'tests/setup/real-embedding-model.globalSetup.ts', 'tests/setup/nativeModuleHealth.globalSetup.ts'],
    setupFiles: ['./tests/vitest-setup.ts', './tests/setup/shared-process-guard.ts'],
    environment: 'node',
    // Includes the bounded Supertest connect-retry window used under macOS
    // loopback pressure. Tests with genuinely longer waits declare their own cap.
    testTimeout: 120000,
    // Unit files run in parallel (spec local-verify-merge-authority §1).
    // INSTAR_TEST_WORKERS overrides the count; the host test-runner bound may
    // still clamp a nested or targeted run.
    fileParallelism: true,
    minWorkers: 1,
    maxWorkers: unitWorkers,
    sequence: { sequencer: StartFirstSequencer },
  },
}));
