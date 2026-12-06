/**
 * The real embedding test model is prepared by a globalSetup that runs before
 * tests/vitest-setup.ts, at the path INSTAR_TEST_EMBEDDING_CACHE names. The workers
 * read the same variable. vitest-setup strips every INSTAR_* variable that is not
 * allowlisted, so this one must be on the list, or the two sides disagree and the
 * hybrid-search suite reports the model missing (5 Dec 2026, #4306 replay).
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { embeddingCacheRoot } from '../setup/real-embedding-cache.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('vitest-setup keeps the embedding cache location', () => {
  it('allowlists INSTAR_TEST_EMBEDDING_CACHE in the INSTAR_* strip', () => {
    const setup = fs.readFileSync(path.join(ROOT, 'tests', 'vitest-setup.ts'), 'utf-8');
    const start = setup.indexOf('const INSTAR_ENV_ALLOWLIST = new Set([');
    const end = setup.indexOf(']);', start);
    expect(start).toBeGreaterThan(-1);
    expect(setup.slice(start, end)).toContain("'INSTAR_TEST_EMBEDDING_CACHE'");
  });

  // Only discriminating when the parent set the variable (the Mini replay and the feedback
  // executor do); in plain CI it is skipped rather than passing trivially.
  it.skipIf(!process.env.INSTAR_TEST_EMBEDDING_CACHE)('the variable set by the parent survives into the worker', () => {
    expect(embeddingCacheRoot()).toBe(process.env.INSTAR_TEST_EMBEDDING_CACHE);
  });
});
