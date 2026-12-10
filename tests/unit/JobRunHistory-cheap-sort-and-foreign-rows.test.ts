/**
 * JobRunHistory: the plain-comparison sort, the no-compaction option for the
 * `instar job` commands, and rows appended by another process.
 *
 * Harm guarded: (1) localeCompare over every ledger row held the server's main
 * thread on each history query; the replacement must give the same order.
 * (2) An `instar job` command rewrote the ledger under the running server,
 * losing rows the server appended meanwhile. (3) The server's own append hid a
 * handoff row the CLI had just appended, so the run's completion row was
 * written without the handoff and the next run started without it.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { JobRunHistory } from '../../src/scheduler/JobRunHistory.js';
import type { JobRun } from '../../src/scheduler/JobRunHistory.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function row(runId: string, startedAt: string, result: JobRun['result'] = 'success'): JobRun {
  return { runId, slug: 'job-a', sessionId: `s-${runId}`, trigger: 'scheduled', startedAt, result };
}

// Out of order, with two equal pairs and two values that differ only in milliseconds.
const STARTS: Array<[string, string]> = [
  ['r1', '2026-03-05T10:00:00.000Z'],
  ['r2', '2026-01-01T00:00:00.000Z'],
  ['r3', '2026-03-05T10:00:00.000Z'],
  ['r4', '2026-12-31T23:59:59.999Z'],
  ['r5', '2026-03-05T10:00:00.001Z'],
  ['r6', '2025-11-09T08:07:06.005Z'],
  ['r7', '2026-01-01T00:00:00.000Z'],
  ['r8', '2026-10-02T03:04:05.678Z'],
];

describe('JobRunHistory cheap sort and rows from another process', () => {
  let stateDir: string;
  let file: string;

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'job-history-sort-'));
    fs.mkdirSync(path.join(stateDir, 'ledger'), { recursive: true });
    file = path.join(stateDir, 'ledger', 'job-runs.jsonl');
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/JobRunHistory-cheap-sort-and-foreign-rows.test.ts:cleanup' });
  });

  it('query returns the order the localeCompare comparator gave', () => {
    const rows = STARTS.map(([id, at]) => row(id, at));
    fs.writeFileSync(file, rows.map(r => JSON.stringify(r)).join('\n') + '\n');
    const expected = [...rows].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).map(r => r.runId);

    const history = new JobRunHistory(stateDir);

    expect(history.query({ limit: 100 }).runs.map(r => r.runId)).toEqual(expected);
  });

  it('a start-up rewrite writes the order the localeCompare comparator gave', () => {
    const pending = STARTS.map(([id, at]) => row(id, at, 'pending'));
    const done = STARTS.map(([id, at]) => row(id, at));
    fs.writeFileSync(file, [...pending, ...done].map(r => JSON.stringify(r)).join('\n') + '\n'); // half duplicates
    const expected = [...done].sort((a, b) => a.startedAt.localeCompare(b.startedAt)).map(r => r.runId);

    new JobRunHistory(stateDir);

    const written = fs.readFileSync(file, 'utf-8').trim().split('\n').map(l => (JSON.parse(l) as JobRun).runId);
    expect(written).toEqual(expected);
  });

  it('skipCompaction leaves the file bytes alone and still answers de-duplicated', () => {
    const lines = [row('r1', STARTS[0][1], 'pending'), row('r2', STARTS[1][1], 'pending'), row('r1', STARTS[0][1]), row('r2', STARTS[1][1])];
    fs.writeFileSync(file, lines.map(r => JSON.stringify(r)).join('\n') + '\n'); // half duplicates: a normal start rewrites
    const before = fs.readFileSync(file);

    const history = new JobRunHistory(stateDir, { skipCompaction: true });

    expect(history.query({ limit: 100 }).total).toBe(2);
    expect(history.query({ result: 'pending' }).total).toBe(0);
    expect(fs.readFileSync(file).equals(before)).toBe(true);
  });

  it('a handoff row appended by another process survives the server appending before it reads', () => {
    const server = new JobRunHistory(stateDir);
    const runId = server.recordStart({ slug: 'job-a', sessionId: 's1', trigger: 'scheduled' });
    expect(server.query({ limit: 100 }).total).toBe(1); // the server now holds the file in memory

    const cli = new JobRunHistory(stateDir, { skipCompaction: true });
    cli.recordHandoff(runId, 'notes from the CLI');

    // The server's next ledger call is an append, not a read.
    server.recordStart({ slug: 'job-b', sessionId: 's2', trigger: 'scheduled' });
    server.recordCompletion({ runId, result: 'success' });

    expect(server.getLastHandoff('job-a')?.handoffNotes).toBe('notes from the CLI');
    expect(server.query({ limit: 100 }).total).toBe(2); // both runs are in the server's memory
    const fresh = new JobRunHistory(stateDir, { skipCompaction: true });
    expect(fresh.getLastHandoff('job-a')?.handoffNotes).toBe('notes from the CLI');
  });

  it('keeps its own row when another instance rewrote the file smaller by less than that row', () => {
    const server = new JobRunHistory(stateDir);
    const r1 = server.recordStart({ slug: 'job-a', sessionId: 's1', trigger: 'scheduled' });
    server.recordCompletion({ runId: r1, result: 'success' });
    expect(server.query({ limit: 100 }).total).toBe(1); // the server holds both lines in memory

    new JobRunHistory(stateDir); // start-up rewrite: drops the pending line

    const r2 = server.recordStart({ slug: 'job-b-with-a-longer-name', sessionId: 's2', trigger: 'scheduled' });
    expect(server.findRun(r2)?.result).toBe('pending');
    server.recordCompletion({ runId: r2, result: 'success' });
    expect(new JobRunHistory(stateDir, { skipCompaction: true }).findRun(r2)?.result).toBe('success');
  });
});
