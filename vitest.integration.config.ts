import { defineConfig } from 'vitest/config';

import { supertestRetryAlias } from './tests/setup/supertest-alias.js';

import { withTestRunnerBound } from './tests/setup/test-runner-bound.config-eval.js';

export default defineConfig(withTestRunnerBound('integration', {
  ...(process.env.VITEST_CACHE_DIR ? { cacheDir: process.env.VITEST_CACHE_DIR } : {}),
  // Inline (empty) PostCSS config: without it Vite searches parent directories for one and
  // aborts on the first unreadable package.json (EPERM). The feedback executor's sandbox
  // read-denies the agent home around its workspace, so every confined vitest run failed.
  css: { postcss: {} },
  // Test files that import Supertest get it with the suite-wide connect retry installed.
  resolve: { alias: [supertestRetryAlias] },
  test: {
    include: ['tests/integration/**/*.test.ts'],
    environment: 'node',
    // Includes the bounded Supertest connect-retry window used under aggregate
    // macOS loopback pressure. Individual long waits still declare their own cap.
    testTimeout: 120000,
    // Setup hooks start servers and sessions, as in the e2e lane, so they get the same limit instead of
    // vitest's 10 s default. A stuck hook still fails, and a hook with its own limit keeps it.
    hookTimeout: 60_000,
    // fix instar#1069: build dist before the run so the dist-backed cartographer
    // worker test resolves the real compiled worker (idempotent; skips if current).
    // The test-runner semaphore globalSetup is PREPENDED by withTestRunnerBound
    // so setup() acquires BEFORE the dist build and teardown() releases after
    // it (globalSetup teardown runs in reverse — spec §2.2).
    globalSetup: ['tests/setup/build-dist.globalSetup.ts', 'tests/setup/real-embedding-model.globalSetup.ts'],
    // Integration tests spawn shipped scripts and framework-shaped sessions;
    // strip ambient live-agent routing/auth variables before each file.
    setupFiles: ['./tests/vitest-setup.ts'],
    fileParallelism: false,
    // Keep the full integration lane in one worker process. With multiple
    // reusable workers, Node can recycle a just-closed ephemeral localhost
    // port while another worker still owns a pooled HTTP connection for that
    // origin. The next otherwise-hermetic route test can then receive the
    // previous fixture server's 401. The suite is already file-serial, so one
    // worker removes that cross-fixture socket identity race without reducing
    // file-level parallelism (there is none in this lane).
    minWorkers: 1,
    maxWorkers: 1,
  },
}));
