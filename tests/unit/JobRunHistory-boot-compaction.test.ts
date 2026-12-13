/**
 * JobRunHistory start-up compaction: rewrite only when it pays, and atomically.
 *
 * Harm guarded: every server start re-sorted, re-serialised and rewrote the whole
 * ledger in place (75 MB, 1.2-2.0 s before listening) to drop under 1% of its
 * rows, and a start killed during that write left a truncated ledger.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { JobRunHistory } from '../../src/scheduler/JobRunHistory.js';
import type { JobRun } from '../../src/scheduler/JobRunHistory.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function row(i: number, result: JobRun['result']): JobRun {
  return {
    runId: `run-${i}`,
    slug: 'job-a',
    sessionId: `s${i}`,
    trigger: 'scheduled',
    startedAt: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString(),
    result,
  };
}

/** `duplicates` runs get a pending row first; every run then gets its success row. */
function ledgerLines(uniqueRuns: number, duplicates: number): string[] {
  const lines: string[] = [];
  for (let i = 0; i < duplicates; i++) lines.push(JSON.stringify(row(i, 'pending')));
  for (let i = 0; i < uniqueRuns; i++) lines.push(JSON.stringify(row(i, 'success')));
  return lines;
}

describe('JobRunHistory start-up compaction', () => {
  let stateDir: string;
  let ledgerDir: string;
  let file: string;

  beforeEach(() => {
    stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'job-history-boot-'));
    ledgerDir = path.join(stateDir, 'ledger');
    fs.mkdirSync(ledgerDir, { recursive: true });
    file = path.join(ledgerDir, 'job-runs.jsonl');
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/JobRunHistory-boot-compaction.test.ts:cleanup' });
  });

  it('leaves the file untouched when duplicates are a small share, and still answers de-duplicated', () => {
    fs.writeFileSync(file, ledgerLines(995, 5).join('\n') + '\n'); // 1,000 rows, 5 duplicates
    const before = fs.readFileSync(file);

    const history = new JobRunHistory(stateDir);

    expect(fs.readFileSync(file).equals(before)).toBe(true);
    expect(history.query({ limit: 100000 }).total).toBe(995);
    expect(history.query({ result: 'pending' }).total).toBe(0);
    expect(history.findRun('run-0')!.result).toBe('success');
  });

  it('rewrites a file past the threshold, de-duplicated, and leaves no temp file', () => {
    fs.writeFileSync(file, ledgerLines(80, 20).join('\n') + '\n'); // 100 rows, 20 duplicates

    const history = new JobRunHistory(stateDir);

    const rows = fs.readFileSync(file, 'utf-8').trim().split('\n').map(l => JSON.parse(l) as JobRun);
    expect(rows).toHaveLength(80);
    expect(rows.every(r => r.result === 'success')).toBe(true);
    expect(fs.readdirSync(ledgerDir)).toEqual(['job-runs.jsonl']);
    expect(history.query({ limit: 100000 }).total).toBe(80);
  });

  it('still rewrites when a line cannot be parsed, so the bad line does not stay in the file', () => {
    const lines = ledgerLines(100, 0);
    lines.splice(50, 0, '{"runId":"torn-1","slug":"job-x"');
    fs.writeFileSync(file, lines.join('\n') + '\n');

    const history = new JobRunHistory(stateDir);

    const rows = fs.readFileSync(file, 'utf-8').trim().split('\n').map(l => JSON.parse(l) as JobRun);
    expect(rows).toHaveLength(100);
    expect(history.query({ limit: 100000 }).total).toBe(100);
  });

  it('removes a temp file left by a killed start, and keeps a fresh one', () => {
    fs.writeFileSync(file, ledgerLines(10, 0).join('\n') + '\n');
    const stale = `${file}.tmp-11111`;
    const fresh = `${file}.tmp-22222`;
    fs.writeFileSync(stale, 'x');
    fs.writeFileSync(fresh, 'x');
    const old = new Date(Date.now() - 10 * 60_000);
    fs.utimesSync(stale, old, old);

    new JobRunHistory(stateDir);

    expect(fs.existsSync(stale)).toBe(false);
    expect(fs.existsSync(fresh)).toBe(true);
  });
});
