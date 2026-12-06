/**
 * Ratchet: a test that builds a TopicProfileOrchestrator over a temp folder
 * must wait for the store's in-flight writes before deleting that folder.
 *
 * Why: the orchestrator starts some durable writes without awaiting them (a
 * failed kill or spawn bumps the breaker count in the background). Each one
 * lands a temp file in the store's folder. A teardown that deletes the folder
 * while one lands fails with ENOTEMPTY. That happened in
 * TopicProfileOrchestrator.test.ts (22 Nov, fixed in that file only by PR
 * #3862) and again in antigravity-parity-batch2.test.ts (6 Dec UTC), which was
 * written after the fix and never picked it up. The wait now lives in the
 * shared helper (trackStoreOperations + drainAndDispose); this scan keeps new
 * tests from missing it.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TopicProfileStore } from '../../src/core/TopicProfileStore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { drainAndDispose, trackStoreOperations } from '../helpers/topicProfileOrchestratorDeps.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TESTS = path.join(ROOT, 'tests');
const SELF = path.relative(ROOT, fileURLToPath(import.meta.url));

const BUILDS_ORCHESTRATOR = /new\s+TopicProfileOrchestrator\s*\(/;
const DELETES_FOLDER = /\b(?:safeRmSync|rmSync|rmdirSync)\s*\(|\bfs(?:\.promises)?\.rm\s*\(/;

// Files known to need the guard today. Listed so the scan cannot pass by
// silently matching nothing (a renamed constructor or moved folder).
const KNOWN = [
  'tests/unit/TopicProfileOrchestrator.test.ts',
  'tests/unit/antigravity-parity-batch2.test.ts',
  'tests/integration/sessions-spawn-topic-profile.test.ts',
  'tests/e2e/topic-profile-direct-spawn-lifecycle.test.ts',
];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(?:ts|tsx|mts|js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function guardedFiles(): string[] {
  return walk(TESTS)
    .map((f) => path.relative(ROOT, f).split(path.sep).join('/'))
    .filter((rel) => rel !== SELF)
    .filter((rel) => {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      return BUILDS_ORCHESTRATOR.test(src) && DELETES_FOLDER.test(src);
    })
    .sort();
}

describe('topic-profile temp-folder teardown ratchet', () => {
  it('finds every known orchestrator test that deletes a temp folder', () => {
    const found = guardedFiles();
    for (const rel of KNOWN) expect(found).toContain(rel);
  });

  it('every such test tracks store writes and drains them before deleting', () => {
    const missing: string[] = [];
    for (const rel of guardedFiles()) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      if (!/\btrackStoreOperations\s*\(/.test(src) || !/\bdrainAndDispose\s*\(/.test(src)) missing.push(rel);
    }
    expect(
      missing,
      'These tests build a TopicProfileOrchestrator and delete a temp folder without waiting for '
        + 'the store\'s background writes. Call trackStoreOperations(store) after creating the store '
        + 'and await drainAndDispose(orch, pending) before the delete '
        + '(tests/helpers/topicProfileOrchestratorDeps.ts).',
    ).toEqual([]);
  });

  it('drainAndDispose waits for a write nobody awaited', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tp-drain-'));
    try {
      const store = new TopicProfileStore({ stateFilePath: path.join(dir, 'topic-profiles.json') });
      const pending = trackStoreOperations(store);
      expect(trackStoreOperations(store)).toBe(pending);
      let disposed = 0;
      void store.mutate('7', { model: 'claude-opus-5-5', updatedBy: 'api-token' });
      expect(pending.size).toBe(1);
      await drainAndDispose({ dispose: () => { disposed++; } }, pending);
      expect(pending.size).toBe(0);
      expect(disposed).toBeGreaterThanOrEqual(1);
      expect(store.resolve('7')?.model).toBe('claude-opus-5-5');
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/topic-profile-temp-teardown-ratchet.test.ts' });
    }
  });
});
