/**
 * The machine-load report's test-runner check, and the ledger tail read under status().
 *
 * - readLedgerTail reads backwards from the end of the file, so its cost follows the lines
 *   wanted, not the ledger's size (a live ledger reaches 5 MB before it rotates). Its result
 *   must equal the old whole-file read for every shape of file.
 * - suiteSaturated() answers exactly status().suite.saturated without reading the ledger.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  HostTestRunnerSemaphore,
  readLedgerTail,
  resolveTestRunnerPaths,
  type TestRunnerPaths,
} from '../../src/core/hostTestRunnerSemaphore.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const tmpDirs: string[] = [];
function freshPaths(): TestRunnerPaths {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'host-trs-tail-'));
  tmpDirs.push(dir);
  return resolveTestRunnerPaths({ INSTAR_HOST_TEST_BASE_DIR: dir });
}
afterEach(() => {
  vi.restoreAllMocks();
  while (tmpDirs.length) SafeFsExecutor.safeRmSync(tmpDirs.pop()!, { recursive: true, force: true, operation: 'tests/unit/host-test-runner-ledger-tail.test.ts' });
});

/** The pre-change implementation (whole-file read), kept here as the reference. */
function oldTail(file: string, maxLines: number): unknown[] {
  const raw = fs.readFileSync(file, 'utf-8');
  const out: unknown[] = [];
  for (const line of raw.split('\n').filter((l) => l.trim().length > 0).slice(-maxLines)) {
    try { const o = JSON.parse(line); if (o && typeof o === 'object' && typeof o.kind === 'string') out.push(o); } catch { /* torn */ }
  }
  return out;
}

const ev = (i: number, extra = '') => JSON.stringify({ v: 1, ts: new Date(1_700_000_000_000 + i).toISOString(), kind: 'acquire', pid: i, note: extra });

describe('readLedgerTail reads backwards and equals the whole-file read', () => {
  it('matches the old read on a multi-chunk file, including a multi-byte character on a 64 KiB boundary', () => {
    const paths = freshPaths();
    fs.mkdirSync(paths.baseDir, { recursive: true });
    // Pad so that some line's multi-byte character straddles the 64 KiB boundary.
    const lines: string[] = [];
    let bytes = 0;
    for (let i = 0; bytes < 300 * 1024; i++) {
      const l = ev(i, i % 7 === 0 ? 'héllo — ✓ 字'.repeat(1 + (i % 5)) : 'x'.repeat(i % 90));
      lines.push(l); bytes += Buffer.byteLength(l) + 1;
    }
    fs.writeFileSync(paths.ledger, lines.join('\n') + '\n');
    for (const n of [1, 50, 200, 5_000]) expect(readLedgerTail(paths, n)).toEqual(oldTail(paths.ledger, n));
  });

  it('every boundary position: a multi-byte character split at each byte offset of the chunk edge', () => {
    const paths = freshPaths();
    fs.mkdirSync(paths.baseDir, { recursive: true });
    for (let shift = 0; shift < 6; shift++) {
      const head = ev(0, 'a'.repeat(64 * 1024 - 60 + shift));
      const body = [head, ev(1, '✓✓✓字字'), ev(2, 'tail')].join('\n') + '\n';
      fs.writeFileSync(paths.ledger, body);
      expect(readLedgerTail(paths, 10)).toEqual(oldTail(paths.ledger, 10));
    }
  });

  it('handles no final newline, CRLF lines, blank lines and a torn last line like the old read', () => {
    const paths = freshPaths();
    fs.mkdirSync(paths.baseDir, { recursive: true });
    for (const body of [
      [ev(1), ev(2), ev(3)].join('\n'),
      [ev(1), ev(2), ev(3)].join('\r\n') + '\r\n',
      [ev(1), '', '   ', ev(2), '', ev(3), ''].join('\n'),
      [ev(1), ev(2), '{"v":1,"kind":"acq'].join('\n'),
      '',
    ]) {
      fs.writeFileSync(paths.ledger, body);
      expect(readLedgerTail(paths, 50)).toEqual(oldTail(paths.ledger, 50));
    }
  });

  it('reads only near the end of a large ledger, not the whole file', () => {
    const paths = freshPaths();
    fs.mkdirSync(paths.baseDir, { recursive: true });
    const lines = Array.from({ length: 40_000 }, (_, i) => ev(i, 'y'.repeat(80)));
    fs.writeFileSync(paths.ledger, lines.join('\n') + '\n'); // about 5 MB
    const readSpy = vi.spyOn(fs, 'readSync');
    const fullSpy = vi.spyOn(fs, 'readFileSync');
    const tail = readLedgerTail(paths, 50);
    expect(tail).toHaveLength(50);
    expect((tail.at(-1) as { pid: number }).pid).toBe(39_999);
    const bytesRead = readSpy.mock.calls.reduce((n, c) => n + Number(c[3] ?? 0), 0);
    expect(bytesRead).toBeLessThanOrEqual(64 * 1024);
    expect(fullSpy.mock.calls.filter((c) => c[0] === paths.ledger)).toHaveLength(0);
  });

  it('falls back to the newest rotated segment when the live ledger has no events', () => {
    const paths = freshPaths();
    fs.mkdirSync(paths.baseDir, { recursive: true });
    fs.writeFileSync(paths.ledger, '');
    const seg = paths.ledger.replace(/\.jsonl$/, '.1700000000000.jsonl');
    fs.writeFileSync(seg, [ev(7), ev(8)].join('\n') + '\n');
    expect(readLedgerTail(paths, 50).map((e) => (e as unknown as { pid: number }).pid)).toEqual([7, 8]);
  });

  it('a missing ledger is an empty tail', () => {
    expect(readLedgerTail(freshPaths(), 50)).toEqual([]);
  });
});

describe('suiteSaturated() equals status().suite.saturated and never reads the ledger', () => {
  const mk = (paths: TestRunnerPaths) => new HostTestRunnerSemaphore({
    paths, env: {}, hostname: () => 'host-a', dfProbe: () => ({ status: 'local' }),
    pidAlive: () => true, gatherEvidence: () => ({ startMs: new Map(), pgid: new Map() }), signal: () => {},
    bootTimeMs: () => null, sleep: async () => {}, pollIntervalMs: 5000,
  });

  it('agrees with status() when the lane is free and when it is full', async () => {
    const paths = freshPaths();
    const sem = mk(paths);
    expect(sem.suiteSaturated()).toBe(sem.status().suite.saturated);
    expect(sem.suiteSaturated()).toBe(false);
    const lease = await sem.acquire({ lane: 'suite', runClass: 'background', budgetMs: 0 });
    expect(lease.kind).toBe('acquired');
    expect(sem.suiteSaturated()).toBe(true);
    expect(sem.suiteSaturated()).toBe(sem.status().suite.saturated);
    if (lease.kind === 'acquired') sem.release(lease.id);
    expect(sem.suiteSaturated()).toBe(false);
  });

  it('does not open the event ledger', async () => {
    const paths = freshPaths();
    const sem = mk(paths);
    const lease = await sem.acquire({ lane: 'suite', runClass: 'background', budgetMs: 0 });
    const openSpy = vi.spyOn(fs, 'openSync');
    const readSpy = vi.spyOn(fs, 'readFileSync');
    sem.suiteSaturated();
    const touched = [...openSpy.mock.calls, ...readSpy.mock.calls].map((c) => String(c[0]));
    expect(touched.some((p) => p.includes('host-test-runner-events'))).toBe(false);
    if (lease.kind === 'acquired') sem.release(lease.id);
  });
});
