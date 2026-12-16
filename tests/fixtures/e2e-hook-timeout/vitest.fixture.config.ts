/**
 * Proof fixture for the e2e lane's hook limit. It reads hookTimeout and testTimeout from the text of the
 * REAL vitest.e2e.config.ts, so the run proves the shipped value, not a copy. (It does not import that
 * config: evaluating it runs the lane's test-runner bound logic a second time.) It runs only the three
 * files under ./tests, which no lane includes (the lanes take tests/{unit,integration,e2e}/** only).
 *
 * Expected, with the shipped 60 s limit:
 *   stuck-default   FAIL  "Hook timed out in 60000ms"   (a genuinely stuck setup still fails)
 *   stuck-explicit  FAIL  "Hook timed out in 2000ms"    (a hook's own shorter limit still wins)
 *   inner-deadline  FAIL  "drain not reached within 30000 ms; last seen: ..." (the hook's own
 *                         diagnostic is reached first, as feedback-triage's is meant to be)
 */
import fs from 'node:fs';
import { defineConfig } from 'vitest/config';

const laneText = fs.readFileSync(new URL('../../../vitest.e2e.config.ts', import.meta.url), 'utf-8');
const laneNumber = (key: string): number => {
  const m = laneText.match(new RegExp(`${key}:\\s*([\\d_]+)`));
  if (!m) throw new Error(`vitest.e2e.config.ts sets no ${key}`);
  return Number(m[1].replace(/_/g, ''));
};

export default defineConfig({
  test: {
    include: ['tests/fixtures/e2e-hook-timeout/tests/*.fixture.ts'],
    environment: 'node',
    hookTimeout: laneNumber('hookTimeout'),
    testTimeout: laneNumber('testTimeout'),
    fileParallelism: false,
  },
});
