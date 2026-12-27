/**
 * JobRunHistory keeps its de-duplicated view between reads.
 *
 * Harm guarded: every query/stats/getLastHandoff call rebuilt a Map over every
 * ledger row (118k rows on the lead machine) on the server's main thread. The
 * view is now rebuilt only when the rows changed; these tests pin both halves:
 * no rebuild without a write, and no stale answer after one.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { JobRunHistory } from '../../src/scheduler/JobRunHistory.js';
import type { JobRun } from '../../src/scheduler/JobRunHistory.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

/** The private view, read through a cast so nothing new is exposed for the test. */
function dedupedView(history: JobRunHistory): JobRun[] {
  return (history as unknown as { getDeduplicatedRuns(): JobRun[] }).getDeduplicatedRuns();
}

describe('JobRunHistory de-duplicated view is built once per change', () => {
  let stateDir: string;

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'job-history-dedupe-'));
    fs.mkdirSync(path.join(stateDir, 'ledger'), { recursive: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/JobRunHistory-dedupe-once.test.ts:cleanup' });
  });

  it('reuses the view when nothing was written, and readers do not reorder it', () => {
    const history = new JobRunHistory(stateDir);
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const runId = history.recordStart({ slug: i % 2 === 0 ? 'a' : 'b', sessionId: `s${i}`, trigger: 'scheduled' });
      history.recordCompletion({ runId, result: 'success' });
      ids.push(runId);
    }

    const first = dedupedView(history);
    expect(first.map(r => r.runId)).toEqual(ids);

    // query() sorts newest-first; that must happen on its own copy.
    const q1 = history.query({ limit: 100 });
    const s1 = history.stats('a');
    history.allStats();
    history.getLastHandoff('a');

    const second = dedupedView(history);
    expect(second).toBe(first);
    expect(second.map(r => r.runId)).toEqual(ids);
    expect(history.query({ limit: 100 })).toEqual(q1);
    expect(history.stats('a')).toEqual(s1);
  });

  it('reads the ledger once for the figures of all jobs, and gives each job what stats() gives', () => {
    const rows: JobRun[] = [];
    for (let i = 0; i < 24; i++) {
      rows.push({
        runId: `r${i}`, slug: ['a', 'b', 'c'][i % 3], sessionId: `s${i}`, trigger: 'scheduled',
        startedAt: new Date(Date.now() - (i + 0.5) * 3_600_000).toISOString(),
        durationSeconds: 10 + i, result: i % 5 === 0 ? 'failure' : i % 7 === 0 ? 'skipped' : 'success',
      });
    }
    fs.writeFileSync(path.join(stateDir, 'ledger', 'job-runs.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
    const history = new JobRunHistory(stateDir);
    // All rows, and only the newest ones: job order is by last run, newest first.
    const expected = [undefined, 10].map(since => ['a', 'b', 'c'].map(slug => history.stats(slug, since)));

    // Every reader gets its rows here, whichever way it asks: one call per job would show as three.
    const read = vi.spyOn(history as unknown as { getDeduplicatedRuns(): JobRun[] }, 'getDeduplicatedRuns');
    expect(history.allStats()).toEqual(expected[0]);
    expect(read).toHaveBeenCalledTimes(1);
    expect(history.allStats(10)).toEqual(expected[1]);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('shows a run completed between two reads', () => {
    const history = new JobRunHistory(stateDir);
    const runId = history.recordStart({ slug: 'a', sessionId: 's1', trigger: 'scheduled' });

    const before = dedupedView(history);
    expect(history.query({ slug: 'a' }).runs.map(r => r.result)).toEqual(['pending']);
    expect(history.stats('a').totalRuns).toBe(0);

    history.recordCompletion({ runId, result: 'success' });

    expect(dedupedView(history)).not.toBe(before);
    const after = history.query({ slug: 'a' });
    expect(after.total).toBe(1);
    expect(after.runs[0].runId).toBe(runId);
    expect(after.runs[0].result).toBe('success');
    expect(history.stats('a').totalRuns).toBe(1);
    expect(history.stats('a').successes).toBe(1);
  });

  it('shows a run recorded between two reads', () => {
    const history = new JobRunHistory(stateDir);
    history.recordStart({ slug: 'a', sessionId: 's1', trigger: 'scheduled' });
    expect(history.query({ limit: 100 }).total).toBe(1);

    const added = history.recordStart({ slug: 'b', sessionId: 's2', trigger: 'scheduled' });

    const runs = history.query({ limit: 100 }).runs;
    expect(runs).toHaveLength(2);
    expect(runs.some(r => r.runId === added)).toBe(true);
  });

  it('shows a row appended to the file by another writer', () => {
    const history = new JobRunHistory(stateDir);
    history.recordStart({ slug: 'a', sessionId: 's1', trigger: 'scheduled' });
    expect(history.query({ limit: 100 }).total).toBe(1);

    const outside: JobRun = {
      runId: 'outside-1',
      slug: 'outside',
      sessionId: 's9',
      trigger: 'manual',
      startedAt: new Date().toISOString(),
      result: 'success',
    };
    fs.appendFileSync(path.join(stateDir, 'ledger', 'job-runs.jsonl'), JSON.stringify(outside) + '\n');

    expect(history.query({ slug: 'outside' }).total).toBe(1);
  });

  it('getLastHandoff returns the later of two same-slug runs started in the same millisecond', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const history = new JobRunHistory(stateDir);

    const r1 = history.recordStart({ slug: 'tracker', sessionId: 's1', trigger: 'scheduled' });
    const r2 = history.recordStart({ slug: 'tracker', sessionId: 's2', trigger: 'scheduled' });
    expect(history.findRun(r1)!.startedAt).toBe(history.findRun(r2)!.startedAt);
    history.recordCompletion({ runId: r1, result: 'success' });
    history.recordCompletion({ runId: r2, result: 'success' });
    // Written in the opposite order: the answer follows first appearance of the run, not last write.
    history.recordHandoff(r2, 'From the second run');
    history.recordHandoff(r1, 'From the first run');

    // A sorting reader in between must not change the answer.
    history.query({ slug: 'tracker' });

    const handoff = history.getLastHandoff('tracker');
    expect(handoff!.fromRunId).toBe(r2);
    expect(handoff!.handoffNotes).toBe('From the second run');
  });
});
